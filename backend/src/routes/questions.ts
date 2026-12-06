import { and, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { questionRegion, questions, type QuestionRegion } from "../db/schema.js";
import { countryParts } from "../countryShapes.js";
import { scoreAnswer, scoreCountryAnswer, type LngLat } from "../scoring.js";

const QUESTIONS_PER_GAME = 10;

// Kategorije, ki se igrajo; parameter type je kar ime kategorije.
// cities, islands, basins in guess_country ostanejo v bazi, a se ne igrajo.
const PLAYABLE_CATEGORIES = ["capitals", "countries", "landforms", "seas", "lakes", "rivers"] as const;

type PlayableCategory = (typeof PLAYABLE_CATEGORIES)[number];

const isPlayableCategory = (value: unknown): value is PlayableCategory =>
  typeof value === "string" && (PLAYABLE_CATEGORIES as readonly string[]).includes(value);

// Brez parametra region igra uporablja Evropo, da obstoječi frontend deluje nespremenjen
const DEFAULT_REGION: QuestionRegion = "europe";

const isRegion = (value: unknown): value is QuestionRegion =>
  typeof value === "string" && (questionRegion.enumValues as readonly string[]).includes(value);

const isLngLat =(value: unknown): value is LngLat => {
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
    res.status(400).json({ error: `Parameter type mora biti eden od: ${PLAYABLE_CATEGORIES.join(", ")}` });
    return;
  }
  if (!isRegion(region)) {
    res.status(400).json({ error: `Parameter region mora biti eden od: ${questionRegion.enumValues.join(", ")}` });
    return;
  }

  // Brez lng in lat, da pravilni odgovor ni viden pred oddajo
  const rows = await db
    .select({
      id: questions.id,
      prompt: questions.prompt,
      hint: questions.hint,
      fact: questions.fact,
    })
    .from(questions)
    .where(and(eq(questions.category, type), eq(questions.region, region)))
    .orderBy(sql`random()`)
    .limit(QUESTIONS_PER_GAME);

  res.json(rows);
});

questionsRouter.post("/check", async (req, res) => {
  const { questionId, answer, selectedCountry } = (req.body ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(questionId) || !isLngLat(answer) ||
      (selectedCountry !== undefined && typeof selectedCountry !== "string")) {
    res.status(400).json({ error: "Telo zahteve mora vsebovati questionId in answer z lng in lat" });
    return;
  }

  const [question] = await db
    .select({ lng: questions.lng, lat: questions.lat, country: questions.country })
    .from(questions)
    .where(eq(questions.id, questionId as number));

  if (!question) {
    res.status(404).json({ error: `Vprašanje ${questionId} ne obstaja` });
    return;
  }

  const { country, ...correctAnswer } = question;
  const score = country
    ? scoreCountryAnswer(answer, correctAnswer, country, selectedCountry)
    : scoreAnswer(answer, correctAnswer);

  res.json({ correctAnswer, answerCountries: country ? countryParts(country) : null, ...score });
});
