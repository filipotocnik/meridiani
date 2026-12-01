import type { NewQuestion } from "../../schema.js";
import { basins } from "./basins.js";
import { capitals } from "./capitals.js";
import { cities } from "./cities.js";
import { countries } from "./countries.js";
import { guessCountry } from "./guessCountry.js";
import { islands } from "./islands.js";
import { lakes } from "./lakes.js";
import { landforms } from "./landforms.js";
import { rivers } from "./rivers.js";
import { seas } from "./seas.js";

// Vsa vprašanja za Evropo, po kategorijah
export const europe: NewQuestion[] = [
  ...capitals,
  ...countries,
  ...cities,
  ...landforms,
  ...seas,
  ...islands,
  ...lakes,
  ...rivers,
  ...basins,
  ...guessCountry,
];
