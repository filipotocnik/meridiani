import type { NewQuestion } from "../schema.js";
import { africa } from "./africa/index.js";
import { europe } from "./europe/index.js";

// Koordinate v dokumentu niso navedene. Pri mestih in točkastih objektih so njihova lokacija,
// pri državah točka znotraj države, pri rekah, gorstvih, morjih in povodjih pa le približna točka.
// Vprašanja so razdeljena po celinah (mapa) in kategorijah (datoteka); shema ID-jev je opisana v README.
export const seedQuestions: NewQuestion[] = [...europe, ...africa];
