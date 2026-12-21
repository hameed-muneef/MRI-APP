import { haversineMeters } from '../../lib/geo';
import type { NearbyMosque } from './types';

const FAVORITE_MOSQUES_KEY = 'rabbani-fav-mosques-v1';
const ARABIC_RE = /[\u0600-\u06FF]/;

/** Remove repeated district/city segments and shorten long OSM addresses to the concise neighborhood. */
export function cleanMosqueAddress(raw?: string): string {
  if (!raw) return '';
  const parts = raw
    .split(/[،,|/]+/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part && part.length > 1 && !/^\d+$/.test(part));
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(part);
  }
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  // Prefer the most specific district/neighborhood name (usually the last non-numeric part)
  return unique[unique.length - 1];
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\b(مسجد|جامع|mosque|masjid|jami)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deduplicate mosque records that appear within ~25 meters of an earlier closer record
 * with a very similar name (or empty name). Preserves nearest-first sort order and prefers
 * records with Arabic names and locationText.
 */
export function dedupeNearbyMosques(items: readonly NearbyMosque[], thresholdMeters = 25): NearbyMosque[] {
  const result: NearbyMosque[] = [];
  for (const item of items) {
    const norm = normalizeName(item.name);
    let dupIndex = -1;
    for (let i = result.length - 1; i >= 0; i -= 1) {
      const prev = result[i];
      if (Math.abs(item.distanceMeters - prev.distanceMeters) > thresholdMeters * 2) break;
      if (haversineMeters(prev.lat, prev.lng, item.lat, item.lng) <= thresholdMeters) {
        const prevNorm = normalizeName(prev.name);
        if (!norm || !prevNorm || norm === prevNorm || norm.includes(prevNorm) || prevNorm.includes(norm)) {
          dupIndex = i;
          break;
        }
      }
    }
    if (dupIndex === -1) {
      result.push(item);
      continue;
    }
    const existing = result[dupIndex];
    const itemScore = (ARABIC_RE.test(item.name) ? 2 : 0) + (item.locationText ? 1 : 0);
    const existingScore = (ARABIC_RE.test(existing.name) ? 2 : 0) + (existing.locationText ? 1 : 0);
    if (itemScore > existingScore) {
      result[dupIndex] = { ...item, distanceMeters: existing.distanceMeters };
    }
  }
  return result;
}

export function loadFavoriteMosqueIds(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITE_MOSQUES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveFavoriteMosqueIds(ids: Set<string>): void {
  try {
    localStorage.setItem(FAVORITE_MOSQUES_KEY, JSON.stringify([...ids].slice(0, 200)));
  } catch {
    /* ignore */
  }
}
