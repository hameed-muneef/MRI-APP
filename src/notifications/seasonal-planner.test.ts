import {describe, expect, it} from 'vitest';
import {hijriParts} from '../hijri';
import {pickDueItems} from './engine';
import {buildNativeSeasonalPayloads} from './native-prayer-scheduler';
import {dailySeasonalEvents} from './seasonal-planner';
import {DEFAULT_NOTIFICATION_PREFERENCE, type NotificationPreference} from './types';

function makePrefs(patch: Partial<NotificationPreference> = {}): NotificationPreference {
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCE,
    ...patch,
    reminder_settings: {
      ...DEFAULT_NOTIFICATION_PREFERENCE.reminder_settings,
      ...(patch.reminder_settings ?? {}),
    },
    quiet_hours: {
      ...DEFAULT_NOTIFICATION_PREFERENCE.quiet_hours,
      ...(patch.quiet_hours ?? {}),
    },
  };
}

/** Finds a Gregorian date in 2026–2027 matching a specific Hijri (month, day). */
function findHijriDate(targetMonth: number, targetDay: number, year = 2026): Date {
  const start = new Date(year, 0, 1, 12, 0, 0, 0);
  for (let i = 0; i < 400; i += 1) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0, 0);
    const h = hijriParts(d, 0);
    if (h && h.month === targetMonth && h.day === targetDay) return d;
  }
  throw new Error(`Could not find Hijri ${targetMonth}/${targetDay} in ${year}`);
}

describe('seasonal-planner (Sunnah Fasting & Islamic Seasons Notifications)', () => {
  it('schedules Sunday/Wednesday evening prep for Mon/Thu Sunnah fasting and Friday morning Sunnahs', () => {
    const base = findHijriDate(2, 1, 2026);
    const events = dailySeasonalEvents(makePrefs(), undefined, base, 14, 'ar');

    const monThu = events.filter(
      e => e.promptId === 'season:prep-monday' || e.promptId === 'season:prep-thursday',
    );
    expect(monThu.length).toBeGreaterThanOrEqual(2);
    for (const ev of monThu) {
      expect([0, 3]).toContain(ev.at.getDay()); // Sunday (0) or Wednesday (3)
      expect(ev.at.getHours()).toBe(20);
      expect(ev.at.getMinutes()).toBe(0);
    }

    const fridays = events.filter(e => e.promptId === 'season:friday');
    expect(fridays.length).toBeGreaterThanOrEqual(1);
    for (const ev of fridays) {
      expect(ev.at.getDay()).toBe(5); // Friday
      expect(ev.at.getHours()).toBe(8);
      expect(ev.at.getMinutes()).toBe(30);
    }
  });

  it('schedules White Days night-before prep (12th evening) and start morning (13th), outside Dhul-Hijjah', () => {
    const twelfthSafar = findHijriDate(2, 12, 2026);
    const events = dailySeasonalEvents(makePrefs(), undefined, twelfthSafar, 4, 'ar');

    expect(events.some(e => e.promptId === 'season:white-days:2:12' && e.at.getHours() === 20)).toBe(true);
    expect(events.some(e => e.promptId === 'season:white-days:2:13' && e.at.getHours() === 8)).toBe(true);
    // Not repeated on 14th & 15th mornings
    expect(events.some(e => e.promptId === 'season:white-days:2:14')).toBe(false);
    expect(events.some(e => e.promptId === 'season:white-days:2:15')).toBe(false);
  });

  it('schedules major Islamic seasons: Ramadan, Last 10 Nights, Six of Shawwal, Dhul-Hijjah, Arafah, and Ashura', () => {
    const ramadan1 = findHijriDate(9, 1, 2026);
    const ramadanEvents = dailySeasonalEvents(makePrefs(), undefined, ramadan1, 29, 'ar');
    expect(ramadanEvents.some(e => e.promptId === 'season:ramadan:1')).toBe(true);
    expect(ramadanEvents.some(e => e.promptId === 'season:ramadan:27')).toBe(true);

    const dhulHijjah1 = findHijriDate(12, 1, 2026);
    const dhEvents = dailySeasonalEvents(makePrefs(), undefined, dhulHijjah1, 10, 'ar');
    expect(dhEvents.some(e => e.promptId === 'season:dhulhijjah:1')).toBe(true);
    expect(dhEvents.some(e => e.promptId === 'season:arafah-prep' && e.at.getHours() === 20)).toBe(true);
    expect(dhEvents.some(e => e.promptId === 'season:arafah' && e.at.getHours() === 8)).toBe(true);

    const muharram8 = findHijriDate(1, 8, 2026);
    const ashuraEvents = dailySeasonalEvents(makePrefs(), undefined, muharram8, 3, 'ar');
    expect(ashuraEvents.some(e => e.promptId === 'season:ashura' && e.at.getHours() === 20)).toBe(true);
    expect(ashuraEvents.some(e => e.promptId === 'season:ashura' && e.at.getHours() === 8)).toBe(true);

    const shawwal1 = findHijriDate(10, 1, 2026);
    const shawwalEvents = dailySeasonalEvents(makePrefs(), undefined, shawwal1, 10, 'ar');
    expect(shawwalEvents.some(e => e.promptId === 'season:shawwal')).toBe(true);
  });

  it('STRICT FIQH GUARDRAIL: never schedules fasting alerts on Eid al-Fitr (1 Shawwal) or Eid al-Adha & Tashriq (10–13 Dhul-Hijjah)', () => {
    const eidFitr = findHijriDate(10, 1, 2026);
    const eidFitrEvents = dailySeasonalEvents(makePrefs(), undefined, eidFitr, 1, 'ar');
    expect(eidFitrEvents.filter(e => e.category === 'fasting' || e.promptId === 'season:shawwal')).toEqual([]);

    const eidAdha = findHijriDate(12, 10, 2026);
    const tashriqEvents = dailySeasonalEvents(makePrefs(), undefined, eidAdha, 4, 'ar');
    // Days 10, 11, 12, 13 Dhul-Hijjah: zero White Days fasting alerts for prohibited days
    expect(tashriqEvents.some(e => e.promptId.startsWith('season:white-days:'))).toBe(false);
  });

  it('respects global_enabled, DND, quiet hours, and individual toggles (sunnah_fasting / major_seasons)', () => {
    const base = findHijriDate(2, 1, 2026);

    expect(dailySeasonalEvents(makePrefs({global_enabled: false}), undefined, base, 14, 'ar')).toEqual([]);
    expect(dailySeasonalEvents(makePrefs({dnd_enabled: true}), undefined, base, 14, 'ar')).toEqual([]);

    const onlySeasons = dailySeasonalEvents(
      makePrefs({
        reminder_settings: {
          ...DEFAULT_NOTIFICATION_PREFERENCE.reminder_settings,
          seasonal_notifications: {sunnah_fasting: false, major_seasons: true, evening_time: '20:00', morning_time: '08:30'},
        },
      }),
      undefined,
      base,
      14,
      'ar',
    );
    expect(onlySeasons.every(e => e.category === 'season')).toBe(true);
    expect(onlySeasons.some(e => e.promptId === 'season:friday')).toBe(true);

    const onlyFasting = dailySeasonalEvents(
      makePrefs({
        reminder_settings: {
          ...DEFAULT_NOTIFICATION_PREFERENCE.reminder_settings,
          seasonal_notifications: {sunnah_fasting: true, major_seasons: false, evening_time: '20:00', morning_time: '08:30'},
        },
      }),
      undefined,
      base,
      14,
      'ar',
    );
    expect(onlyFasting.every(e => e.category === 'fasting')).toBe(true);
    expect(onlyFasting.length).toBeGreaterThan(0);

    // Quiet hours covering 19:00–22:00 suppresses 20:00 evening fasting prep
    const quietEvening = dailySeasonalEvents(
      makePrefs({quiet_hours: {enabled: true, start: '19:00', end: '22:00'}}),
      undefined,
      base,
      14,
      'ar',
    );
    expect(quietEvening.every(e => e.at.getHours() !== 20)).toBe(true);
  });

  it('delivers seasonal alerts via pickDueItems (deduplicated) and builds Android native payloads', () => {
    const arafahDay = findHijriDate(12, 9, 2026);
    const morningDue = new Date(arafahDay.getFullYear(), arafahDay.getMonth(), arafahDay.getDate(), 8, 35, 0, 0);
    const prefs = makePrefs();

    const due = pickDueItems([], null, prefs, new Set(), morningDue, [], undefined, {locale: 'ar'});
    expect(due.some(d => d.kind === 'seasonal' && d.event.promptId === 'season:arafah')).toBe(true);

    const fired = new Set(due.map(d => `${d.key}:done`));
    expect(pickDueItems([], null, prefs, fired, morningDue, [], undefined, {locale: 'ar'})).toEqual([]);

    // Native Android payloads for the next 14 days
    const arafahStart = new Date(arafahDay.getFullYear(), arafahDay.getMonth(), arafahDay.getDate() - 2, 7, 0, 0, 0);
    const nativePayloads = buildNativeSeasonalPayloads(prefs, undefined, arafahStart, undefined, true, 'ar', 14);
    expect(nativePayloads.length).toBeGreaterThan(0);
    expect(nativePayloads.some(p => p.extra?.rabbaniKind === 'seasonal' && p.extra?.seasonId === 'season:arafah')).toBe(true);
    expect(nativePayloads.every(p => p.schedule.at.getTime() > arafahStart.getTime())).toBe(true);
  });
});
