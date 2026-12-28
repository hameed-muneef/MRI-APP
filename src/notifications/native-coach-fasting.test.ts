import { describe, it, expect } from 'vitest';
import {
  buildNativeCoachFastingPayloads,
  COACH_FASTING_HORIZON_DAYS,
  GENERAL_CHANNEL_ID,
} from './native-prayer-scheduler';
import { fastingSlotsForDay } from '../coach/fasting-notify';
import { DEFAULT_NOTIFICATION_PREFERENCE, type NotificationPreference } from './types';
import type { CoachSettings } from '../coach/types';

const prefs = (over: Partial<NotificationPreference> = {}): NotificationPreference => ({
  ...structuredClone(DEFAULT_NOTIFICATION_PREFERENCE),
  ...over,
});

/** لحظة محلية في يوم محدد. */
const at = (y: number, m: number, d: number, hour: number, minute = 0): Date =>
  new Date(y, m - 1, d, hour, minute, 0, 0);

const ymd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * ما يجب أن يبنيه الباني: نفس مصدر الحقيقة (fastingSlotsForDay) يومًا بيوم على نافذة
 * الأفق، بلا ماضٍ وبلا مكرر.
 */
function expectedSlots(now: Date, days: number, coachSettings?: CoachSettings) {
  const out: Array<{ id: number; at: number; targetId: string; dateKey: string }> = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
    for (const slot of fastingSlotsForDay(day, coachSettings)) {
      if (slot.candidate.alreadyCompleted) continue;
      if (slot.at.getTime() <= now.getTime() + 1000) continue;
      out.push({
        id: 0,
        at: slot.at.getTime(),
        targetId: slot.candidate.targetId,
        dateKey: slot.candidate.dateKey,
      });
    }
  }
  return out;
}

describe('buildNativeCoachFastingPayloads — تذكيرات صيام المدرّب أصلًا على الهاتف', () => {
  it('يؤجل تذكير الصيام داخل ساعات سكوت المدرّب بدل حذفه', () => {
    const settings: CoachSettings = {
      globalEnabled: true,
      preferences: {quietHoursEnabled: true, quietStart: '17:00', quietEnd: '19:00'},
    };
    const start = at(2027, 3, 22, 5, 0);
    let targetId: string | null = null;
    for (let i = 0; i < 14 && !targetId; i += 1) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0, 0);
      const slot = fastingSlotsForDay(day, settings).find(s => s.candidate.targetId.startsWith('season:prep-'));
      if (slot) targetId = slot.candidate.targetId;
    }
    expect(targetId).not.toBeNull();

    const payloads = buildNativeCoachFastingPayloads({prefs: prefs(), now: start, coachSettings: settings});
    const deferred = payloads.find(p => (p.extra as {coachTargetId?: string}).coachTargetId === targetId);
    expect(deferred).toBeDefined();
    // سكوت المدرّب 17:00–19:00: الموعد 18:00 يصبح 19:00، ولا يُحذف.
    expect(deferred!.schedule.at.getHours()).toBe(19);
    expect(deferred!.schedule.at.getMinutes()).toBe(0);
  });

  const monday = at(2027, 3, 22, 5, 0); // الإثنين 14 شوال 1448

  it('يغطي نافذة 14 يومًا بمواعيد fastingSlotsForDay نفسها، ولا شيء في الماضي', () => {
    const payloads = buildNativeCoachFastingPayloads({ prefs: prefs(), now: monday });
    const expected = expectedSlots(monday, COACH_FASTING_HORIZON_DAYS);
    const horizonEnd = monday.getTime() + COACH_FASTING_HORIZON_DAYS * 24 * 60 * 60 * 1000;

    expect(payloads.length).toBe(expected.length);
    expect(payloads.map((p) => `${ymd(p.schedule.at)}|${p.extra?.coachTargetId}|${p.schedule.at.getTime()}`))
      .toEqual(expected.map((e) => `${e.dateKey}|${e.targetId}|${e.at}`));
    for (const p of payloads) {
      expect(p.schedule.at.getTime()).toBeGreaterThan(monday.getTime());
      expect(p.schedule.at.getTime()).toBeLessThan(horizonEnd);
    }
    // 22 مارس 2027 نفسه: صباح الصيام 06:00 موجود (البتر كان يُسقطه)
    const today = payloads.filter((p) => ymd(p.schedule.at) === '2027-03-22');
    expect(today.map((p) => p.extra?.coachTargetId)).toContain('season:monday');
    expect(today[0].schedule.at).toEqual(at(2027, 3, 22, 6));
  });

  it('المعرّفات ثابتة بين إعادات البناء، وفريدة داخل الدفعة', () => {
    const early = buildNativeCoachFastingPayloads({ prefs: prefs(), now: at(2027, 3, 22, 5, 0) });
    const later = buildNativeCoachFastingPayloads({ prefs: prefs(), now: at(2027, 3, 22, 9, 0) });
    const laterIds = new Map(later.map((p) => [`${p.extra?.coachKey}`, p.id]));
    for (const payload of early) {
      const id = laterIds.get(`${payload.extra?.coachKey}`);
      if (id !== undefined) expect(payload.id).toBe(id);
    }
    const ids = early.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    // ولا تصادم مع معرّفات الصلوات/التذكيرات في نفس التطبيق
    expect(ids.every((id) => Number.isInteger(id) && id > 0 && id <= 2147483646)).toBe(true);
  });

  it('كل حمولة على القناة العامة، allowWhileIdle، وبعلامة مدرّب/صيام', () => {
    const payloads = buildNativeCoachFastingPayloads({ prefs: prefs(), now: monday });
    expect(payloads.length).toBeGreaterThan(0);
    for (const p of payloads) {
      expect(p.channelId).toBe(GENERAL_CHANNEL_ID);
      expect(p.schedule.allowWhileIdle).toBe(true);
      expect(p.isExactNotification).toBe(true);
      expect(p.extra?.rabbaniKind).toBe('coach');
      expect(p.extra?.coachCategory).toBe('sunnah_fasting');
      expect(p.extra?.link).toBe('coach');
      expect(typeof p.extra?.coachKey).toBe('string');
      expect(String(p.extra?.coachKey)).toMatch(/^coach:sunnah_fasting:\d{4}-\d{2}-\d{2}:season:/);
      expect(p.title.length).toBeGreaterThan(0);
    }
  });

  it('لا يعيد جدولة موعد مرّ اليوم، ويُبقي بقية النافذة', () => {
    const afterMorning = at(2027, 3, 22, 7, 0);
    const payloads = buildNativeCoachFastingPayloads({ prefs: prefs(), now: afterMorning });
    expect(payloads.every((p) => p.schedule.at.getTime() > afterMorning.getTime())).toBe(true);
    expect(payloads.some((p) => ymd(p.schedule.at) === '2027-03-22')).toBe(false);
    const thursday = payloads.find((p) => ymd(p.schedule.at) === '2027-03-25');
    expect(thursday?.extra?.coachTargetId).toBe('season:thursday');
    expect(thursday?.schedule.at).toEqual(at(2027, 3, 25, 6));
  });

  it('يحترم مفاتيح الإيقاف: الإشعارات العامة، عدم الإزعاج، المدرّب، وتفضيل صيام السنة', () => {
    expect(buildNativeCoachFastingPayloads({ prefs: prefs({ global_enabled: false }), now: monday })).toHaveLength(0);
    expect(buildNativeCoachFastingPayloads({ prefs: prefs({ dnd_enabled: true }), now: monday })).toHaveLength(0);
    expect(buildNativeCoachFastingPayloads({ prefs: prefs(), coachSettings: { globalEnabled: false, suggestionsMuted: true }, now: monday })).toHaveLength(0);
    expect(
      buildNativeCoachFastingPayloads({
        prefs: prefs(),
        coachSettings: { globalEnabled: true, preferences: { sunnahFasting: false } },
        now: monday,
      }),
    ).toHaveLength(0);
  });

  it('يُبقي 06:00 صباحًا كما هو ولا يغيّره (نهاية ساعات سكوت المدرّب)', () => {
    const payloads = buildNativeCoachFastingPayloads({ prefs: prefs(), now: monday });
    const morning = payloads.filter((p) => p.extra?.coachTargetId === 'season:monday' || p.extra?.coachTargetId === 'season:thursday');
    expect(morning.length).toBeGreaterThan(0);
    for (const p of morning) expect(p.schedule.at.getHours()).toBe(6);
    const prep = payloads.filter((p) => String(p.extra?.coachTargetId).startsWith('season:prep-'));
    for (const p of prep) expect(p.schedule.at.getHours()).toBe(18);
  });
});
