import { withRegion } from "../types.js";
import { capitals } from "./capitals.js";
import { countries } from "./countries.js";
import { landforms } from "./landforms.js";

export const southAmerica = withRegion("south_america", [...capitals, ...countries, ...landforms]);
