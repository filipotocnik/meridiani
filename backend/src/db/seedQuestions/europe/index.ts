import { withRegion } from "../types.js";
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

// Vsa vprašanja za Evropo, po kategorijah; withRegion jim nastavi celino
export const europe = withRegion("europe", [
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
]);
