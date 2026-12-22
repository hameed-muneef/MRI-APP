import {describe, expect, it} from 'vitest';
import {hijriParts, isProhibitedFastingHijri} from '../hijri';
import {DEFAULT_NOTIFICATION_PREFERENCE, type NotificationPreference} from '../notifications/types';
import {pickDueItems} from '../notifications/engine';
import {
  FASTING_SLOT_GRACE_MS,
  dueFastingNotifications,
  fastingSlotsForDay,
  type FastingNotifyInput,
} from './fasting-notify';
import type {CoachSettings} from './types';
import {detectSeasonalPrompts} from './motivator';

const prefs = (over: Partial<NotificationPreference> = {}): NotificationPreference => ({
  ...DEFAULT_NOTIFICATION_PREFERENCE,
  ...over,
});

/** لحظة في اليوم نفسه بساعة محددة — local time. */
const at = (day: Date, hour: number, minute = 0): Date =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);

const ymd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** أول يوم يطابق الشرط خلال 800 يوم — لتواريخ أم القرى المتغيّرة. */
function findDay(from: Date, match: (d: Date) => boolean): Date {
  for (let i = 0; i < 800; i += 1) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12);
    if (match(d)) return d;
  }
  throw new Error('لم يُعثر على يوم مطابق خلال 800 يوم');
}

const weekdayIs = (day: number) => (d: Date): boolean => d.getDay() === day;
/** اليوم الأبيض (13 هجري) غير المحرَّم وغير falls في رمضان. */
const isWhiteDay = (d: Date): boolean => {
  const h = hijriParts(d);
  return Boolean(h && h.day === 13 && h.month !== 9 && !isProhibitedFastingHijri(h));
};

const base = (now: Date, over: Partial<FastingNotifyInput> = {}): FastingNotifyInput => ({
  now,
  prefs: prefs(),
  systemPermissionGranted: true,
  ...over,
});

describe('إشعارات صيام المدرّب — الإثنين والخميس', () => {
  const sunday = findDay(new Date(2026, 0, 4), weekdayIs(0));
  const monday = findDay(new Date(2026, 0, 5), weekdayIs(1));

  it('تهيئة المساء (الأحد 18:00) لا تُطلق قبل موعدها', () => {
    expect(dueFastingNotifications(base(at(sunday, 17, 59)))).toHaveLength(0);
    const due = dueFastingNotifications(base(at(sunday, 18, 5)));
    const prep = due.find(item => item.candidate.targetId === 'season:prep-monday');
    expect(prep).toBeDefined();
    expect(prep!.key).toBe(`coach:sunnah_fasting:${ymd(sunday)}:season:prep-monday`);
    expect(prep!.at).toEqual(at(sunday, 18, 0));
  });

  it('تهيئة المساء تُطلق داخل نافذة التسامح ثم تنتهي', () => {
    // 21:00 = 3 ساعات بعد الموعده (ضمن 4 ساعات التسامح وقبل السكوت 22:00)
    const late = dueFastingNotifications(base(at(sunday, 21, 0)));
    expect(late.some(item => item.candidate.targetId === 'season:prep-monday')).toBe(true);
    // بعد انتهاء نافذة التسامح لا يُطلق مهما فُتح التطبيق
    const afterGrace = at(sunday, 18, 0).getTime() + FASTING_SLOT_GRACE_MS + 60_000;
    expect(dueFastingNotifications(base(new Date(afterGrace)))).toHaveLength(0);
  });

  it('صباح الصيام (الإثنين) يُدفع إلى نهاية ساعات السكوت الافتراضية (06:00)', () => {
    // الافتراضي: ساعات سكوت 22:00–06:00، فيبقى التنبيه مكتومًا عند 04:31
    expect(dueFastingNotifications(base(at(monday, 4, 31)))).toHaveLength(0);
    const due = dueFastingNotifications(base(at(monday, 6, 1)));
    const morning = due.find(item => item.candidate.targetId === 'season:monday');
    expect(morning).toBeDefined();
    expect(morning!.at).toEqual(at(monday, 6, 0));
  });

  it('صباح الصيام يبقى 04:30 حين تُعطَّل ساعات السكوت', () => {
    const settings: CoachSettings = {globalEnabled: true, preferences: {quietHoursEnabled: false}};
    const due = dueFastingNotifications(base(at(monday, 4, 31), {coachSettings: settings}));
    const morning = due.find(item => item.candidate.targetId === 'season:monday');
    expect(morning).toBeDefined();
    expect(morning!.at).toEqual(at(monday, 4, 30));
  });

  it('تعطيل تفضيل صيام السنة يوقف التنبيهات كلها', () => {
    const settings: CoachSettings = {globalEnabled: true, preferences: {sunnahFasting: false}};
    expect(fastingSlotsForDay(at(monday, 6, 0), settings)).toHaveLength(0);
    expect(dueFastingNotifications(base(at(monday, 6, 1), {coachSettings: settings}))).toHaveLength(0);
  });

  it('إيقاف المدرّب (master switch) يمنع الإرسال', () => {
    const settings: CoachSettings = {globalEnabled: false, suggestionsMuted: true};
    expect(dueFastingNotifications(base(at(monday, 6, 1), {coachSettings: settings}))).toHaveLength(0);
  });

  it('غياب إذن النظام يمنع الإرسال', () => {
    expect(
      dueFastingNotifications(base(at(monday, 6, 1), {systemPermissionGranted: false})),
    ).toHaveLength(0);
  });
});

describe('إشعارات صيام المدرّب — اليوم الأبيض', () => {
  const white = findDay(new Date(2026, 5, 1), isWhiteDay);

  it('يُبلَّغ يوم واحد فقط: الثالث عشر عند 10:00', () => {
    const due = dueFastingNotifications(base(at(white, 10, 1)));
    const day = due.find(item => item.candidate.targetId.startsWith('season:white-days:'));
    expect(day).toBeDefined();
    expect(day!.at).toEqual(at(white, 10, 0));
    expect(day!.candidate.targetId.endsWith(':13')).toBe(true);
    // قبل الموعده لا يُطلق
    expect(
      dueFastingNotifications(base(at(white, 9, 59))).filter(item =>
        item.candidate.targetId.startsWith('season:white-days:'),
      ),
    ).toHaveLength(0);
  });

  it('لا تحضير في الـ12 ولا تكرار في 14 و15', () => {
    const neighbours = [-1, 1, 2].map(offset =>
      new Date(white.getFullYear(), white.getMonth(), white.getDate() + offset, 12),
    );
    for (const day of neighbours) {
      const noon = at(day, 12, 0);
      const due = dueFastingNotifications(base(noon));
      expect(due.filter(item => item.candidate.targetId.startsWith('season:white-days:'))).toHaveLength(0);
      expect(fastingSlotsForDay(noon).filter(slot => slot.candidate.targetId.startsWith('season:white-days:'))).toHaveLength(0);
    }
  });

  it('اليوم الأبيض المحرَّم (13 ذو الحجة — التشريق) بلا إشعار', () => {
    const tashriq = findDay(new Date(2026, 0, 1), d => {
      const h = hijriParts(d);
      return Boolean(h && h.month === 12 && h.day === 13);
    });
    expect(fastingSlotsForDay(at(tashriq, 10, 0)).filter(s => s.candidate.targetId.startsWith('season:white-days:'))).toHaveLength(0);
  });
});

describe('سياسة الإشعارات المركزية على تنبيهات الصيام', () => {
  const monday = findDay(new Date(2026, 0, 5), weekdayIs(1));
  const key = `coach:sunnah_fasting:${ymd(monday)}:season:monday`;

  it('المفتاح المُسلَّم سابقًا لا يعيد الإرسال', () => {
    expect(dueFastingNotifications(base(at(monday, 6, 1), {sentKeys: [key]}))).toHaveLength(0);
  });

  it('الميزانية اليومية (2 افتراضيًا) تمنع ما يتجاوزها', () => {
    // مفتاحا فئة أخرى سُلِّما اليوم + مفتاح الصيام نفسه
    const sent = [
      `coach:morning_planning:${ymd(monday)}:daily-plan`,
      `coach:worship:${ymd(monday)}:wird`,
      key,
    ];
    expect(dueFastingNotifications(base(at(monday, 6, 1), {sentKeys: sent}))).toHaveLength(0);
    // بمفتاحَي فئة أخرى فقط (الميزانية ممتلئة) يبقى الصيام محجوبًا حتى دون مفتاحه
    expect(
      dueFastingNotifications(base(at(monday, 6, 1), {sentKeys: sent.slice(0, 2)})),
    ).toHaveLength(0);
  });

  it('ساعات السكوت الخارجية (تطبيق) تؤجل التسليم إلى نهاية النافذة ولا تحذفه', () => {
    const quiet = prefs({quiet_hours: {enabled: true, start: '16:00', end: '23:00'}});
    // تهيئة المساء 18:00 داخل سكوت التطبيق: لا تسليم في وقتها
    const sunday = findDay(new Date(2026, 0, 4), weekdayIs(0));
    expect(dueFastingNotifications(base(at(sunday, 18, 5), {prefs: quiet}))).toHaveLength(0);
    // لكنها لا تُحذف: تصل في أول دقيقة بعد النافذة وبوقتها المؤجل ظاهرًا.
    const later = dueFastingNotifications(base(at(sunday, 23, 1), {prefs: quiet}));
    const prep = later.find(item => item.candidate.targetId === 'season:prep-monday');
    expect(prep).toBeDefined();
    expect(prep!.at).toEqual(at(sunday, 23, 1));
  });
});

describe('ربط محرك المستحقات', () => {
  const monday = findDay(new Date(2026, 0, 5), weekdayIs(1));

  it('pickDueItems يعيد بند coach عند استحقاقه ولا يكرّره', () => {
    const due = pickDueItems([], null, prefs(), new Set(), at(monday, 6, 1), [], undefined, {
      systemPermissionGranted: true,
    });
    const coachItem = due.find(item => item.kind === 'coach');
    expect(coachItem).toBeDefined();
    expect(coachItem!.key).toBe(`coach:sunnah_fasting:${ymd(monday)}:season:monday`);

    const fired = new Set([coachItem!.key]);
    const again = pickDueItems([], null, prefs(), fired, at(monday, 6, 5), [], undefined, {
      systemPermissionGranted: true,
    });
    expect(again.filter(item => item.kind === 'coach')).toHaveLength(0);
  });

  it('بدون إذن النظام لا يعيد المحرك بند coach', () => {
    const due = pickDueItems([], null, prefs(), new Set(), at(monday, 6, 1), [], undefined, {
      systemPermissionGranted: false,
    });
    expect(due.filter(item => item.kind === 'coach')).toHaveLength(0);
  });
});

describe('بتر بطاقات المواسم لا يُسقط صيام الإثنين والخميس', () => {
  // الإثنين 14 شوال 1448: موسم الست من شوال + يوم أبيض (14) يملأان البطاقتين،
  // فكان بتر slice(0,2) يُسقط season:monday ويمنع تذكير صباح الصيام تمامًا.
  const monday = new Date(2027, 2, 22, 12);
  // الأحد 13 شوال 1448: موسم + يوم أبيض (13) + تهيئة الإثنين.
  const sunday = new Date(2027, 2, 21, 12);

  it('22 مارس 2027 (الإثنين 14 شوال) يبقى فيه تذكير صباح الصيام', () => {
    const slots = fastingSlotsForDay(at(new Date(2027, 2, 22), 5));
    const morning = slots.find(slot => slot.candidate.targetId === 'season:monday');
    expect(morning).toBeDefined();
    expect(morning!.at).toEqual(at(new Date(2027, 2, 22), 6));

    const due = dueFastingNotifications(base(at(new Date(2027, 2, 22), 6, 1)));
    expect(due.map(item => item.candidate.targetId)).toContain('season:monday');
  });

  it('ولا يُحذف شيء مقابل ذلك: الموسم والأيام البيض باقية في القائمة', () => {
    const ids = detectSeasonalPrompts(monday).map(prompt => prompt.id);
    expect(ids).toContain('season:shawwal');
    expect(ids).toContain('season:white-days:10:14');
    expect(ids).toContain('season:monday');
  });

  it('21 مارس 2027 (الأحد 13 شوال) يبقى فيه تذكير التهيئة 18:00', () => {
    const ids = detectSeasonalPrompts(sunday).map(prompt => prompt.id);
    expect(ids).toContain('season:prep-monday');
    const slots = fastingSlotsForDay(at(new Date(2027, 2, 21), 12));
    const prep = slots.find(slot => slot.candidate.targetId === 'season:prep-monday');
    expect(prep).toBeDefined();
    expect(prep!.at).toEqual(at(new Date(2027, 2, 21), 18));
  });

  it('باقي الأيام تظل ببطاقتين كحد أقصى', () => {
    expect(detectSeasonalPrompts(new Date(2027, 2, 24, 12)).length).toBeLessThanOrEqual(2);
  });
});
