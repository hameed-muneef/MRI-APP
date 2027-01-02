// src/lib/approx-location.ts
// Web-only approximate location fallback when browser GPS is unavailable, times out,
// or is blocked by an embedded iframe's Permissions Policy. Never replaces real GPS
// when device geolocation succeeds.

import { findNearestCity, QIBLA_CITIES, type QiblaCity } from './qibla-cities';
import { sanitizePrayerLocation, type PrayerLocation } from '../prayer-location';
import type { LocationResult } from './device-location';

export interface ApproximateWebLocation {
  location: PrayerLocation;
  label: string;
  source: 'network' | 'timezone';
}

const TIMEZONE_ALIASES: Record<string, string> = {
  'Asia/Sanaa': 'Asia/Aden',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Bangkok',
  'Asia/Katmandu': 'Asia/Kolkata',
  'Asia/Dacca': 'Asia/Dhaka',
  'Africa/Tripoli': 'Africa/Tripoli',
  'Europe/Kiev': 'Europe/Istanbul',
  'Europe/Kyiv': 'Europe/Istanbul',
  'Asia/Hebron': 'Asia/Gaza',
  'Asia/Tel_Aviv': 'Asia/Jerusalem',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Pacific': 'America/Los_Angeles',
  'America/Detroit': 'America/New_York',
  'America/Montreal': 'America/Toronto',
  'Europe/Brussels': 'Europe/Paris',
  'Europe/Amsterdam': 'Europe/Paris',
  'Europe/Zurich': 'Europe/Berlin',
  'Europe/Vienna': 'Europe/Berlin',
  'Europe/Stockholm': 'Europe/Berlin',
  'Asia/Makassar': 'Asia/Jakarta',
  'Asia/Pontianak': 'Asia/Jakarta',
  'Asia/Brunei': 'Asia/Kuala_Lumpur',
};

// Preferred default city when multiple QIBLA_CITIES share an IANA timezone.
const PREFERRED_CITY_BY_TZ: Record<string, string> = {
  'Asia/Riyadh': 'الرياض',
  'Africa/Cairo': 'القاهرة',
  'Asia/Aden': 'صنعاء',
  'Asia/Dubai': 'دبي',
  'Asia/Baghdad': 'بغداد',
  'Asia/Damascus': 'دمشق',
  'Asia/Karachi': 'إسلام آباد',
  'Asia/Kolkata': 'نيودلهي',
  'Europe/Istanbul': 'إسطنبول',
  'Africa/Casablanca': 'الرباط',
};

function formatLabel(name: string, country: string, isEn: boolean): string {
  if (!country) return name;
  return `${name}${isEn ? ', ' : '، '}${country}`;
}

function approxTimezoneOffsetHours(tz: string): number | null {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(now);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    const match = raw.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return raw === 'GMT' || raw === 'UTC' ? 0 : null;
    const sign = match[1] === '-' ? -1 : 1;
    const hours = Number(match[2]);
    const mins = match[3] ? Number(match[3]) : 0;
    return sign * (hours + mins / 60);
  } catch {
    return null;
  }
}

export function matchCityByTimezone(timeZone?: string, browserOffsetMinutes?: number): QiblaCity {
  const rawTz = timeZone || (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return '';
    }
  })();

  const canonicalTz = TIMEZONE_ALIASES[rawTz] ?? rawTz;
  if (canonicalTz) {
    const preferredName = PREFERRED_CITY_BY_TZ[canonicalTz];
    if (preferredName) {
      const preferred = QIBLA_CITIES.find((c) => c.name === preferredName);
      if (preferred) return preferred;
    }
    const exact = QIBLA_CITIES.find((c) => c.tz === canonicalTz);
    if (exact) return exact;
  }

  // Fallback: closest city by UTC offset (JS getTimezoneOffset is minutes west of UTC, so negate it).
  const offsetMins = typeof browserOffsetMinutes === 'number'
    ? browserOffsetMinutes
    : new Date().getTimezoneOffset();
  const targetOffsetHours = -offsetMins / 60;

  let bestCity = QIBLA_CITIES.find((c) => c.name === 'مكة المكرمة') ?? QIBLA_CITIES[0];
  let bestDiff = Infinity;
  for (const city of QIBLA_CITIES) {
    const cityOffset = approxTimezoneOffsetHours(city.tz);
    if (cityOffset === null) continue;
    const diff = Math.abs(cityOffset - targetOffsetHours);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestCity = city;
    }
  }
  return bestCity;
}

interface GeoJsResponse {
  latitude?: string | number;
  longitude?: string | number;
  city?: string;
  country?: string;
  timezone?: string;
}

async function fetchIpApproxLocation(
  isEn: boolean,
  basePrefs?: Pick<PrayerLocation, 'method' | 'school' | 'highLatitude'>,
): Promise<ApproximateWebLocation | null> {
  if (typeof fetch !== 'function') return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : undefined;
  try {
    const response = await fetch(
      'https://get.geojs.io/v1/ip/geo.json',
      ctrl ? { signal: ctrl.signal } : undefined,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as GeoJsResponse;
    const lat = Number(data?.latitude);
    const lon = Number(data?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

    // Prefer clean localized city name if within ~80 km (~0.75°) of a bundled city.
    const nearest = findNearestCity(lat, lon);
    const nearEnough =
      nearest !== null &&
      Math.hypot(nearest.lat - lat, nearest.lon - lon) <= 0.75;

    const rawCity = typeof data.city === 'string' ? data.city.trim() : '';
    const rawCountry = typeof data.country === 'string' ? data.country.trim() : '';
    const name = nearEnough && nearest
      ? (isEn ? nearest.nameEn : nearest.name)
      : (rawCity || (isEn ? 'Approximate Location' : 'موقعي التقريبي'));
    const country = nearEnough && nearest
      ? (isEn ? nearest.countryEn : nearest.country)
      : rawCountry;
    const timezone =
      (typeof data.timezone === 'string' && data.timezone.trim()) ||
      nearest?.tz ||
      (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
          return 'UTC';
        }
      })();

    const sanitized = sanitizePrayerLocation({
      name,
      country,
      latitude: lat,
      longitude: lon,
      timezone,
      method: basePrefs?.method,
      school: basePrefs?.school,
      highLatitude: basePrefs?.highLatitude,
      origin: 'approximate',
    });
    if (!sanitized) return null;

    return {
      location: sanitized,
      label: formatLabel(sanitized.name, sanitized.country, isEn),
      source: 'network',
    };
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Returns true when a Web geolocation failure should automatically fall back
 * to approximate network/timezone detection (e.g. embedded iframe Permissions Policy
 * block, missing GPS sensor on desktop, timeout, or unsupported browser).
 */
export function shouldAutoFallbackOnWeb(res: LocationResult): boolean {
  if (res.ok) return false;
  if (res.policyBlocked) return true;
  return (
    res.reason === 'unavailable' ||
    res.reason === 'timeout' ||
    res.reason === 'unsupported'
  );
}

/**
 * Resolves an approximate web location using IP geolocation first (3.5s cap),
 * falling back seamlessly to the browser's IANA timezone when offline or blocked.
 */
export async function resolveApproximateWebLocation(
  isEn: boolean,
  basePrefs?: Pick<PrayerLocation, 'method' | 'school' | 'highLatitude'>,
): Promise<ApproximateWebLocation | null> {
  const ipResult = await fetchIpApproxLocation(isEn, basePrefs);
  if (ipResult) return ipResult;

  const city = matchCityByTimezone();
  const sanitized = sanitizePrayerLocation({
    name: isEn ? city.nameEn : city.name,
    country: isEn ? city.countryEn : city.country,
    latitude: city.lat,
    longitude: city.lon,
    timezone: city.tz,
    method: basePrefs?.method,
    school: basePrefs?.school,
    highLatitude: basePrefs?.highLatitude,
    origin: 'approximate',
  });
  if (!sanitized) return null;

  return {
    location: sanitized,
    label: formatLabel(sanitized.name, sanitized.country, isEn),
    source: 'timezone',
  };
}
