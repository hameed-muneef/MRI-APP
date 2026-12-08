import {describe, expect, it} from 'vitest';
import {defaultMethodForCoordinates, type PrayerMethod} from './prayer-schedule';

// تثبيت طريقة الحساب لكل مدينة في القايمة: الطريقة اللي كانت سايدة قبل إصلاح صناديق
// بغداد وصنعاء، عشان أي تعديل مستقبلي في الصناديق ما يغيّرش طريقة مدينة تانية بالغلط.
type PinnedCity = {name: string; lat: number; lon: number; before: PrayerMethod; now: PrayerMethod};

const CITIES: PinnedCity[] = [
  {name: 'Mecca', lat: 21.42, lon: 39.83, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Medina', lat: 24.47, lon: 39.61, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Riyadh', lat: 24.71, lon: 46.68, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Jeddah', lat: 21.49, lon: 39.19, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Cairo', lat: 30.04, lon: 31.24, before: 'Egyptian', now: 'Egyptian'},
  {name: 'Alexandria', lat: 31.2, lon: 29.92, before: 'Egyptian', now: 'Egyptian'},
  {name: 'Khartoum', lat: 15.5, lon: 32.56, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Amman', lat: 31.95, lon: 35.93, before: 'Egyptian', now: 'Egyptian'},
  {name: 'Beirut', lat: 33.89, lon: 35.5, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Damascus', lat: 33.51, lon: 36.29, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Jerusalem', lat: 31.77, lon: 35.21, before: 'Egyptian', now: 'Egyptian'},
  {name: 'Gaza', lat: 31.5, lon: 34.47, before: 'Egyptian', now: 'Egyptian'},
  {name: 'Doha', lat: 25.29, lon: 51.53, before: 'Qatar', now: 'Qatar'},
  {name: 'Dubai', lat: 25.2, lon: 55.27, before: 'Dubai', now: 'Dubai'},
  {name: 'AbuDhabi', lat: 24.45, lon: 54.38, before: 'Dubai', now: 'Dubai'},
  {name: 'Muscat', lat: 23.59, lon: 58.41, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'KuwaitCity', lat: 29.37, lon: 47.98, before: 'Kuwait', now: 'Kuwait'},
  {name: 'Istanbul', lat: 41.01, lon: 28.98, before: 'Turkey', now: 'Turkey'},
  {name: 'Ankara', lat: 39.93, lon: 32.86, before: 'Turkey', now: 'Turkey'},
  {name: 'Izmir', lat: 38.42, lon: 27.14, before: 'Turkey', now: 'Turkey'},
  {name: 'Tehran', lat: 35.69, lon: 51.39, before: 'Tehran', now: 'Tehran'},
  {name: 'Mashhad', lat: 36.3, lon: 59.61, before: 'Tehran', now: 'Tehran'},
  {name: 'Ahvaz', lat: 31.32, lon: 48.67, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Baghdad', lat: 33.31, lon: 44.36, before: 'Tehran', now: 'MuslimWorldLeague'},
  {name: 'Basra', lat: 30.51, lon: 47.78, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Mosul', lat: 36.34, lon: 43.13, before: 'Turkey', now: 'Turkey'},
  {name: 'Erbil', lat: 36.19, lon: 44.01, before: 'Turkey', now: 'Turkey'},
  {name: 'Sanaa', lat: 15.35, lon: 44.21, before: 'MuslimWorldLeague', now: 'UmmAlQura'},
  {name: 'Aden', lat: 12.79, lon: 45.03, before: 'MuslimWorldLeague', now: 'UmmAlQura'},
  {name: 'Asmara', lat: 15.32, lon: 38.93, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Djibouti', lat: 11.59, lon: 43.15, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'AddisAbaba', lat: 9.03, lon: 38.74, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Karachi', lat: 24.86, lon: 67.01, before: 'Karachi', now: 'Karachi'},
  {name: 'Lahore', lat: 31.55, lon: 74.34, before: 'Karachi', now: 'Karachi'},
  {name: 'Islamabad', lat: 33.68, lon: 73.05, before: 'Karachi', now: 'Karachi'},
  {name: 'Kabul', lat: 34.53, lon: 69.17, before: 'Karachi', now: 'Karachi'},
  {name: 'Delhi', lat: 28.61, lon: 77.21, before: 'Karachi', now: 'Karachi'},
  {name: 'Dhaka', lat: 23.81, lon: 90.41, before: 'Karachi', now: 'Karachi'},
  {name: 'Jakarta', lat: -6.21, lon: 106.85, before: 'Singapore', now: 'Singapore'},
  {name: 'KualaLumpur', lat: 3.14, lon: 101.69, before: 'Singapore', now: 'Singapore'},
  {name: 'Singapore', lat: 1.35, lon: 103.82, before: 'Singapore', now: 'Singapore'},
  {name: 'Casablanca', lat: 33.57, lon: -7.59, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Algiers', lat: 36.75, lon: 3.06, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Tunis', lat: 36.81, lon: 10.18, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Tripoli', lat: 32.89, lon: 13.19, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'London', lat: 51.51, lon: -0.13, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Paris', lat: 48.86, lon: 2.35, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'NewYork', lat: 40.71, lon: -74.01, before: 'NorthAmerica', now: 'NorthAmerica'},
  {name: 'Toronto', lat: 43.65, lon: -79.38, before: 'NorthAmerica', now: 'NorthAmerica'},
  {name: 'Nairobi', lat: -1.29, lon: 36.82, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Lagos', lat: 6.52, lon: 3.38, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Dakar', lat: 14.72, lon: -17.47, before: 'MuslimWorldLeague', now: 'MuslimWorldLeague'},
  {name: 'Salalah', lat: 17.02, lon: 54.09, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Taqah', lat: 17.04, lon: 54.4, before: 'UmmAlQura', now: 'UmmAlQura'},
  {name: 'Mirbat', lat: 16.99, lon: 54.69, before: 'UmmAlQura', now: 'UmmAlQura'},
];

describe('صناديق الطريقة التلقائية: بغداد وصنعاء بس', () => {
  it('كل مدينة محافظة على طريقتها الحالية (مفيش drift)', () => {
    for (const city of CITIES) {
      expect({city: city.name, method: defaultMethodForCoordinates(city.lat, city.lon)})
        .toEqual({city: city.name, method: city.now});
    }
  });

  it('المدن اللي اتغيّرت طريقتها محصورة في بغداد ومدن اليمن', () => {
    const moved = CITIES
      .filter((city) => city.before !== defaultMethodForCoordinates(city.lat, city.lon))
      .map((city) => `${city.name}:${city.before}->${defaultMethodForCoordinates(city.lat, city.lon)}`);
    // تلات مدن: بغداد (خرجت من صندوق طهران) وصنعاء وعدن (دخلوا صندوق اليمن).
    expect(moved.sort()).toEqual([
      'Aden:MuslimWorldLeague->UmmAlQura',
      'Baghdad:Tehran->MuslimWorldLeague',
      'Sanaa:MuslimWorldLeague->UmmAlQura',
    ]);
  });

  it('بغداد مش على طريقة طهران، وصنعاء على أم القرى', () => {
    expect(defaultMethodForCoordinates(33.31, 44.36)).toBe('MuslimWorldLeague');
    expect(defaultMethodForCoordinates(15.35, 44.21)).toBe('UmmAlQura');
  });

  it('ظفار (صلالة 54.09 شرق) بره صندوق اليمن ومحافظة على طريقتها', () => {
    expect(defaultMethodForCoordinates(17.02, 54.09)).toBe('UmmAlQura');
    expect(defaultMethodForCoordinates(17.04, 54.40)).toBe('UmmAlQura');
    expect(defaultMethodForCoordinates(16.99, 54.69)).toBe('UmmAlQura');
  });
});
