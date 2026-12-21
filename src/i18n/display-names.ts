// English display labels for the app's own catalogs (adhan recordings, tones, cities).
// The Arabic values stay the stored keys; only the rendered label changes.
import { QIBLA_CITIES } from '../lib/qibla-cities';

export function adhanLabel(entry: { name: string; nameEn?: string }, isEn: boolean): string {
  return isEn ? entry.nameEn || entry.name : entry.name;
}

export function toneLabel(tone: { name: string; nameEn?: string }, isEn: boolean): string {
  return isEn ? tone.nameEn || tone.name : tone.name;
}

const CITY_BY_AR = new Map(QIBLA_CITIES.map((city) => [city.name, city]));
const COUNTRY_BY_AR = new Map(QIBLA_CITIES.map((city) => [city.country, city.countryEn]));

export function cityLabel(name: string, isEn: boolean): string {
  if (!isEn) return name;
  return CITY_BY_AR.get(name)?.nameEn ?? name;
}

export function countryLabel(country: string, isEn: boolean): string {
  if (!isEn) return country;
  return COUNTRY_BY_AR.get(country) ?? country;
}

/** Handles both "Cairo" and the stored "القاهرة، مصر" form. */
export function localizedPlaceName(value: string, isEn: boolean): string {
  if (!isEn || !value) return value;
  const parts = value.split(/[،,]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return value;
  const city = CITY_BY_AR.get(parts[0]);
  const country = parts[1] ? COUNTRY_BY_AR.get(parts[1]) : undefined;
  if (city) return country ? `${city.nameEn}, ${country}` : city.nameEn;
  if (country) return `${parts[0]}, ${country}`;
  const singleCountry = COUNTRY_BY_AR.get(parts[0]);
  if (singleCountry) return singleCountry;
  return value;
}
