import { and, asc, eq, ne, sql } from "drizzle-orm";
import { Router } from "express";
import { readUserId } from "../auth.js";
import { db } from "../db/index.js";
import { polarTerms } from "../db/seedQuestions/polar_areas/terms.js";
import { countryGuessGames, countryGuessRounds, features, gameResults, guessCountries, isQuestionRegion, questionRegion } from "../db/schema.js";
import { isAcceptedCountryName, pointsForGuessTime } from "../countryGuess.js";

const QUESTIONS_PER_GAME = 10;
// Id načina Prepoznaj državo v GAME_MODES na frontendu
const COUNTRY_GUESS_MODE_ID = 3;
const POLAR_GUESS_MODE_ID = 9;
const MAX_ANSWER_LENGTH = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

// Zaklene igro, da se hkratni zahtevi za isto igro ne prepletata
const lockGame = async (tx: Transaction, gameId: string) => {
  const [game] = UUID_PATTERN.test(gameId)
    ? await tx.select().from(countryGuessGames).where(eq(countryGuessGames.id, gameId)).for("update")
    : [];
  if (!game) {
    throw httpError(404, `Igra ${gameId} ne obstaja`);
  }
  return game;
};

const lockRunningGame = async (tx: Transaction, gameId: string) => {
  const game = await lockGame(tx, gameId);
  if (game.finishedAt) {
    throw httpError(409, "Igra je že končana");
  }
  if (game.pausedAt) {
    throw httpError(409, "Igra je začasno ustavljena");
  }
  return game;
};

const pendingRounds = (tx: Transaction, gameId: string) =>
  tx
    .select({
      position: countryGuessRounds.position,
      countryId: countryGuessRounds.countryId,
      name: guessCountries.name,
      aliases: guessCountries.aliases,
    })
    .from(countryGuessRounds)
    .innerJoin(guessCountries, eq(countryGuessRounds.countryId, guessCountries.id))
    .where(and(eq(countryGuessRounds.gameId, gameId), eq(countryGuessRounds.status, "pending")))
    .orderBy(asc(countryGuessRounds.position));

type PendingRound = Awaited<ReturnType<typeof pendingRounds>>[number];
type Game = Awaited<ReturnType<typeof lockGame>>;

// Igralec lahko odgovarja samo na trenutno državo, zato se vrstni red igre ne more pokvariti
const requireCurrentRound = (pending: PendingRound[], questionId: unknown) => {
  const [round] = pending;
  if (!round || round.countryId !== questionId) {
    throw httpError(409, `Vprašanje ${questionId} trenutno ni na vrsti`);
  }
  return round;
};

const endRound = async (
  tx: Transaction,
  game: Game,
  pending: PendingRound[],
  status: "correct" | "skipped",
  pauseForReview: boolean,
  lastAnswer?: string,
) => {
  const [round, ...remaining] = pending;
  const now = new Date();
  // Igra med odgovorom ni ustavljena, zato so vse pavze že v pausedMs
  const elapsedMs = now.getTime() - game.startedAt.getTime() - game.pausedMs;
  const [previous] = await tx
    .select({ elapsedMs: countryGuessRounds.elapsedMs })
    .from(countryGuessRounds)
    .where(and(eq(countryGuessRounds.gameId, game.id), eq(countryGuessRounds.position, round.position - 1)));
  const roundMs = elapsedMs - (previous?.elapsedMs ?? 0);
  const points = status === "correct" && !game.isPractice ? pointsForGuessTime(roundMs) : 0;

  await tx
    .update(countryGuessRounds)
    .set({ status, elapsedMs, points, ...(lastAnswer === undefined ? {} : { lastAnswer }) })
    .where(and(eq(countryGuessRounds.gameId, game.id), eq(countryGuessRounds.position, round.position)));

  const finished = remaining.length === 0;
  if (finished) {
    await tx.update(countryGuessGames).set({ finishedAt: now }).where(eq(countryGuessGames.id, game.id));

    // Na lestvico gre samo do konca odigrana igra prijavljenega igralca, ki ni vadba
    if (game.userId && !game.isPractice) {
      const rounds = await tx
        .select({ status: countryGuessRounds.status, points: countryGuessRounds.points })
        .from(countryGuessRounds)
        .where(eq(countryGuessRounds.gameId, game.id));
      await tx.insert(gameResults).values({
        userId: game.userId,
        gameModeId: game.region === "polar_areas" ? POLAR_GUESS_MODE_ID : COUNTRY_GUESS_MODE_ID,
        region: game.region,
        points: rounds.reduce((sum, { points }) => sum + points, 0),
        correctAnswers: rounds.filter(({ status }) => status === "correct").length,
        totalQuestions: rounds.length,
      });
    }
  }
  if (!finished && !game.isPractice && pauseForReview) {
    await tx.update(countryGuessGames).set({ pausedAt: now }).where(eq(countryGuessGames.id, game.id));
  }
  return { isCorrect: status === "correct", correctAnswer: round.name, finished, pointsEarned: points, elapsedMs };
};

export const countryGuessRouter = Router();

// Frontend po imenu geografskega objekta označi državo, sprejeta slovenska imena pa ostanejo na strežniku.
countryGuessRouter.post("/games", async (req, res) => {
  const { isPractice = false, region = "europe" } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof isPractice !== "boolean") {
    res.status(400).json({ error: "Parameter isPractice mora biti true ali false" });
    return;
  }
  if (!isQuestionRegion(region)) {
    res.status(400).json({ error: `Parameter region mora biti eden od: ${questionRegion.enumValues.join(", ")}` });
    return;
  }
  // Brez veljavnega žetona igra gost
  const userId = readUserId(req.headers.authorization);
  const polar = region === "polar_areas";
  const roundCount = polar ? polarTerms.length : QUESTIONS_PER_GAME;

  const result = await db.transaction(async (tx) => {
    const countries = await tx
      .select({ id: guessCountries.id, mapName: features.name })
      .from(guessCountries)
      .innerJoin(features, eq(guessCountries.featureId, features.id))
      .where(sql`(${features.properties}->'regions') ? ${region}`)
      .orderBy(sql`random()`)
      .limit(roundCount);
    if (countries.length < roundCount) {
      throw httpError(503, `Za regijo ${region} ni dovolj ${polar ? "pojmov" : "držav"}. Poženi npm run db:seed.`);
    }

    const [game] = await tx
      .insert(countryGuessGames)
      .values({ userId, isPractice, region })
      .returning({ id: countryGuessGames.id });
    await tx.insert(countryGuessRounds).values(
      countries.map(({ id }, position) => ({ gameId: game.id, position, countryId: id })),
    );

    return {
      id: game.id,
      questions: countries.map(({ id, mapName }) => ({
        id,
        prompt: polar ? "Vpiši ime označenega pojma." : "Vpiši ime označene države.",
        fact: "",
        mapName,
      })),
    };
  });

  res.status(201).json(result);
});

countryGuessRouter.post("/games/:gameId/guess", async (req, res) => {
  const { gameId } = req.params;
  const { questionId, answer } = (req.body ?? {}) as Record<string, unknown>;
  if (
    !Number.isInteger(questionId) ||
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.length > MAX_ANSWER_LENGTH
  ) {
    res.status(400).json({ error: "Telo zahteve mora vsebovati questionId in neprazen answer" });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const game = await lockRunningGame(tx, gameId);
    const pending = await pendingRounds(tx, gameId);
    const round = requireCurrentRound(pending, questionId);

    if (isAcceptedCountryName(answer, [round.name, ...round.aliases])) {
      return endRound(tx, game, pending, "correct", req.body.pauseForReview === true, answer);
    }

    await tx
      .update(countryGuessRounds)
      .set({ lastAnswer: answer })
      .where(and(eq(countryGuessRounds.gameId, gameId), eq(countryGuessRounds.position, round.position)));
    // Pravilnega imena ne razkrije, sicer bi ga igralec dobil z vsakim napačnim odgovorom
    return { isCorrect: false, correctAnswer: null, finished: false, pointsEarned: 0 };
  });

  res.json(result);
});

countryGuessRouter.post("/games/:gameId/skip", async (req, res) => {
  const { gameId } = req.params;
  const { questionId } = (req.body ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(questionId)) {
    res.status(400).json({ error: "Telo zahteve mora vsebovati questionId" });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const game = await lockRunningGame(tx, gameId);
    const pending = await pendingRounds(tx, gameId);
    requireCurrentRound(pending, questionId);
    return endRound(tx, game, pending, "skipped", req.body.pauseForReview === true);
  });

  res.json(result);
});

countryGuessRouter.post("/games/:gameId/pause", async (req, res) => {
  const { gameId } = req.params;
  await db.transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    if (game.finishedAt) {
      throw httpError(409, "Igra je že končana");
    }
    if (!game.pausedAt) {
      await tx.update(countryGuessGames).set({ pausedAt: new Date() }).where(eq(countryGuessGames.id, gameId));
    }
  });

  res.json({ gameId });
});

const pausedTimeSoFar = (game: { pausedAt: Date | null; pausedMs: number }, now: Date) =>
  game.pausedMs + (game.pausedAt ? now.getTime() - game.pausedAt.getTime() : 0);

countryGuessRouter.post("/games/:gameId/resume", async (req, res) => {
  const { gameId } = req.params;
  await db.transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    if (game.finishedAt) {
      throw httpError(409, "Igra je že končana");
    }
    if (game.pausedAt) {
      await tx
        .update(countryGuessGames)
        .set({ pausedAt: null, pausedMs: pausedTimeSoFar(game, new Date()) })
        .where(eq(countryGuessGames.id, gameId));
    }
  });

  res.json({ gameId });
});

// Konča igro, tudi predčasno, in vrne rezultat. Lahko se pokliče večkrat.
countryGuessRouter.post("/games/:gameId/finish", async (req, res) => {
  const { gameId } = req.params;
  const result = await db.transaction(async (tx) => {
    let game = await lockGame(tx, gameId);
    if (!game.finishedAt) {
      const now = new Date();
      [game] = await tx
        .update(countryGuessGames)
        .set({ finishedAt: now, pausedAt: null, pausedMs: pausedTimeSoFar(game, now) })
        .where(eq(countryGuessGames.id, gameId))
        .returning();
    }

    const totalQuestions = await tx.$count(countryGuessRounds, eq(countryGuessRounds.gameId, gameId));
    // Samo odigrane države; imen držav, do katerih igralec ni prišel, ne razkrije
    const rounds = await tx
      .select({
        questionId: countryGuessRounds.countryId,
        correctAnswer: guessCountries.name,
        submittedAnswer: countryGuessRounds.lastAnswer,
        status: countryGuessRounds.status,
        points: countryGuessRounds.points,
      })
      .from(countryGuessRounds)
      .innerJoin(guessCountries, eq(countryGuessRounds.countryId, guessCountries.id))
      .where(and(eq(countryGuessRounds.gameId, gameId), ne(countryGuessRounds.status, "pending")))
      .orderBy(asc(countryGuessRounds.position));

    return {
      hits: rounds.filter(({ status }) => status === "correct").length,
      points: rounds.reduce((sum, { points }) => sum + points, 0),
      totalQuestions,
      elapsedMs: game.finishedAt!.getTime() - game.startedAt.getTime() - game.pausedMs,
      rounds: rounds.map(({ status, ...round }) => ({ ...round, isCorrect: status === "correct" })),
    };
  });

  res.json(result);
});
