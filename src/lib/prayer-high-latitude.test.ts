// قاعدة خطوط العرض العالية: نصف الليل تحت 48° وسُبع الليل فوقها (HighLatitudeRule.recommended).
// الاختبار يثبت أمرين: أن المدن المنخفضة (القاهرة) لا يتغيّر فيها شيء، وأن لندن صيفًا
// — حيث لا تصل الشمس إلى زاوية 18° أصلًا — كانت تُعطي فجرًا وعشاءً في اللحظة نفسها
// (01:02 بتوقيت لندن) قبل التغيير، وتصبح أوقاتًا معقولة بعده.
import { describe, expect, it } from 'vitest';
import { PrayerTimes, CalculationMethod, Coordinates, HighLatitudeRule, Madhab } from 'adhan';
import { computeDayPrayerStrings, computePrayerTimes } from './prayer-schedule';

function withRule(lat: number, lon: number, date: Date, rule: string) {
  const coords = new Coordinates(lat, lon);
  const params = CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Shafi;
  params.highLatitudeRule = rule as never;
  return new PrayerTimes(coords, date, params);
}

const recommended = (lat: number, lon: number) => HighLatitudeRule.recommended(new Coordinates(lat, lon));

describe('قاعدة خطوط العرض العالية', () => {
  it('لا تغيّر شيئًا للقاهرة (30°) في ديسمبر', () => {
    for (let d = 7; d <= 13; d++) {
      const date = new Date(Date.UTC(2026, 11, d, 12));
      const mid = withRule(30.0444, 31.2357, date, HighLatitudeRule.MiddleOfTheNight);
      const rec = withRule(30.0444, 31.2357, date, recommended(30.0444, 31.2357));
      expect(rec.fajr.getTime()).toBe(mid.fajr.getTime());
      expect(rec.isha.getTime()).toBe(mid.isha.getTime());
    }
  });

  it('لا تغيّر شيئًا للندن (51.5°) في ديسمبر: الشمس تصل -18° في الشتاء', () => {
    for (let d = 7; d <= 13; d++) {
      const date = new Date(Date.UTC(2026, 11, d, 12));
      const mid = withRule(51.5074, -0.1278, date, HighLatitudeRule.MiddleOfTheNight);
      const rec = withRule(51.5074, -0.1278, date, recommended(51.5074, -0.1278));
      expect(rec.fajr.getTime()).toBe(mid.fajr.getTime());
      expect(rec.isha.getTime()).toBe(mid.isha.getTime());
    }
  });

  it('تصلح لندن صيفًا: الفجر والعشاء لا يقعان في اللحظة نفسها', () => {
    const date = new Date(Date.UTC(2026, 5, 21, 12));
    const mid = withRule(51.5074, -0.1278, date, HighLatitudeRule.MiddleOfTheNight);
    const rec = withRule(51.5074, -0.1278, date, recommended(51.5074, -0.1278));
    // قبل: الفجر 01:02 والعشاء 01:02 من اليوم التالي — أي أن العشاء يقع بعد منتصف الليل
    // بفارق يوم كامل عن الفجر، وهي نتيجة غير قابلة للاستخدام عمليًا.
    const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3600000;
    expect(hours(mid.fajr, mid.isha)).toBeGreaterThan(20);
    expect(mid.fajr.getUTCHours()).toBeLessThan(1);
    // بعد: نفس اليوم، والفجر بعد شروق الشمس بوقت معقول والعشاء قبل منتصف الليل.
    expect(hours(rec.fajr, rec.isha)).toBeGreaterThan(15);
    expect(hours(rec.fajr, rec.isha)).toBeLessThan(21);
    expect(rec.fajr.getUTCHours()).toBeGreaterThanOrEqual(2);
    expect(rec.isha.getUTCHours()).toBeGreaterThanOrEqual(20);
    // الفجر يتأخر عن 01:02، والعشاء يأتي قبل 01:02 من اليوم التالي.
    expect(rec.fajr.getTime()).toBeGreaterThan(mid.fajr.getTime());
    expect(rec.isha.getTime()).toBeLessThan(mid.isha.getTime());
  });

  it('التطبيق يستخدم القاعدة الموصى بها فعليًا', () => {
    const map = computeDayPrayerStrings(
      { latitude: 51.5074, longitude: -0.1278 },
      new Date(Date.UTC(2026, 5, 21, 12)),
      'MuslimWorldLeague',
      'Shafi',
      'Europe/London',
    );
    // 21 يونيو 2026 بتوقيت لندن الصيفي (BST = UTC+1)
    expect(map['الفجر']).toBe('03:40');
    expect(map['العشاء']).toBe('22:25');
    expect(map['الفجر']).not.toBe(map['العشاء']);
  });
});

describe('تطابق المعروض مع المسلَّح', () => {
  it('نص hhmm هو نفس دقيقة الوقت المسلَّح', () => {
    const rows = computePrayerTimes(
      { latitude: 30.0444, longitude: 31.2357 },
      new Date(Date.UTC(2026, 11, 7, 12)),
      'Egyptian',
      'Shafi',
    );
    for (const row of rows) {
      const at = new Date(row.at);
      const expected = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
      expect(row.hhmm, row.prayer).toBe(expected);
      // ولا ثوانٍ كسرية: الوقت مقرَّب لدقيقة كاملة كما يعرضه التطبيق.
      expect(at.getSeconds(), row.prayer).toBe(0);
    }
  });
});
