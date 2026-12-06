import type { MapGeoData } from '@/api/types';

const CYPRUS = ['Cyprus', 'Northern Cyprus', 'Cyprus No Mans Area', 'Akrotiri Sovereign Base Area', 'Dhekelia Sovereign Base Area'];
export const selectionParts = (country: string) => CYPRUS.includes(country) ? CYPRUS : [country];

const names = new Intl.DisplayNames(['sl'], { type: 'region', fallback: 'none' });
export function areaName(country: string, geojson: MapGeoData) {
  const main = selectionParts(country)[0];
  const code = geojson.features.find(({ properties }) => properties?.country === main)?.properties?.['ISO3166-1-Alpha-2'];
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? names.of(code) ?? main : main;
}
