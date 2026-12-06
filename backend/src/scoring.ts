import { countryParts, isInsideCountry, nearestCountryBoundaryDistance } from "./countryShapes.js";

export interface LngLat {
  lng: number;
  lat: number;
}

export type Correctness = "yes" | "partially" | "no";
export const MAX_POINTS = 1000;

const distanceInKilometers = (first: LngLat, second: LngLat) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.lat - first.lat);
  const longitudeDifference = radians(second.lng - first.lng);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(first.lat)) *
      Math.cos(radians(second.lat)) *
      Math.sin(longitudeDifference / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

export const pointsForDistance = (distanceKm: number) =>
  distanceKm <= 25
    ? MAX_POINTS
    : Math.round(MAX_POINTS * Math.exp(-(distanceKm - 25) / 600));

const correctnessForDistance = (distanceKm: number): Correctness =>
  distanceKm <= 50 ? "yes" : distanceKm <= 250 ? "partially" : "no";

const resultForDistance = (distanceKm: number) => ({
  distanceKm,
  correctness: correctnessForDistance(distanceKm),
  points: pointsForDistance(distanceKm),
});

export const scoreAnswer = (answer: LngLat, correctAnswer: LngLat) =>
  resultForDistance(distanceInKilometers(answer, correctAnswer));

// Dovoljena razdalja do meje v km za države, manjše od piksla na zemljevidu
const SMALL_COUNTRY_TOLERANCE_KM: Record<string, number> = { Vatican: 1 };

export const scoreCountryAnswer = (answer: LngLat, _correctAnswer: LngLat, country: string, selectedCountry?: string) => {
  const hit = selectedCountry === undefined ? isInsideCountry(answer, country) : countryParts(country).includes(selectedCountry);
  if (hit) {
    return { distanceKm: 0, correctness: "yes" as const, points: 1 };
  }

  const distanceKm = nearestCountryBoundaryDistance(answer, country);
  const toleranceKm = SMALL_COUNTRY_TOLERANCE_KM[country];
  if (selectedCountry === undefined && toleranceKm !== undefined && distanceKm <= toleranceKm) {
    return { distanceKm: 0, correctness: "yes" as const, points: 1 };
  }

  // Klik zunaj države je vedno napačen, ne glede na razdaljo do meje
  return { distanceKm, correctness: "no" as const, points: 0 };
};
