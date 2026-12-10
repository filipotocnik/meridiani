import { withRegion } from "../types.js";
import { capitals } from "./capitals.js";
import { countries } from "./countries.js";
import { lakes } from "./lakes.js";
import { landforms } from "./landforms.js";
import { rivers } from "./rivers.js";

export const asia = withRegion("asia", [...capitals, ...countries, ...landforms, ...lakes, ...rivers]);
