import {describe, expect, it} from 'vitest';
import {buildSmartMotivation} from './motivator';
import {
  buildCoachIdempotencyKey,
  evaluateCoachNotification,
  isWithinQuietHours,
  selectCoachNotificationsForNow,
  type CoachNotificationCandidate,
} from './notification-policy';
import {
  deferCoachSuggestion,
  dismissCoachSuggestion,
  updateCoachPreferences,
  type CoachSettings,
} from './types';

const baseSettings: CoachSettings = {
  globalEnabled: true,
  enabledAt: '2026-11-01',
  suggestionsMuted: false,
};

function makeCandidate(overrides: Partial<CoachNotificationCandidate> = {}): CoachNotificationCandidate {
  return {
    id: 'planning:today',
    suggestionId: 'planning:today',
    category: 'morning_planning',
    dateKey: '2026-12-10',
    targetId: 'daily-plan',
    titleAr: 'إعداد خطة اليوم',
    titleEn: 'Plan Today',
    bodyAr: 'يومك بلا خطة بعد',
    bodyEn: 'Your day has no plan yet',
    priority: 100,
    alreadyCompleted: false,
    ...overrides,
  };
}

describe('Smart Coach centralized non-intrusive notification policy', () => {
  it('handles overnight and same-day quiet hours accurately', () => {
    expect(isWithinQuietHours(new Date('2026-12-10T23:15:00'), '22:00', '06:00')).toBe(true);
    expect(isWithinQuietHours(new Date('2026-12-10T05:59:00'), '22:00', '06:00')).toBe(true);
    expect(isWithinQuietHours(new Date('2026-12-10T06:00:00'), '22:00', '06:00')).toBe(false);
    expect(isWithinQuietHours(new Date('2026-12-10T10:30:00'), '22:00', '06:00')).toBe(false);

    // Same-day range
    expect(isWithinQuietHours(new Date('2026-12-10T13:30:00'), '13:00', '15:00')).toBe(true);
    expect(isWithinQuietHours(new Date('2026-12-10T15:00:00'), '13:00', '15:00')).toBe(false);
  });

  it('blocks notifications when coach is off, global notifications off, permission denied, DND on, or during quiet hours', () => {
    const candidate = makeCandidate();
    const morning = new Date('2026-12-10T08:30:00');
    const night = new Date('2026-12-10T22:30:00');

    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: {...baseSettings, suggestionsMuted: true},
      }).reason,
    ).toBe('coach_disabled');

    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        globalNotificationsEnabled: false,
      }).reason,
    ).toBe('global_disabled');

    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        systemPermissionGranted: false,
      }).reason,
    ).toBe('permission_denied');

    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        dndEnabled: true,
      }).reason,
    ).toBe('dnd_active');

    expect(
      evaluateCoachNotification(candidate, {
        now: night,
        coachSettings: baseSettings,
      }).reason,
    ).toBe('quiet_hours');

    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        externalQuietHours: {enabled: true, start: '08:00', end: '09:00'},
      }).reason,
    ).toBe('quiet_hours');
  });

  it('never pushes daily wisdom by default unless explicitly opted in', () => {
    const wisdomCandidate = makeCandidate({
      id: 'wisdom:2026-12-10',
      category: 'daily_wisdom',
      targetId: 'planning-ghazali-1',
    });
    const morning = new Date('2026-12-10T09:00:00');

    const defaultDecision = evaluateCoachNotification(wisdomCandidate, {
      now: morning,
      coachSettings: baseSettings,
    });
    expect(defaultDecision.allowed).toBe(false);
    expect(defaultDecision.reason).toBe('wisdom_push_disabled');

    const optedIn = updateCoachPreferences(baseSettings, {wisdomPushEnabled: true});
    const allowedDecision = evaluateCoachNotification(wisdomCandidate, {
      now: morning,
      coachSettings: optedIn,
    });
    expect(allowedDecision.allowed).toBe(true);
  });

  it('suppresses completed activities, dismissed/deferred cooldowns, duplicate idempotency keys, and respects daily budget', () => {
    const morning = new Date('2026-12-10T09:00:00');
    const candidate = makeCandidate();

    // Already completed
    expect(
      evaluateCoachNotification({...candidate, alreadyCompleted: true}, {
        now: morning,
        coachSettings: baseSettings,
      }).reason,
    ).toBe('already_completed');

    // Dismissed today -> 24h cooldown
    const dismissed = dismissCoachSuggestion(baseSettings, 'planning:today', '2026-12-10');
    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: dismissed,
      }).reason,
    ).toBe('suppressed_cooldown');

    // Deferred until 12:00 -> suppressed at 09:00, allowed at 12:30
    const deferred = deferCoachSuggestion(baseSettings, 'planning:today', new Date('2026-12-10T12:00:00').toISOString());
    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: deferred,
      }).reason,
    ).toBe('suppressed_cooldown');
    expect(
      evaluateCoachNotification(candidate, {
        now: new Date('2026-12-10T12:30:00'),
        coachSettings: deferred,
      }).allowed,
    ).toBe(true);

    // Duplicate idempotency key (restart safety)
    const key = buildCoachIdempotencyKey('morning_planning', '2026-12-10', 'daily-plan');
    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        sentKeysToday: new Set([key]),
      }).reason,
    ).toBe('duplicate_idempotency_key');

    // Daily budget reached (default max = 2)
    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: baseSettings,
        sentTodayCount: 2,
      }).reason,
    ).toBe('daily_budget_reached');

    // Zero budget = in-app only
    const inAppOnly = updateCoachPreferences(baseSettings, {maxDailyNotifications: 0});
    expect(
      evaluateCoachNotification(candidate, {
        now: morning,
        coachSettings: inAppOnly,
      }).reason,
    ).toBe('daily_budget_reached');
  });

  it('selectCoachNotificationsForNow enforces priority ordering and daily cap on a real snapshot', () => {
    const now = new Date('2026-12-10T09:00:00'); // Thursday morning
    const snap = buildSmartMotivation({
      goals: [],
      tasks: [
        {id: 'late-1', title: 'مراجعة حسابات', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-06'},
      ],
      wirds: [],
      coachSettings: baseSettings,
      prayers: {Fajr: '05:00', Dhuhr: '12:00', Asr: '15:15', Maghrib: '17:30', Isha: '19:00'},
      now,
    });

    // Cap to 1 notification/day -> picks highest priority (planning:today) only
    const onePerDay = updateCoachPreferences(baseSettings, {maxDailyNotifications: 1});
    const selectedOne = selectCoachNotificationsForNow(snap, {
      now,
      coachSettings: onePerDay,
    });
    expect(selectedOne).toHaveLength(1);
    expect(selectedOne[0].candidate.category).toBe('morning_planning');

    // Default cap (2/day) -> picks planning + overdue task (no wisdom push, no flooding)
    const selectedTwo = selectCoachNotificationsForNow(snap, {
      now,
      coachSettings: baseSettings,
    });
    expect(selectedTwo).toHaveLength(2);
    expect(selectedTwo[0].candidate.category).toBe('morning_planning');
    expect(selectedTwo[1].candidate.category).toBe('task_overdue');
  });
});
