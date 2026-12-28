// Centralized Non-Intrusive Smart Coach Notification Policy
// Pure, deterministic, offline decision engine.
// Enforces:
//  1. Global & Coach master switches + OS/browser notification permission
//  2. Quiet hours (supporting overnight windows like 22:00 -> 06:00) & DND
//  3. Per-category user preferences (morning, evening, tasks, worship, Sunnah fasting, major seasons)
//  4. Daily Wisdom push is OFF by default (in-app only unless explicitly opted in)
//  5. Never notifies if the underlying activity is already completed
//  6. 24h cooldown / dismissal & deferral suppression
//  7. Strict daily notification budget (default: max 2 per day)
//  8. Idempotent scheduling keys to prevent duplicates across restarts

import type { SmartMotivationSnapshot } from './motivator';
import {
  isSuggestionSuppressed,
  resolveCoachPreferences,
  suggestionsEnabled,
  type CoachSettings,
} from './types';

export type CoachNotificationCategory =
  | 'morning_planning'
  | 'evening_closure'
  | 'task_overdue'
  | 'worship'
  | 'sunnah_fasting'
  | 'major_season'
  | 'daily_wisdom';

export interface CoachNotificationCandidate {
  id: string;
  category: CoachNotificationCategory;
  dateKey: string;
  targetId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  priority: number;
  alreadyCompleted?: boolean;
  suggestionId?: string;
}

export interface QuietHoursWindow {
  enabled: boolean;
  start: string; // HH:MM
  end: string;   // HH:MM
}

export interface CoachNotificationPolicyContext {
  now: Date;
  coachSettings?: CoachSettings;
  globalNotificationsEnabled?: boolean;
  dndEnabled?: boolean;
  systemPermissionGranted?: boolean;
  externalQuietHours?: QuietHoursWindow;
  /**
   * The caller already moved this candidate past quiet hours (it is being deferred, not dropped).
   * Then the quiet checks below must not block it a second time.
   */
  quietHoursDeferred?: boolean;
  sentTodayCount?: number;
  sentKeysToday?: ReadonlySet<string> | readonly string[];
}

export type CoachNotificationBlockReason =
  | 'allowed'
  | 'coach_disabled'
  | 'global_disabled'
  | 'permission_denied'
  | 'dnd_active'
  | 'quiet_hours'
  | 'category_disabled'
  | 'wisdom_push_disabled'
  | 'already_completed'
  | 'suppressed_cooldown'
  | 'daily_budget_reached'
  | 'duplicate_idempotency_key';

export interface CoachNotificationDecision {
  allowed: boolean;
  reason: CoachNotificationBlockReason;
  idempotencyKey: string;
}

export function buildCoachIdempotencyKey(
  category: CoachNotificationCategory,
  dateKey: string,
  targetId: string,
): string {
  return `coach:${category}:${dateKey}:${targetId}`;
}

function parseClockMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Determine whether `now` falls inside a quiet-hours interval.
 * Correctly handles overnight ranges (e.g. 22:00 -> 06:00) and same-day ranges (e.g. 13:00 -> 15:00).
 */
export function isWithinQuietHours(now: Date, startHHMM: string, endHHMM: string): boolean {
  const start = parseClockMinutes(startHHMM);
  const end = parseClockMinutes(endHHMM);
  if (start === null || end === null || start === end) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight wrap (e.g., 22:00 to 06:00)
  return current >= start || current < end;
}

function hasKey(collection: ReadonlySet<string> | readonly string[] | undefined, key: string): boolean {
  if (!collection) return false;
  if (Array.isArray(collection)) return collection.includes(key);
  return (collection as ReadonlySet<string>).has(key);
}

/** Evaluate whether a single Smart Coach notification candidate is allowed to be delivered right now. */
export function evaluateCoachNotification(
  candidate: CoachNotificationCandidate,
  ctx: CoachNotificationPolicyContext,
): CoachNotificationDecision {
  const idempotencyKey = buildCoachIdempotencyKey(candidate.category, candidate.dateKey, candidate.targetId);

  if (!suggestionsEnabled(ctx.coachSettings)) {
    return { allowed: false, reason: 'coach_disabled', idempotencyKey };
  }
  if (ctx.globalNotificationsEnabled === false) {
    return { allowed: false, reason: 'global_disabled', idempotencyKey };
  }
  if (ctx.systemPermissionGranted === false) {
    return { allowed: false, reason: 'permission_denied', idempotencyKey };
  }
  if (ctx.dndEnabled) {
    return { allowed: false, reason: 'dnd_active', idempotencyKey };
  }

  const prefs = resolveCoachPreferences(ctx.coachSettings);

  // Check both coach quiet hours and app-wide notification quiet hours
  if (!ctx.quietHoursDeferred) {
    if (prefs.quietHoursEnabled && isWithinQuietHours(ctx.now, prefs.quietStart, prefs.quietEnd)) {
      return { allowed: false, reason: 'quiet_hours', idempotencyKey };
    }
    if (
      ctx.externalQuietHours?.enabled &&
      isWithinQuietHours(ctx.now, ctx.externalQuietHours.start, ctx.externalQuietHours.end)
    ) {
      return { allowed: false, reason: 'quiet_hours', idempotencyKey };
    }
  }

  // Daily wisdom push is strictly opt-in (never sent by default)
  if (candidate.category === 'daily_wisdom' && !prefs.wisdomPushEnabled) {
    return { allowed: false, reason: 'wisdom_push_disabled', idempotencyKey };
  }

  // Per-category gating
  const categoryAllowed =
    candidate.category === 'morning_planning'
      ? prefs.morningPlanning
      : candidate.category === 'evening_closure'
        ? prefs.eveningClosure
        : candidate.category === 'task_overdue'
          ? prefs.taskReminders
          : candidate.category === 'worship'
            ? prefs.worshipReminders
            : candidate.category === 'sunnah_fasting'
              ? prefs.sunnahFasting
              : candidate.category === 'major_season'
                ? prefs.majorSeasons
                : prefs.dailyWisdom && prefs.wisdomPushEnabled;

  if (!categoryAllowed) {
    return { allowed: false, reason: 'category_disabled', idempotencyKey };
  }

  if (candidate.alreadyCompleted) {
    return { allowed: false, reason: 'already_completed', idempotencyKey };
  }

  const suggestionKey = candidate.suggestionId ?? candidate.id;
  if (isSuggestionSuppressed(suggestionKey, ctx.coachSettings, candidate.dateKey, ctx.now)) {
    return { allowed: false, reason: 'suppressed_cooldown', idempotencyKey };
  }

  if (hasKey(ctx.sentKeysToday, idempotencyKey)) {
    return { allowed: false, reason: 'duplicate_idempotency_key', idempotencyKey };
  }

  const sentCount = ctx.sentTodayCount ?? 0;
  if (prefs.maxDailyNotifications <= 0 || sentCount >= prefs.maxDailyNotifications) {
    return { allowed: false, reason: 'daily_budget_reached', idempotencyKey };
  }

  return { allowed: true, reason: 'allowed', idempotencyKey };
}

/**
 * Extract prioritized, non-intrusive notification candidates from a SmartMotivationSnapshot
 * and return only those permitted by the centralized policy and remaining daily budget.
 */
export function selectCoachNotificationsForNow(
  snapshot: SmartMotivationSnapshot,
  ctx: CoachNotificationPolicyContext,
): Array<{ candidate: CoachNotificationCandidate; idempotencyKey: string }> {
  if (!snapshot.enabled) return [];

  const candidates: CoachNotificationCandidate[] = [];
  const { dateKey } = snapshot;

  if (snapshot.planningGuard.unplannedToday) {
    candidates.push({
      id: 'planning:today',
      suggestionId: 'planning:today',
      category: 'morning_planning',
      dateKey,
      targetId: 'daily-plan',
      titleAr: 'إعداد خطة اليوم',
      titleEn: 'Plan Today’s Priorities',
      bodyAr: 'يومك بلا خطة بعد — خصّص دقيقتين لتحديد أهم أعمال اليوم.',
      bodyEn: 'Your day has no logged plan yet — take two minutes to set your top priorities.',
      priority: 100,
      alreadyCompleted: snapshot.planningGuard.userTodayTasksCount > 0 || snapshot.planningGuard.dayPlanStepsCount > 0,
    });
  }

  if (snapshot.overdueTasks[0]) {
    const top = snapshot.overdueTasks[0];
    candidates.push({
      id: `overdue:${top.taskId}`,
      suggestionId: `overdue:${top.taskId}`,
      category: 'task_overdue',
      dateKey,
      targetId: top.taskId,
      titleAr: 'مهمة مؤجّلة تحتاج حسمًا',
      titleEn: 'Overdue Task Waiting',
      bodyAr: `«${top.title}» مؤجّلة منذ ${top.daysOverdue} أيام — حان وقت حسمها أو تثبيت موعدها اليوم.`,
      bodyEn: `"${top.title}" is overdue by ${top.daysOverdue} days — resolve it or schedule a slot today.`,
      priority: 90,
      alreadyCompleted: false,
    });
  }

  if (snapshot.streak.eveningUrgent) {
    candidates.push({
      id: 'streak:evening',
      suggestionId: 'streak:evening',
      category: 'evening_closure',
      dateKey,
      targetId: 'streak-guard',
      titleAr: 'حافظ على سلسلتك اليوم',
      titleEn: 'Protect Your Streak Tonight',
      bodyAr: `أتمّ خطوة واحدة قبل نهاية اليوم لتحفظ سلسلة ${snapshot.streak.currentStreak} أيام متصلة.`,
      bodyEn: `Complete one step before nightfall to keep your ${snapshot.streak.currentStreak}-day streak unbroken.`,
      priority: 85,
      alreadyCompleted: snapshot.streak.doneToday,
    });
  }

  if (snapshot.reflectionGuard.active) {
    candidates.push({
      id: 'reflection:evening',
      suggestionId: 'reflection:evening',
      category: 'evening_closure',
      dateKey,
      targetId: 'muhasabah',
      titleAr: 'وقفة محاسبة وإغلاق اليوم',
      titleEn: 'Evening Self-Reflection',
      bodyAr: 'اختم يومك بدقيقة محاسبة صادقة وحدّد أهم خطوات الغد.',
      bodyEn: 'Close today with a brief reflection and line up tomorrow’s top steps.',
      priority: 75,
      alreadyCompleted: snapshot.reflectionGuard.reflectedToday,
    });
  }

  if (snapshot.seasons[0]) {
    const season = snapshot.seasons[0];
    candidates.push({
      id: season.responseKey,
      suggestionId: season.responseKey,
      category: season.kind === 'sunnah_fasting' ? 'sunnah_fasting' : 'major_season',
      dateKey,
      targetId: season.id,
      titleAr: season.titleAr,
      titleEn: season.titleEn,
      bodyAr: season.subtitleAr,
      bodyEn: season.subtitleEn,
      priority: 70,
      alreadyCompleted: season.response === 'done',
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);

  const accepted: Array<{ candidate: CoachNotificationCandidate; idempotencyKey: string }> = [];
  const usedKeys = new Set<string>(
    ctx.sentKeysToday ? (Array.isArray(ctx.sentKeysToday) ? ctx.sentKeysToday : Array.from(ctx.sentKeysToday)) : [],
  );
  let sentCount = ctx.sentTodayCount ?? 0;

  for (const candidate of candidates) {
    const decision = evaluateCoachNotification(candidate, {
      ...ctx,
      sentTodayCount: sentCount,
      sentKeysToday: usedKeys,
    });
    if (decision.allowed) {
      accepted.push({ candidate, idempotencyKey: decision.idempotencyKey });
      usedKeys.add(decision.idempotencyKey);
      sentCount += 1;
    }
  }

  return accepted;
}
