import {clampHijriOffset, type HijriOffsetDays} from '../hijri';

export type CoachMode = 'inherit' | 'on' | 'off';

export type SeasonalResponseStatus = 'planned' | 'done' | 'not_applicable';

export type CoachPreferences = {
  /** Remind when today has no planned tasks or schedule yet. Default: true. */
  morningPlanning?: boolean;
  /** Remind for evening Muhasabah, streak protection, and tomorrow's 1-minute prep. Default: true. */
  eveningClosure?: boolean;
  /** Detect chronically overdue tasks and neglected goals. Default: true. */
  taskReminders?: boolean;
  /** Detect Quran/Wird lag and peak worship slots. Default: true. */
  worshipReminders?: boolean;
  /** Show recurring Sunnah fasting opportunities (Mon/Thu, White Days). Default: true. */
  sunnahFasting?: boolean;
  /** Show major annual Islamic worship seasons (Ramadan, Dhul-Hijjah, Arafah, Ashura, Shawwal, Friday). Default: true. */
  majorSeasons?: boolean;
  /** Show daily classical wisdom quotes inside the Smart Coach. Default: true. */
  dailyWisdom?: boolean;
  /** Show a calm Daily Wisdom popup whenever the user opens the app. Default: true. */
  wisdomPopupOnLaunch?: boolean;
  /** Auto-close duration (seconds) for the opening Daily Wisdom popup. Default: 60 (1 minute). */
  wisdomPopupDurationSec?: number;
  /** Push notification for daily wisdom. Strictly OFF by default to stay non-intrusive. */
  wisdomPushEnabled?: boolean;
  /** Suppress Smart Coach notifications during quiet hours. Default: true. */
  quietHoursEnabled?: boolean;
  /** Quiet hours start in 24h HH:MM format. Default: '22:00'. */
  quietStart?: string;
  /** Quiet hours end in 24h HH:MM format. Default: '06:00'. */
  quietEnd?: string;
  /** Maximum proactive Smart Coach notifications per day (0 = in-app only). Default: 2. */
  maxDailyNotifications?: number;
};

export const DEFAULT_COACH_PREFERENCES: Required<CoachPreferences> = {
  morningPlanning: true,
  eveningClosure: true,
  taskReminders: true,
  worshipReminders: true,
  sunnahFasting: true,
  majorSeasons: true,
  dailyWisdom: true,
  wisdomPopupOnLaunch: true,
  wisdomPopupDurationSec: 60,
  wisdomPushEnabled: false,
  quietHoursEnabled: true,
  quietStart: '22:00',
  quietEnd: '06:00',
  maxDailyNotifications: 2,
};

export type CoachRecoveryState = {
  startedAt: string;
  dismissedUntil?: string;
  completed?: boolean;
};

export type CoachSettings = {
  globalEnabled: boolean;
  enabledAt?: string;
  recovery?: CoachRecoveryState;
  dismissedWeekly?: string[];
  preferredCapacity?: number;
  /** Explicit master switch for in-screen suggestions. true = the user turned suggestions off. Unset = follow the legacy rule. */
  suggestionsMuted?: boolean;
  /** User-configurable Hijri moon-sighting day adjustment (-2..+2). Default: 0. */
  hijriOffsetDays?: number;
  /** Fine-grained Smart Coach category & quiet-hours preferences. */
  preferences?: CoachPreferences;
  /** Map of suggestionId -> YYYY-MM-DD (or ISO timestamp) when dismissed (24h/same-day cooldown). */
  dismissedSuggestions?: Record<string, string>;
  /** Map of suggestionId -> YYYY-MM-DD (or ISO timestamp) until which the suggestion is deferred. */
  deferredSuggestions?: Record<string, string>;
  /** Map of `${seasonPromptId}:${dateKey}` -> user status ('planned' | 'done' | 'not_applicable'). */
  seasonalResponses?: Record<string, SeasonalResponseStatus>;
  /** Recently displayed wisdom entry IDs (newest last, capped at 250) to avoid repeats across launches. */
  wisdomHistory?: string[];
  /** Saved favorite wisdom entry IDs. */
  favoriteWisdomIds?: string[];
};

const CLOCK_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function resolveCoachPreferences(settings?: CoachSettings): Required<CoachPreferences> {
  const raw = settings?.preferences;
  const maxDaily = typeof raw?.maxDailyNotifications === 'number' && Number.isFinite(raw.maxDailyNotifications)
    ? Math.max(0, Math.min(6, Math.round(raw.maxDailyNotifications)))
    : DEFAULT_COACH_PREFERENCES.maxDailyNotifications;
  const popupDuration =
    typeof raw?.wisdomPopupDurationSec === 'number' && Number.isFinite(raw.wisdomPopupDurationSec)
      ? Math.max(15, Math.min(180, Math.round(raw.wisdomPopupDurationSec)))
      : DEFAULT_COACH_PREFERENCES.wisdomPopupDurationSec;
  return {
    morningPlanning: raw?.morningPlanning ?? DEFAULT_COACH_PREFERENCES.morningPlanning,
    eveningClosure: raw?.eveningClosure ?? DEFAULT_COACH_PREFERENCES.eveningClosure,
    taskReminders: raw?.taskReminders ?? DEFAULT_COACH_PREFERENCES.taskReminders,
    worshipReminders: raw?.worshipReminders ?? DEFAULT_COACH_PREFERENCES.worshipReminders,
    sunnahFasting: raw?.sunnahFasting ?? DEFAULT_COACH_PREFERENCES.sunnahFasting,
    majorSeasons: raw?.majorSeasons ?? DEFAULT_COACH_PREFERENCES.majorSeasons,
    dailyWisdom: raw?.dailyWisdom ?? DEFAULT_COACH_PREFERENCES.dailyWisdom,
    wisdomPopupOnLaunch: raw?.wisdomPopupOnLaunch ?? DEFAULT_COACH_PREFERENCES.wisdomPopupOnLaunch,
    wisdomPopupDurationSec: popupDuration,
    wisdomPushEnabled: raw?.wisdomPushEnabled ?? DEFAULT_COACH_PREFERENCES.wisdomPushEnabled,
    quietHoursEnabled: raw?.quietHoursEnabled ?? DEFAULT_COACH_PREFERENCES.quietHoursEnabled,
    quietStart: raw?.quietStart && CLOCK_RE.test(raw.quietStart) ? raw.quietStart : DEFAULT_COACH_PREFERENCES.quietStart,
    quietEnd: raw?.quietEnd && CLOCK_RE.test(raw.quietEnd) ? raw.quietEnd : DEFAULT_COACH_PREFERENCES.quietEnd,
    maxDailyNotifications: maxDaily,
  };
}

export function resolveHijriOffset(settings?: CoachSettings): HijriOffsetDays {
  return clampHijriOffset(settings?.hijriOffsetDays);
}

function baseSettings(settings?: CoachSettings): CoachSettings {
  return settings ? {...settings} : {globalEnabled: true};
}

function pruneRecord<T>(map: Record<string, T>, maxEntries = 60): Record<string, T> {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) return map;
  return Object.fromEntries(entries.slice(entries.length - maxEntries));
}

export function updateCoachPreferences(
  settings: CoachSettings | undefined,
  patch: Partial<CoachPreferences>,
): CoachSettings {
  const base = baseSettings(settings);
  return {
    ...base,
    preferences: {
      ...(base.preferences ?? {}),
      ...patch,
    },
  };
}

export function setHijriOffset(settings: CoachSettings | undefined, offset: number): CoachSettings {
  const base = baseSettings(settings);
  return {
    ...base,
    hijriOffsetDays: clampHijriOffset(offset),
  };
}

/**
 * Check whether a suggestion is currently suppressed due to dismissal (same day or <24h)
 * or explicit deferral (until a future date or timestamp).
 */
export function isSuggestionSuppressed(
  suggestionId: string,
  settings: CoachSettings | undefined,
  todayKey: string,
  now?: Date,
): boolean {
  if (!settings) return false;

  const dismissedAt = settings.dismissedSuggestions?.[suggestionId];
  if (dismissedAt) {
    if (dismissedAt.length === 10) {
      if (dismissedAt >= todayKey) return true;
    } else if (now) {
      const ts = Date.parse(dismissedAt);
      if (Number.isFinite(ts) && now.getTime() - ts < 24 * 60 * 60 * 1000) return true;
    } else if (dismissedAt.slice(0, 10) >= todayKey) {
      return true;
    }
  }

  const deferredUntil = settings.deferredSuggestions?.[suggestionId];
  if (deferredUntil) {
    if (deferredUntil.length === 10) {
      if (deferredUntil > todayKey) return true;
    } else if (now) {
      const ts = Date.parse(deferredUntil);
      if (Number.isFinite(ts) && now.getTime() < ts) return true;
    } else if (deferredUntil.slice(0, 10) > todayKey) {
      return true;
    }
  }

  return false;
}

export function dismissCoachSuggestion(
  settings: CoachSettings | undefined,
  suggestionId: string,
  dismissedAtKeyOrIso: string,
): CoachSettings {
  const base = baseSettings(settings);
  const next = pruneRecord({
    ...(base.dismissedSuggestions ?? {}),
    [suggestionId]: dismissedAtKeyOrIso,
  });
  return {...base, dismissedSuggestions: next};
}

export function deferCoachSuggestion(
  settings: CoachSettings | undefined,
  suggestionId: string,
  untilKeyOrIso: string,
): CoachSettings {
  const base = baseSettings(settings);
  const next = pruneRecord({
    ...(base.deferredSuggestions ?? {}),
    [suggestionId]: untilKeyOrIso,
  });
  return {...base, deferredSuggestions: next};
}

export function getSeasonalResponse(
  settings: CoachSettings | undefined,
  seasonKey: string,
): SeasonalResponseStatus | undefined {
  return settings?.seasonalResponses?.[seasonKey];
}

export function setSeasonalResponse(
  settings: CoachSettings | undefined,
  seasonKey: string,
  status: SeasonalResponseStatus,
): CoachSettings {
  const base = baseSettings(settings);
  const next = pruneRecord({
    ...(base.seasonalResponses ?? {}),
    [seasonKey]: status,
  });
  return {...base, seasonalResponses: next};
}

export function toggleFavoriteWisdom(
  settings: CoachSettings | undefined,
  wisdomId: string,
): CoachSettings {
  const base = baseSettings(settings);
  const existing = base.favoriteWisdomIds ?? [];
  const next = existing.includes(wisdomId)
    ? existing.filter((id) => id !== wisdomId)
    : [...existing, wisdomId];
  return {...base, favoriteWisdomIds: next};
}

export function recordWisdomHistory(
  settings: CoachSettings | undefined,
  wisdomId: string,
  maxItems = 250,
): CoachSettings {
  const base = baseSettings(settings);
  const existing = base.wisdomHistory ?? [];
  if (existing[existing.length - 1] === wisdomId) return base;
  const filtered = existing.filter((id) => id !== wisdomId);
  const next = [...filtered, wisdomId].slice(-maxItems);
  return {...base, wisdomHistory: next};
}

/**
 * Master switch for suggestions shown inside the normal screens.
 * - Explicit choice (suggestionsMuted set) always wins.
 * - Legacy opt-out: a user who touched the old activation switch (enabledAt set) and left it off stays off.
 * - Legacy opt-in: globalEnabled true stays on.
 * - Never touched (no settings, or no enabledAt): on by default.
 */
export function suggestionsEnabled(settings?: CoachSettings): boolean {
  if (!settings) return true;
  if (settings.suggestionsMuted !== undefined) return !settings.suggestionsMuted;
  if (settings.globalEnabled) return true;
  return !settings.enabledAt;
}

/**
 * Default-on migration. Settings that were never touched (no enabledAt, no explicit choice)
 * become "on" from today, so existing logic that reads globalEnabled/enabledAt keeps working.
 * Explicit opt-outs (enabledAt set, or suggestionsMuted set) are never changed.
 * Returns the same object when nothing changes.
 */
export function migrateSuggestionsDefault(settings: CoachSettings | undefined, todayKey: string): CoachSettings | undefined {
  if (settings && (settings.enabledAt || settings.suggestionsMuted !== undefined)) return settings;
  return {...(settings ?? {}), globalEnabled: true, enabledAt: todayKey, suggestionsMuted: false};
}

/** The one master switch. Keeps globalEnabled in step so older code paths agree. Never touches goals, targets or schedules. */
export function setSuggestionsEnabled(settings: CoachSettings | undefined, on: boolean, todayKey: string): CoachSettings {
  return {...(settings ?? {globalEnabled: on}), globalEnabled: on, enabledAt: settings?.enabledAt ?? todayKey, suggestionsMuted: !on};
}

export function resolveCoachFlag(
  itemCoach: {enabled?: boolean; mode?: CoachMode} | undefined,
  settings?: CoachSettings,
): boolean {
  if (!itemCoach) return Boolean(settings?.globalEnabled);
  if (itemCoach.mode === 'off') return false;
  if (itemCoach.mode === 'on') return true;
  if (itemCoach.mode === 'inherit') return Boolean(settings?.globalEnabled);
  return Boolean(itemCoach.enabled);
}

