import { eq, sql } from "drizzle-orm";
import { db } from "./db/index.js";
import { features, questions } from "./db/schema.js";

export interface LngLat {
  lng: number;
  lat: number;
}

const solutionFields = {
  name: features.name,
  correctAnswer: sql`ST_AsGeoJSON(${features.geomDisplay})::json`,
};

export async function getQuestionSolution(questionId: number) {
  const [solution] = await db.select(solutionFields).from(questions)
    .innerJoin(features, eq(questions.featureId, features.id))
    .where(eq(questions.id, questionId));
  return solution;
}

export async function scoreAnswer(questionId: number, answer: LngLat, selectedCountry?: string) {
  const click = sql`ST_SetSRID(ST_MakePoint(${answer.lng}, ${answer.lat}), 4326)`;
  const [feature] = await db.select({
    kind: features.kind,
    ...solutionFields,
    // Mesto oznake na prikazani obliki. Za točkovanje vedno uporabimo nepoenostavljeno geometrijo.
    labelPoint: sql`ST_AsGeoJSON(ST_ClosestPoint(${features.geomDisplay}, ${click}))::json`,
    meters: sql<number>`ST_Distance(${features.geom}::geography, ${click}::geography)`,
    inside: sql<boolean>`ST_Covers(${features.geom}, ${click})`,
    isArea: sql<boolean>`ST_Dimension(${features.geom}) = 2`,
  }).from(questions)
    .innerJoin(features, eq(questions.featureId, features.id))
    .where(eq(questions.id, questionId));
  if (!feature) return null;

  const { kind, meters, inside, isArea, ...feedback } = feature;
  const distanceKm = meters / 1000;
  if (kind === "country" || kind === "polar_area") {
    // Polarna območja se prekrivajo; šteje lega klika v iskanem pojmu.
    const correct = kind === "country" && selectedCountry !== undefined
      ? selectedCountry === feature.name
      : inside || (feature.name === "Vatican" && meters <= 1000);
    return { ...feedback, distanceKm: correct ? 0 : distanceKm, correctness: correct ? "yes" : "no", points: correct ? 1 : 0 };
  }
  if ((kind === "sea" || kind === "landform") && isArea) {
    return {
      ...feedback,
      distanceKm: inside ? 0 : distanceKm,
      correctness: inside ? "yes" : meters <= 250_000 ? "partially" : "no",
      points: inside ? 1000 : Math.min(999, Math.round(1000 * Math.exp(-meters / 600_000))),
    };
  }
  return {
    ...feedback,
    distanceKm,
    correctness: meters <= 50_000 ? "yes" : meters <= 250_000 ? "partially" : "no",
    points: meters <= 25_000 ? 1000 : Math.round(1000 * Math.exp(-(meters - 25_000) / 600_000)),
  };
}
