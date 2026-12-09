import { withRegion } from "../types.js";
import { capitals } from "./capitals.js";
import { countries } from "./countries.js";
import { landforms } from "./landforms.js";

export const asia = withRegion("asia", [...capitals, ...countries, ...landforms]);
