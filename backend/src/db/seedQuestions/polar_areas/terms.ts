import { withRegion } from "../types.js";

export const polarTerms = [
  { id: 607001, naturalKey: "polar_area:Arctic", name: "Arktika", prompt: "Poišči Arktiko",
    fact: "Na tem zemljevidu Arktika obsega kopno in morje severno od severnega tečajnika." },
  { id: 607002, naturalKey: "polar_area:Antarctica", name: "Antarktika", prompt: "Poišči Antarktiko",
    fact: "Južni tečaj leži na tej z ledom prekriti celini, severni tečaj pa sredi oceana." },
  { id: 607003, naturalKey: "polar_area:Greenland", name: "Grenlandija", prompt: "Poišči Grenlandijo",
    fact: "Grenlandija je največji otok na svetu. Večino njegove površine prekriva ledeni pokrov." },
  { id: 607004, naturalKey: "polar_area:Arctic Ocean", name: "Arktični ocean", aliases: ["Severno ledeno morje"],
    prompt: "Poišči Arktični ocean", fact: "Arktični ocean imenujemo tudi Severno ledeno morje. Je najmanjši od petih oceanov." },
  { id: 607005, naturalKey: "polar_area:Southern Ocean", name: "Antarktični ocean", aliases: ["Južni ocean"],
    prompt: "Poišči Antarktični ocean", fact: "Imenujemo ga tudi Južni ocean. V njem morski tok sklene krog okoli Antarktike." },
  { id: 607006, naturalKey: "polar_area:Transantarctic Mountains", name: "Transantarktično gorovje", prompt: "Poišči Transantarktično gorovje",
    fact: "Transantarktično gorovje ločuje vzhodni in zahodni del Antarktike." },
];

export const polarQuestions = withRegion("polar_areas", polarTerms.map(({ id, naturalKey, prompt, fact }) =>
  ({ id, naturalKey, prompt, fact, category: "polar_terms" })));

export const polarGuesses = polarTerms.map(({ id, naturalKey, name, aliases }) => ({ id, naturalKey, name, aliases }));
