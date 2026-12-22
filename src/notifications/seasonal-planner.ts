/**
 * Pure planner for Sunnah Fasting & Islamic Religious Seasons notifications.
 *
 * Reuses `detectSeasonalPrompts` from `src/coach/motivator.ts` so all Fiqh
 * guardrails (prohibiting fasting alerts on 1 Shawwal Eid al-Fitr and 10–13
 * Dhul-Hijjah Eid al-Adha / Tashriq days), Umm al-Qura Hijri conversion, and
 * user-configurable moon-sighting offset (`hijriOffsetDays`) stay 100% unified
 * across both the Smart Coach and OS/Browser notifications.
 */

import {detectSeasonalPrompts, type SeasonalPrompt} from '../coach/motivator';
import {
  resolveCoachPreferences,
  resolveHijriOffset,
  type CoachSettings,
} from '../coach/types';
import {hijriParts} from '../hijri';
import {
  getSeasonalNotificationSettings,
  isQuietHoursActive,
  type NotificationPreference,
} from './types';
import type {NotificationLocale} from './prayer-copy';

export type SeasonalEvent = {
  /** Deterministic unique key: `season:YYYY-MM-DD:<promptId>` */
  key: string;
  promptId: string;
  date: string;
  at: Date;
  category: 'fasting' | 'season';
  title: string;
  body: string;
};

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseClock(hhmm: string, fallbackHour: number, fallbackMinute: number): [number, number] {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return [fallbackHour, fallbackMinute];
  return [Number(m[1]), Number(m[2])];
}

function isEveningPrepPrompt(prompt: SeasonalPrompt, hijriDay: number | null): boolean {
  if (prompt.id === 'season:prep-monday' || prompt.id === 'season:prep-thursday') return true;
  if (prompt.id.startsWith('season:white-days:') && hijriDay === 12) return true;
  if (prompt.id === 'season:ashura' && hijriDay === 8) return true;
  return false;
}

function shouldNotifyOnDay(prompt: SeasonalPrompt, hijriDay: number | null): boolean {
  // Sunday/Wednesday night-before prep already reminds for Mon/Thu fasting
  if (prompt.id === 'season:monday' || prompt.id === 'season:thursday') return false;
  if (hijriDay === null) return true;

  if (prompt.id.startsWith('season:ramadan:')) {
    // Calm milestones: 1, 10, 15 Ramadan + odd nights of the Last 10 Nights
    return (
      hijriDay === 1 ||
      hijriDay === 10 ||
      hijriDay === 15 ||
      hijriDay === 21 ||
      hijriDay === 23 ||
      hijriDay === 25 ||
      hijriDay === 27 ||
      hijriDay === 29
    );
  }
  if (prompt.id === 'season:shawwal') {
    // 2 Shawwal (never 1 Shawwal Eid!), plus gentle mid-month reminders
    return hijriDay === 2 || hijriDay === 9 || hijriDay === 16;
  }
  if (prompt.id.startsWith('season:dhulhijjah:')) {
    // Start of the blessed 10 days, mid-point, and Tarwiyah (day 8)
    return hijriDay === 1 || hijriDay === 5 || hijriDay === 8;
  }
  if (prompt.id === 'season:ashura') {
    // Day 8 evening prep + Day 9 (Tasu'a) & Day 10 (Ashura) mornings
    return hijriDay === 8 || hijriDay === 9 || hijriDay === 10;
  }
  if (prompt.id.startsWith('season:white-days:')) {
    // Day 12 evening prep + Day 13 morning start (never repeated on 14/15 mornings)
    return hijriDay === 12 || hijriDay === 13;
  }
  return true;
}

export function isSeasonalEventAllowed(
  event: SeasonalEvent,
  prefs: NotificationPreference,
  coachSettings?: CoachSettings,
  at = event.at,
): boolean {
  if (!prefs.global_enabled || prefs.dnd_enabled) return false;
  if (prefs.categories?.worship === false && prefs.categories?.reminder === false) return false;
  if (isQuietHoursActive(prefs, at)) return false;
  const seasonal = getSeasonalNotificationSettings(prefs);
  const coachPrefs = resolveCoachPreferences(coachSettings);
  if (event.category === 'fasting') {
    return seasonal.sunnah_fasting && coachPrefs.sunnahFasting;
  }
  return seasonal.major_seasons && coachPrefs.majorSeasons;
}

/**
 * Generates scheduled Sunnah fasting and Islamic season alert events over a
 * `days` window starting at `now` (inclusive of today).
 */
export function dailySeasonalEvents(
  prefs: NotificationPreference,
  coachSettings?: CoachSettings,
  now = new Date(),
  days = 1,
  locale: NotificationLocale = 'ar',
): SeasonalEvent[] {
  if (!prefs.global_enabled || prefs.dnd_enabled) return [];
  const seasonal = getSeasonalNotificationSettings(prefs);
  const coachPrefs = resolveCoachPreferences(coachSettings);
  const allowFasting = seasonal.sunnah_fasting && coachPrefs.sunnahFasting;
  const allowSeasons = seasonal.major_seasons && coachPrefs.majorSeasons;
  if (!allowFasting && !allowSeasons) return [];

  const hijriOffset = resolveHijriOffset(coachSettings);
  const [evHour, evMin] = parseClock(seasonal.evening_time, 20, 0);
  const [moHour, moMin] = parseClock(seasonal.morning_time, 8, 30);

  const out: SeasonalEvent[] = [];
  const seenKeys = new Set<string>();
  const span = Math.max(1, Math.min(60, Math.floor(days)));
  const isEn = locale === 'en';

  for (let offset = 0; offset < span; offset += 1) {
    const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
    const dKey = localDateKey(dayDate);
    const hijri = hijriParts(dayDate, hijriOffset);

    const prompts = detectSeasonalPrompts(dayDate, {
      hijriOffsetDays: hijriOffset,
      preferences: {
        sunnahFasting: allowFasting,
        majorSeasons: allowSeasons,
        worshipReminders: allowSeasons,
      },
    });

    for (const prompt of prompts) {
      if (!shouldNotifyOnDay(prompt, hijri?.day ?? null)) continue;
      const isEvening = isEveningPrepPrompt(prompt, hijri?.day ?? null);
      const key = `season:${dKey}:${prompt.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const at = new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        isEvening ? evHour : moHour,
        isEvening ? evMin : moMin,
        0,
        0,
      );
      const category: 'fasting' | 'season' =
        prompt.kind === 'sunnah_fasting' ? 'fasting' : 'season';
      const title = isEn ? prompt.titleEn : prompt.titleAr;
      const body = isEn ? prompt.subtitleEn : prompt.subtitleAr;

      const event: SeasonalEvent = {
        key,
        promptId: prompt.id,
        date: dKey,
        at,
        category,
        title,
        body,
      };
      if (!isSeasonalEventAllowed(event, prefs, coachSettings, at)) continue;
      out.push(event);
    }

    // Special night-before reminder for Day of Arafah on 8 Dhul-Hijjah evening
    if (allowSeasons && hijri?.month === 12 && hijri.day === 8) {
      const arafahPrepKey = `season:${dKey}:season:arafah-prep`;
      if (!seenKeys.has(arafahPrepKey)) {
        seenKeys.add(arafahPrepKey);
        const at = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), evHour, evMin, 0, 0);
        const arafahPrepEvent: SeasonalEvent = {
          key: arafahPrepKey,
          promptId: 'season:arafah-prep',
          date: dKey,
          at,
          category: 'season',
          title: isEn ? 'Tomorrow is the Day of Arafah' : 'غدًا يوم عرفة المبارك',
          body: isEn
            ? 'Set your intention tonight to fast the Day of Arafah (for non-pilgrims) and prepare for abundant Takbir and Dua.'
            : 'اعقد النية من الليلة لصيام يوم عرفة (لغير الحاج) وتهيّأ للسحور والإكثار من التكبير والدعاء.',
        };
        if (isSeasonalEventAllowed(arafahPrepEvent, prefs, coachSettings, at)) {
          out.push(arafahPrepEvent);
        }
      }
    }
  }

  out.sort((a, b) => a.at.getTime() - b.at.getTime());
  return out;
}
