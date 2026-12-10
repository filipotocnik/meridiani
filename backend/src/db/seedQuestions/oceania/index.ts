import { withRegion } from "../types.js";
import { capitals } from "./capitals.js";
import { countries } from "./countries.js";
import { lakes } from "./lakes.js";
import { landforms } from "./landforms.js";

export const oceania = withRegion("oceania", [...capitals, ...countries, ...landforms, ...lakes]);
