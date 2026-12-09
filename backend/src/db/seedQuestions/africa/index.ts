import { withRegion } from "../types.js";
import { countries } from "./countries.js";
import { landforms } from "./landforms.js";

export const africa = withRegion("africa", [...countries, ...landforms]);
