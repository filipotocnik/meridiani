import type { MapGeoData } from '@/api/types';

const names = new Intl.DisplayNames(['sl'], { type: 'region', fallback: 'none' });
export function areaName(country: string, geojson: MapGeoData) {
  const code = geojson.features.find(({ properties }) => properties?.country === country)?.properties?.['ISO3166-1-Alpha-2'];
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? names.of(code) ?? country : country;
}
