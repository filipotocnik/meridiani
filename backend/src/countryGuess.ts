// Velike črke, strešice in odvečni presledki ne štejejo kot napaka
const normalizeName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export const isAcceptedCountryName = (answer: string, acceptedNames: string[]) =>
  acceptedNames.some((name) => normalizeName(name) === normalizeName(answer));

// Zgornje meje časa za pogodek v ms; hitrejši pogodek prinese več točk
const GUESS_TIME_POINTS = [
  { maxMs: 10_000, points: 100 },
  { maxMs: 20_000, points: 75 },
  { maxMs: 40_000, points: 50 },
];
const SLOW_GUESS_POINTS = 25;

export const pointsForGuessTime = (ms: number) =>
  GUESS_TIME_POINTS.find(({ maxMs }) => ms <= maxMs)?.points ?? SLOW_GUESS_POINTS;
