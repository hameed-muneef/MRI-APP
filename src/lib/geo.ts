export type TravelMode = 'walking' | 'driving';

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance in meters using the Haversine formula. */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return NaN;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(clamped));
}

/** Format straight-line distance in Arabic (م/كم) or English (m/km). */
export function formatArabicDistance(meters: number, locale: 'ar' | 'en' = 'ar'): string {
  const isEn = locale === 'en';
  if (!Number.isFinite(meters) || meters < 0) return isEn ? '0 m' : '0 م';
  if (meters < 1000) {
    return `${Math.round(meters)} ${isEn ? 'm' : 'م'}`;
  }
  const km = meters / 1000;
  const formatted = km >= 100 ? String(Math.round(km)) : km.toFixed(1).replace(/\.0$/, '');
  return `${formatted} ${isEn ? 'km' : 'كم'}`;
}

/**
 * عدد المساجد بصيغة عربية صحيحة: 1 «مسجد واحد»، 2 «مسجدان»، 3-10 جمع قلة «3 مساجد»، 11+ مفرد منصوب
 * «11 مسجدًا». الأرقام لاتينية كما في بقية الواجهة.
 */
export function formatMosqueCount(count: number, locale: 'ar' | 'en' = 'ar'): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (locale === 'en') return `${n.toLocaleString('en-US')} ${n === 1 ? 'mosque' : 'mosques'}`;
  const num = n.toLocaleString('ar-EG-u-nu-latn');
  if (n === 1) return 'مسجد واحد';
  if (n === 2) return 'مسجدان';
  if (n === 0) return `${num} مسجد`;
  const rem = n % 100;
  return rem >= 3 && rem <= 10 ? `${num} مساجد` : `${num} مسجدًا`;
}

/** Straight-line distance for a card: no false precision (nearest 10 m under 1 km, "< 50 m" / "أقل من 50 م" very close). */
export function formatCardDistance(meters: number, locale: 'ar' | 'en' = 'ar'): string {
  const isEn = locale === 'en';
  if (!Number.isFinite(meters) || meters < 0) return isEn ? '< 50 m' : 'أقل من 50 م';
  if (meters < 50) return isEn ? '< 50 m' : 'أقل من 50 م';
  if (meters < 1000) return `${Math.min(990, Math.round(meters / 10) * 10)} ${isEn ? 'm' : 'م'}`;
  return formatArabicDistance(meters, locale);
}

/**
 * Rough travel time label. Estimate only: walking 5 km/h on a route 1.3x the straight line,
 * driving 35 km/h in town on a route 1.4x. Rounded to 5 minutes so it does not look exact.
 */
export function formatTravelEstimate(meters: number, mode: TravelMode, locale: 'ar' | 'en' = 'ar'): string {
  const isEn = locale === 'en';
  const raw = mode === 'walking' ? (meters * 1.3) / (5000 / 60) : (meters * 1.4) / (35000 / 60);
  if (!Number.isFinite(raw) || raw < 5) return isEn ? '< 5 min' : 'أقل من 5 د';
  const rounded = Math.round(raw / 5) * 5;
  if (rounded < 60) return isEn ? `${rounded} min` : `${rounded} د`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (isEn) return m ? `${h} hr ${m} min` : `${h} hr`;
  return m ? `${h} س ${m} د` : `${h} س`;
}

/** Return a new array sorted strictly nearest-first by distanceMeters (with deterministic id tie-breaker). */
export function sortNearestFirst<T extends { distanceMeters: number; id?: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = a.distanceMeters - b.distanceMeters;
    if (diff !== 0) return diff;
    if (a.id !== undefined && b.id !== undefined) {
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    }
    return 0;
  });
}

/** Build the universal Google Maps directions URL using stored destination coordinates. */
export function buildGoogleMapsDirectionsUrl(
  lat: number,
  lon: number,
  travelMode: TravelMode = 'walking',
): string {
  const mode = travelMode === 'driving' ? 'driving' : 'walking';
  const clampedLat = Number.isFinite(lat) ? Math.min(90, Math.max(-90, lat)) : 0;
  const clampedLon = Number.isFinite(lon) ? Math.min(180, Math.max(-180, lon)) : 0;
  const safeLat = Number(clampedLat.toFixed(5));
  const safeLon = Number(clampedLon.toFixed(5));
  return `https://www.google.com/maps/dir/?api=1&destination=${safeLat},${safeLon}&travelmode=${mode}`;
}
