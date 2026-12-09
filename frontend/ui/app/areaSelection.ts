import type { MapGeoData } from '@/api/types';

const names = new Intl.DisplayNames(['sl'], { type: 'region', fallback: 'none' });
export function areaName(country: string, geojson: MapGeoData) {
  const mapCode = geojson.features.find(({ properties }) => properties?.country === country)?.properties?.['ISO3166-1-Alpha-2'];
  const code = mapCode === 'CN-TW' ? 'TW' : mapCode;
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? names.of(code) ?? country : country;
}
