import type { FeatureCollection, LineString } from 'geojson';

type Coordinates = { lng: number; lat: number };

export const EMPTY_ANSWER: FeatureCollection = { type: 'FeatureCollection', features: [] };

export function answerConnector(guess: Coordinates, labelPoint: Coordinates): LineString | FeatureCollection {
  const endLng = labelPoint.lng + 360 * Math.round((guess.lng - labelPoint.lng) / 360);
  if (Math.abs(endLng - guess.lng) < 1e-9 && Math.abs(labelPoint.lat - guess.lat) < 1e-9) return EMPTY_ANSWER;
  return { type: 'LineString', coordinates: [[guess.lng, guess.lat], [endLng, labelPoint.lat]] };
}
