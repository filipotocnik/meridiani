import { and, asc, count, desc, eq, max } from "drizzle-orm";
import { Router } from "express";
import { requireAuth } from "../auth.js";
import { db } from "../db/index.js";
import { polarTerms } from "../db/seedQuestions/polar_areas/terms.js";
import { gameResults, isQuestionRegion, questionRegion } from "../db/schema.js";

const MAX_QUESTIONS_PER_GAME = 10;
const MY_RESULTS_SIZE = 10;
const POLAR_MAP_MODE_ID = 8;

// Največ točk na vprašanje po načinu; id-ji se morajo ujemati z GAME_MODES na frontendu
// Pri ugibanju imena (3 in 9) rezultat shrani strežnik ob zaključku zadnje runde.
const MAX_POINTS_PER_QUESTION: Record<number, number> = {
  1: 1000,
  2: 1,
  4: 1000,
  5: 1000,
  6: 1000,
  7: 1000,
  [POLAR_MAP_MODE_ID]: 1,
};

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

export const resultsRouter = Router();

resultsRouter.post("/", requireAuth, async (req, res) => {
  const {
    gameModeId,
    region = "europe",
    points,
    correctAnswers,
    totalQuestions,
  } = (req.body ?? {}) as Record<string, unknown>;
  if (!isCount(gameModeId) || !(gameModeId in MAX_POINTS_PER_QUESTION)) {
    res.status(400).json({
      error: `Parameter gameModeId mora biti eden od: ${Object.keys(MAX_POINTS_PER_QUESTION).join(", ")}`,
    });
    return;
  }
  if (!isQuestionRegion(region)) {
    res.status(400).json({ error: `Parameter region mora biti eden od: ${questionRegion.enumValues.join(", ")}` });
    return;
  }
  const maxPointsPerQuestion = MAX_POINTS_PER_QUESTION[gameModeId];
  if (!isCount(points) || !isCount(correctAnswers) || !isCount(totalQuestions)) {
    res.status(400).json({
      error: "Telo zahteve mora vsebovati points, correctAnswers in totalQuestions kot cela števila",
    });
    return;
  }
  if (
    (region === "polar_areas") !== (gameModeId === POLAR_MAP_MODE_ID) ||
    (region === "polar_areas" && (totalQuestions !== polarTerms.length || points !== correctAnswers)) ||
    totalQuestions < 1 ||
    totalQuestions > MAX_QUESTIONS_PER_GAME ||
    correctAnswers > totalQuestions ||
    points > totalQuestions * maxPointsPerQuestion
  ) {
    res.status(400).json({ error: "Rezultat ni mogoč za ta način igre" });
    return;
  }

  const [result] = await db
    .insert(gameResults)
    .values({ userId: res.locals.userId, gameModeId, region, points, correctAnswers, totalQuestions })
    .returning({ id: gameResults.id });

  res.status(201).json({ id: result.id });
});

// Najboljši rezultat in število iger prijavljenega igralca po načinih igre in celinah
resultsRouter.get("/me", requireAuth, async (_req, res) => {
  const bestPoints = max(gameResults.points);
  const rows = await db
    .select({ gameModeId: gameResults.gameModeId, region: gameResults.region, bestPoints, games: count() })
    .from(gameResults)
    .where(eq(gameResults.userId, res.locals.userId))
    .groupBy(gameResults.gameModeId, gameResults.region)
    .orderBy(asc(gameResults.gameModeId), asc(gameResults.region));

  res.json(rows.map((row) => ({ ...row, bestPoints: row.bestPoints ?? 0 })));
});

// Zadnje igre prijavljenega igralca v vseh načinih
resultsRouter.get("/me/latest", requireAuth, async (_req, res) => {
  const rows = await db
    .select({
      gameModeId: gameResults.gameModeId,
      region: gameResults.region,
      points: gameResults.points,
      correctAnswers: gameResults.correctAnswers,
      totalQuestions: gameResults.totalQuestions,
      createdAt: gameResults.createdAt,
    })
    .from(gameResults)
    .where(eq(gameResults.userId, res.locals.userId))
    .orderBy(desc(gameResults.createdAt))
    .limit(MY_RESULTS_SIZE);

  res.json(rows);
});

// Najboljše igre prijavljenega igralca v enem načinu na vseh celinah
resultsRouter.get("/me/:gameModeId", requireAuth, async (req, res) => {
  const gameModeId = String(req.params.gameModeId);
  if (!/^\d+$/.test(gameModeId)) {
    res.status(400).json({ error: "Parameter gameModeId mora biti število" });
    return;
  }
  const rows = await db
    .select({
      region: gameResults.region,
      points: gameResults.points,
      correctAnswers: gameResults.correctAnswers,
      totalQuestions: gameResults.totalQuestions,
      createdAt: gameResults.createdAt,
    })
    .from(gameResults)
    .where(and(eq(gameResults.userId, res.locals.userId), eq(gameResults.gameModeId, Number(gameModeId))))
    .orderBy(desc(gameResults.points), desc(gameResults.createdAt))
    .limit(MY_RESULTS_SIZE);

  res.json(rows);
});
