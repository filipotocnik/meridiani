import { withRegion } from "../types.js";
import { capitals } from "./capitals.js";
import { countries } from "./countries.js";
import { lakes } from "./lakes.js";
import { landforms } from "./landforms.js";
import { rivers } from "./rivers.js";
import { seas } from "./seas.js";

// Vsa vprašanja za Evropo, po kategorijah; withRegion jim nastavi celino
export const europe = withRegion("europe", [
  ...capitals,
  ...countries,
  ...landforms,
  ...seas,
  ...lakes,
  ...rivers,
]);
