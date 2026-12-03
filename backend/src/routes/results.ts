import { Router } from "express";
import { requireAuth } from "../auth.js";
import { db } from "../db/index.js";
import { gameResults } from "../db/schema.js";

const MAX_QUESTIONS_PER_GAME = 10;

// Največ točk na vprašanje po načinu; id-ji se morajo ujemati z GAME_MODES na frontendu
// Ugotovi državo (3) se ne shranjuje
const MAX_POINTS_PER_QUESTION: Record<number, number> = {
  1: 1000,
  2: 1,
  4: 1000,
  5: 1000,
  6: 1000,
  7: 1000,
};

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

export const resultsRouter = Router();

resultsRouter.post("/", requireAuth, async (req, res) => {
  const { gameModeId, points, correctAnswers, totalQuestions } = (req.body ?? {}) as Record<string, unknown>;
  if (!isCount(gameModeId) || !(gameModeId in MAX_POINTS_PER_QUESTION)) {
    res.status(400).json({
      error: `Parameter gameModeId mora biti eden od: ${Object.keys(MAX_POINTS_PER_QUESTION).join(", ")}`,
    });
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
    .values({ userId: res.locals.userId, gameModeId, points, correctAnswers, totalQuestions })
    .returning({ id: gameResults.id });

  res.status(201).json({ id: result.id });
});
