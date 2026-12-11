import { and, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { isQuestionRegion, questionCategory, questionRegion, questions, type QuestionRegion } from "../db/schema.js";
import { getQuestionSolution, scoreAnswer, type LngLat } from "../scoring.js";

const QUESTIONS_PER_GAME = 10;

type PlayableCategory = (typeof questionCategory.enumValues)[number];

const isPlayableCategory = (value: unknown): value is PlayableCategory =>
  typeof value === "string" && (questionCategory.enumValues as readonly string[]).includes(value);

// Brez parametra region igra uporablja Evropo, da obstoječi frontend deluje nespremenjen
const DEFAULT_REGION: QuestionRegion = "europe";

const isQuestionId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id >= -2147483648 && id <= 2147483647;

const isLngLat = (value: unknown): value is LngLat => {
  const { lng, lat } = (value ?? {}) as Record<string, unknown>;
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Math.abs(lng) <= 180 &&
    Math.abs(lat) <= 90
  );
};

export const questionsRouter = Router();

questionsRouter.get("/", async (req, res) => {
  const { type, region = DEFAULT_REGION } = req.query;
  if (!isPlayableCategory(type)) {
    res.status(400).json({ error: `Parameter type mora biti eden od: ${questionCategory.enumValues.join(", ")}` });
    return;
  }
  if (!isQuestionRegion(region)) {
    res.status(400).json({ error: `Parameter region mora biti eden od: ${questionRegion.enumValues.join(", ")}` });
    return;
  }

  // Pravilen odgovor razkrijemo šele po oddaji ali preskoku.
  const rows = await db
    .select({
      id: questions.id,
      prompt: questions.prompt,
      fact: questions.fact,
    })
    .from(questions)
    .where(and(eq(questions.category, type), eq(questions.region, region)))
    .orderBy(sql`random()`)
    .limit(QUESTIONS_PER_GAME);

  res.json(rows);
});

questionsRouter.post("/skip", async (req, res) => {
  const questionId = req.body?.questionId;
  if (!isQuestionId(questionId)) {
    res.status(400).json({ error: "Manjka ID vprašanja" });
    return;
  }
  const solution = await getQuestionSolution(questionId);
  if (!solution) {
    res.status(404).json({ error: `Vprašanje ${questionId} ne obstaja` });
    return;
  }
  res.json(solution);
});

questionsRouter.post("/check", async (req, res) => {
  const { questionId, answer, selectedCountry } = (req.body ?? {}) as Record<string, unknown>;
  if (!isQuestionId(questionId) || !isLngLat(answer) ||
      (selectedCountry !== undefined && typeof selectedCountry !== "string")) {
    res.status(400).json({ error: "Telo zahteve mora vsebovati questionId in answer z lng in lat" });
    return;
  }

  const feedback = await scoreAnswer(questionId, answer, selectedCountry);
  if (!feedback) {
    res.status(404).json({ error: `Vprašanje ${questionId} ne obstaja` });
    return;
  }

  res.json(feedback);
});
