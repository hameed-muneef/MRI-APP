// src/lib/qibla-cities.ts
// قائمة مدن مضمّنة (Offline) لاختيار موقع يدوي. بيانات تقريبية (lat, lon).
export interface QiblaCity {
  name: string;
  country: string;
  /** English display names for the English UI; the Arabic fields stay the stable keys. */
  nameEn: string;
  countryEn: string;
  lat: number;
  lon: number;
  /** IANA timezone so offline prayer-time calculation works without network geocoding. */
  tz: string;
}

export const QIBLA_CITIES: QiblaCity[] = [
  { name: 'مكة المكرمة', country: 'السعودية', nameEn: 'Makkah', countryEn: 'Saudi Arabia', lat: 21.4225, lon: 39.8262, tz: 'Asia/Riyadh' },
  { name: 'المدينة المنورة', country: 'السعودية', nameEn: 'Madinah', countryEn: 'Saudi Arabia', lat: 24.4686, lon: 39.6142, tz: 'Asia/Riyadh' },
  { name: 'الرياض', country: 'السعودية', nameEn: 'Riyadh', countryEn: 'Saudi Arabia', lat: 24.7136, lon: 46.6753, tz: 'Asia/Riyadh' },
  { name: 'جدة', country: 'السعودية', nameEn: 'Jeddah', countryEn: 'Saudi Arabia', lat: 21.4858, lon: 39.1925, tz: 'Asia/Riyadh' },
  { name: 'الدمام', country: 'السعودية', nameEn: 'Dammam', countryEn: 'Saudi Arabia', lat: 26.4207, lon: 50.0888, tz: 'Asia/Riyadh' },
  { name: 'أبها', country: 'السعودية', nameEn: 'Abha', countryEn: 'Saudi Arabia', lat: 18.2164, lon: 42.5053, tz: 'Asia/Riyadh' },
  { name: 'تبوك', country: 'السعودية', nameEn: 'Tabuk', countryEn: 'Saudi Arabia', lat: 28.3838, lon: 36.5662, tz: 'Asia/Riyadh' },
  { name: 'القاهرة', country: 'مصر', nameEn: 'Cairo', countryEn: 'Egypt', lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo' },
  { name: 'الإسكندرية', country: 'مصر', nameEn: 'Alexandria', countryEn: 'Egypt', lat: 31.2001, lon: 29.9187, tz: 'Africa/Cairo' },
  { name: 'الجيزة', country: 'مصر', nameEn: 'Giza', countryEn: 'Egypt', lat: 30.0131, lon: 31.2089, tz: 'Africa/Cairo' },
  { name: 'أسوان', country: 'مصر', nameEn: 'Aswan', countryEn: 'Egypt', lat: 24.0889, lon: 32.8998, tz: 'Africa/Cairo' },
  { name: 'بغداد', country: 'العراق', nameEn: 'Baghdad', countryEn: 'Iraq', lat: 33.3128, lon: 44.3615, tz: 'Asia/Baghdad' },
  { name: 'البصرة', country: 'العراق', nameEn: 'Basra', countryEn: 'Iraq', lat: 30.5085, lon: 47.7804, tz: 'Asia/Baghdad' },
  { name: 'أربيل', country: 'العراق', nameEn: 'Erbil', countryEn: 'Iraq', lat: 36.1911, lon: 44.0093, tz: 'Asia/Baghdad' },
  { name: 'دمشق', country: 'سوريا', nameEn: 'Damascus', countryEn: 'Syria', lat: 33.5138, lon: 36.2765, tz: 'Asia/Damascus' },
  { name: 'حلب', country: 'سوريا', nameEn: 'Aleppo', countryEn: 'Syria', lat: 36.2021, lon: 37.1343, tz: 'Asia/Damascus' },
  { name: 'بيروت', country: 'لبنان', nameEn: 'Beirut', countryEn: 'Lebanon', lat: 33.8938, lon: 35.5018, tz: 'Asia/Beirut' },
  { name: 'عمّان', country: 'الأردن', nameEn: 'Amman', countryEn: 'Jordan', lat: 31.9454, lon: 35.9284, tz: 'Asia/Amman' },
  { name: 'القدس', country: 'فلسطين', nameEn: 'Jerusalem', countryEn: 'Palestine', lat: 31.7683, lon: 35.2137, tz: 'Asia/Jerusalem' },
  { name: 'غزة', country: 'فلسطين', nameEn: 'Gaza', countryEn: 'Palestine', lat: 31.5017, lon: 34.4668, tz: 'Asia/Gaza' },
  { name: 'الكويت', country: 'الكويت', nameEn: 'Kuwait City', countryEn: 'Kuwait', lat: 29.3759, lon: 47.9774, tz: 'Asia/Kuwait' },
  { name: 'الدوحة', country: 'قطر', nameEn: 'Doha', countryEn: 'Qatar', lat: 25.2854, lon: 51.531, tz: 'Asia/Qatar' },
  { name: 'أبوظبي', country: 'الإمارات', nameEn: 'Abu Dhabi', countryEn: 'United Arab Emirates', lat: 24.4539, lon: 54.3773, tz: 'Asia/Dubai' },
  { name: 'دبي', country: 'الإمارات', nameEn: 'Dubai', countryEn: 'United Arab Emirates', lat: 25.2048, lon: 55.2708, tz: 'Asia/Dubai' },
  { name: 'مسقط', country: 'عمان', nameEn: 'Muscat', countryEn: 'Oman', lat: 23.588, lon: 58.3829, tz: 'Asia/Muscat' },
  { name: 'صنعاء', country: 'اليمن', nameEn: 'Sanaa', countryEn: 'Yemen', lat: 15.3694, lon: 44.191, tz: 'Asia/Aden' },
  { name: 'عدن', country: 'اليمن', nameEn: 'Aden', countryEn: 'Yemen', lat: 12.7855, lon: 45.0187, tz: 'Asia/Aden' },
  { name: 'المنامة', country: 'البحرين', nameEn: 'Manama', countryEn: 'Bahrain', lat: 26.2285, lon: 50.586, tz: 'Asia/Bahrain' },
  { name: 'طهران', country: 'إيران', nameEn: 'Tehran', countryEn: 'Iran', lat: 35.6892, lon: 51.389, tz: 'Asia/Tehran' },
  { name: 'كابول', country: 'أفغانستان', nameEn: 'Kabul', countryEn: 'Afghanistan', lat: 34.5553, lon: 69.2075, tz: 'Asia/Kabul' },
  { name: 'إسلام آباد', country: 'باكستان', nameEn: 'Islamabad', countryEn: 'Pakistan', lat: 33.6844, lon: 73.0479, tz: 'Asia/Karachi' },
  { name: 'كراشي', country: 'باكستان', nameEn: 'Karachi', countryEn: 'Pakistan', lat: 24.8607, lon: 67.0011, tz: 'Asia/Karachi' },
  { name: 'لاهور', country: 'باكستان', nameEn: 'Lahore', countryEn: 'Pakistan', lat: 31.5204, lon: 74.3587, tz: 'Asia/Karachi' },
  { name: 'نيودلهي', country: 'الهند', nameEn: 'New Delhi', countryEn: 'India', lat: 28.6139, lon: 77.209, tz: 'Asia/Kolkata' },
  { name: 'مومباي', country: 'الهند', nameEn: 'Mumbai', countryEn: 'India', lat: 19.076, lon: 72.8777, tz: 'Asia/Kolkata' },
  { name: 'دكا', country: 'بنغلاديش', nameEn: 'Dhaka', countryEn: 'Bangladesh', lat: 23.8103, lon: 90.4125, tz: 'Asia/Dhaka' },
  { name: 'جاكرتا', country: 'إندونيسيا', nameEn: 'Jakarta', countryEn: 'Indonesia', lat: -6.2088, lon: 106.8456, tz: 'Asia/Jakarta' },
  { name: 'كوالالمبور', country: 'ماليزيا', nameEn: 'Kuala Lumpur', countryEn: 'Malaysia', lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' },
  { name: 'سنغافورة', country: 'سنغافورة', nameEn: 'Singapore', countryEn: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore' },
  { name: 'إسطنبول', country: 'تركيا', nameEn: 'Istanbul', countryEn: 'Turkey', lat: 41.0082, lon: 28.9784, tz: 'Europe/Istanbul' },
  { name: 'أنقرة', country: 'تركيا', nameEn: 'Ankara', countryEn: 'Turkey', lat: 39.9334, lon: 32.8597, tz: 'Europe/Istanbul' },
  { name: 'الخرطوم', country: 'السودان', nameEn: 'Khartoum', countryEn: 'Sudan', lat: 15.5007, lon: 32.5599, tz: 'Africa/Khartoum' },
  { name: 'نواكشوط', country: 'موريتانيا', nameEn: 'Nouakchott', countryEn: 'Mauritania', lat: 18.0735, lon: -15.9582, tz: 'Africa/Nouakchott' },
  { name: 'الرباط', country: 'المغرب', nameEn: 'Rabat', countryEn: 'Morocco', lat: 34.0209, lon: -6.8416, tz: 'Africa/Casablanca' },
  { name: 'الدار البيضاء', country: 'المغرب', nameEn: 'Casablanca', countryEn: 'Morocco', lat: 33.5731, lon: -7.5898, tz: 'Africa/Casablanca' },
  { name: 'الجزائر', country: 'الجزائر', nameEn: 'Algiers', countryEn: 'Algeria', lat: 36.7538, lon: 3.0588, tz: 'Africa/Algiers' },
  { name: 'تونس', country: 'تونس', nameEn: 'Tunis', countryEn: 'Tunisia', lat: 36.8065, lon: 10.1815, tz: 'Africa/Tunis' },
  { name: 'طرابلس', country: 'ليبيا', nameEn: 'Tripoli', countryEn: 'Libya', lat: 32.8872, lon: 13.1913, tz: 'Africa/Tripoli' },
  { name: 'نيامي', country: 'النيجر', nameEn: 'Niamey', countryEn: 'Niger', lat: 13.5116, lon: 2.1254, tz: 'Africa/Niamey' },
  { name: 'أبوجا', country: 'نيجيريا', nameEn: 'Abuja', countryEn: 'Nigeria', lat: 9.0765, lon: 7.3986, tz: 'Africa/Lagos' },
  { name: 'لندن', country: 'المملكة المتحدة', nameEn: 'London', countryEn: 'United Kingdom', lat: 51.5074, lon: -0.1278, tz: 'Europe/London' },
  { name: 'باريس', country: 'فرنسا', nameEn: 'Paris', countryEn: 'France', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris' },
  { name: 'برلين', country: 'ألمانيا', nameEn: 'Berlin', countryEn: 'Germany', lat: 52.52, lon: 13.405, tz: 'Europe/Berlin' },
  { name: 'روما', country: 'إيطاليا', nameEn: 'Rome', countryEn: 'Italy', lat: 41.9028, lon: 12.4964, tz: 'Europe/Rome' },
  { name: 'مدريد', country: 'إسبانيا', nameEn: 'Madrid', countryEn: 'Spain', lat: 40.4168, lon: -3.7038, tz: 'Europe/Madrid' },
  { name: 'موسكو', country: 'روسيا', nameEn: 'Moscow', countryEn: 'Russia', lat: 55.7558, lon: 37.6173, tz: 'Europe/Moscow' },
  { name: 'نيويورك', country: 'الولايات المتحدة', nameEn: 'New York', countryEn: 'United States', lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
  { name: 'لوس أنجلوس', country: 'الولايات المتحدة', nameEn: 'Los Angeles', countryEn: 'United States', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'شيكاغو', country: 'الولايات المتحدة', nameEn: 'Chicago', countryEn: 'United States', lat: 41.8781, lon: -87.6298, tz: 'America/Chicago' },
  { name: 'تورونتو', country: 'كندا', nameEn: 'Toronto', countryEn: 'Canada', lat: 43.6532, lon: -79.3832, tz: 'America/Toronto' },
  { name: 'سيدني', country: 'أستراليا', nameEn: 'Sydney', countryEn: 'Australia', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' },
  { name: 'ملبورن', country: 'أستراليا', nameEn: 'Melbourne', countryEn: 'Australia', lat: -37.8136, lon: 144.9631, tz: 'Australia/Melbourne' },
  { name: 'طوكيو', country: 'اليابان', nameEn: 'Tokyo', countryEn: 'Japan', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo' },
  { name: 'بكين', country: 'الصين', nameEn: 'Beijing', countryEn: 'China', lat: 39.9042, lon: 116.4074, tz: 'Asia/Shanghai' },
];

export function findNearestCity(lat: number, lon: number): QiblaCity | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let best: QiblaCity | null = null;
  let bestD = Infinity;
  for (const c of QIBLA_CITIES) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

export function searchCities(query: string): QiblaCity[] {
  const q = normalizeSearchText(query);
  if (!q) return QIBLA_CITIES.slice(0, 30);
  return QIBLA_CITIES.filter((c) =>
    normalizeSearchText(c.name).includes(q) ||
    normalizeSearchText(c.country).includes(q) ||
    c.nameEn.toLowerCase().includes(q) ||
    c.countryEn.toLowerCase().includes(q),
  ).slice(0, 40);
}
