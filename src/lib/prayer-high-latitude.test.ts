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

// الاختيار الجديد
// الاختيار الجديد: القاعدة صارت إعدادًا في شاشة الموقع بدل قاعدة واحدة مفروضة.
// الافتراضي (بلا اختيار) هو 'auto' = recommended() = سلوك التطبيق قبل التغيير حرفيًا،
// فلا يتغيّر وقت أحد إلا إذا اختار قاعدة صريحة.
type Rule = 'auto' | 'seventh' | 'middle' | 'angle';

const londonWeek = (highLatitude?: Rule) =>
  Array.from({length: 7}, (_, i) => {
    const map = computeDayPrayerStrings(
      {latitude: 51.5074, longitude: -0.1278, ...(highLatitude ? {highLatitude} : {})},
      new Date(Date.UTC(2026, 5, 13 + i, 12)),
      'MuslimWorldLeague',
      'Shafi',
      'Europe/London',
    );
    return `${map['الفجر']}/${map['العشاء']}`;
  });

const cairoWeek = (month: number, highLatitude?: Rule) =>
  Array.from({length: 7}, (_, i) =>
    computeDayPrayerStrings(
      {latitude: 30.0444, longitude: 31.2357, ...(highLatitude ? {highLatitude} : {})},
      new Date(Date.UTC(2026, month, 7 + i, 12)),
      'Egyptian',
      'Shafi',
      'Africa/Cairo',
    ),
  );

describe('اختيار قاعدة خطوط العرض العالية', () => {
  it('الافتراضي بلا اختيار = تلقائي: لندن يونيو لا تتغيّر عمّا كانت عليه', () => {
    expect(londonWeek()).toEqual(londonWeek('auto'));
    // نفس أرقام ما قبل التغيير، أسبوع 13–19 يونيو 2026 بتوقيت لندن الصيفي.
    expect(londonWeek()).toEqual([
      '03:40/22:22', '03:39/22:22', '03:39/22:23', '03:39/22:23',
      '03:39/22:24', '03:40/22:24', '03:40/22:24',
    ]);
  });

  it('القاهرة شتاءً: القواعد كلها متطابقة (الليل طويل فلا يقيّد الحدّ الآمن)', () => {
    const base = cairoWeek(11);
    for (const rule of ['auto', 'seventh', 'middle', 'angle'] as Rule[]) expect(cairoWeek(11, rule)).toEqual(base);
    expect(base[0]['الفجر']).toBe('05:06');
  });

  it('القاهرة صيفًا: «تلقائي» يحفظ الأوقات الحالية، و«سُبع الليل» يؤخّر الفجر 19 دقيقة', () => {
    // الليل قصير في يوليو، فيقيّد الحدّ الآمن الفجر حتى عند 30°: نصف الليل يعطي 04:15
    // وسُبع الليل يعطي 04:34. لهذا الافتراضي «تلقائي» لا «سُبع الليل».
    expect(cairoWeek(6)[0]['الفجر']).toBe('04:15');
    expect(cairoWeek(6, 'auto')).toEqual(cairoWeek(6));
    expect(cairoWeek(6, 'seventh')[0]['الفجر']).toBe('04:34');
    expect(cairoWeek(6, 'middle')).toEqual(cairoWeek(6));
  });

  it('لندن 21 يونيو 2026: لكل قاعدة نتيجتها', () => {
    const one = (rule: Rule) => {
      const map = computeDayPrayerStrings(
        {latitude: 51.5074, longitude: -0.1278, highLatitude: rule},
        new Date(Date.UTC(2026, 5, 21, 12)),
        'MuslimWorldLeague',
        'Shafi',
        'Europe/London',
      );
      return `${map['الفجر']}/${map['العشاء']}`;
    };
    expect(one('auto')).toBe('03:40/22:25');
    expect(one('seventh')).toBe('03:40/22:25');
    expect(one('middle')).toBe('01:02/01:02');
    expect(one('angle')).toBe('02:31/23:27');
  });

  it('زاوية الشفق هي الأقرب لجدول لندن الموحد (الفجر 02:40)، لا سُبع الليل', () => {
    // East London Mosque (London Unified) في 21 يونيو 2026: يبدأ الفجر 02:40 والعشاء 22:43.
    const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
    const gap = (hhmm: string, target: string) => Math.abs(minutes(hhmm) - minutes(target));
    const map = (rule: Rule) =>
      computeDayPrayerStrings(
        {latitude: 51.5074, longitude: -0.1278, highLatitude: rule},
        new Date(Date.UTC(2026, 5, 21, 12)),
        'MuslimWorldLeague',
        'Shafi',
        'Europe/London',
      );
    expect(gap(map('angle')['الفجر'], '02:40')).toBeLessThan(gap(map('seventh')['الفجر'], '02:40'));
    expect(gap(map('angle')['الفجر'], '02:40')).toBeLessThanOrEqual(10);
  });
});
