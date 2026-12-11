import type { NewQuestion, QuestionRegion } from "../schema.js";

// Vprašanje brez celine; celino doda index.ts celine z withRegion
export type SeedQuestion = Omit<NewQuestion, "region" | "featureId"> & { naturalKey: string };

export const withRegion = (region: QuestionRegion, questions: SeedQuestion[]) =>
  questions.map((question) => ({ ...question, region }));
