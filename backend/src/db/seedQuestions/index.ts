import { africa } from "./africa/index.js";
import { asia } from "./asia/index.js";
import { europe } from "./europe/index.js";
import { northAmerica } from "./north_america/index.js";
import { oceania } from "./oceania/index.js";
import { polarQuestions } from "./polar_areas/terms.js";
import { southAmerica } from "./south_america/index.js";

// Vprašanja so razdeljena po celinah (mapa) in kategorijah (datoteka); shema ID-jev je opisana v README.
export const seedQuestions = [...europe, ...africa, ...asia, ...northAmerica, ...southAmerica, ...oceania, ...polarQuestions];
