import {describe, expect, it} from 'vitest';
import type {AchievementEntry} from '../achievement/log';
import type {Goal} from '../goal-plan';
import {
  buildSmartMotivation,
  collectActiveDates,
  computeCurrentStreak,
  detectSeasonalPrompts,
} from './motivator';
import {selectWisdom, WISDOM_LIBRARY, type WisdomCategory} from './wisdom';
import type {WirdWithCoach} from './habit';

const ALL_CATEGORIES: WisdomCategory[] = [
  'slacking',
  'streak',
  'deadline',
  'peak',
  'upgrade',
  'season',
  'weekly',
  'planning',
  'reflection',
];

function makeEntry(date: string, hour = 6, idx = 1): AchievementEntry {
  const at = new Date(`${date}T${String(hour).padStart(2, '0')}:15:00`).toISOString();
  return {
    id: `entry:${date}:${idx}`,
    kind: 'task_complete',
    refId: `task-${idx}`,
    date,
    label: 'إنجاز يومي',
    at,
  };
}

describe('classical Islamic wisdom library', () => {
  it('covers every coach category with verified bilingual entries and no rhetorical questions', () => {
    for (const cat of ALL_CATEGORIES) {
      const items = WISDOM_LIBRARY.filter((entry) => entry.category === cat);
      expect(items.length, `category ${cat}`).toBeGreaterThanOrEqual(2);
    }
    for (const entry of WISDOM_LIBRARY) {
      expect(entry.textAr.trim().length).toBeGreaterThan(10);
      expect(entry.authorAr.trim().length).toBeGreaterThan(3);
      expect(entry.bookAr.trim().length).toBeGreaterThan(3);
      expect(entry.textEn.trim().length).toBeGreaterThan(10);
      expect(entry.authorEn.trim().length).toBeGreaterThan(3);
      expect(entry.bookEn.trim().length).toBeGreaterThan(3);
      if (entry.sourceType !== 'hadith') {
        expect(entry.textAr).not.toMatch(/[?؟]/);
        expect(entry.textEn).not.toMatch(/[?؟]/);
      }
    }
  });

  it('selectWisdom is deterministic for the same date and salt', () => {
    const a = selectWisdom('slacking', '2026-12-10', 'goal-1');
    const b = selectWisdom('slacking', '2026-12-10', 'goal-1');
    expect(a).toEqual(b);
    expect(a.category).toBe('slacking');
  });
});

describe('Smart Motivational Coach engine', () => {
  const enabledSettings = {globalEnabled: true, enabledAt: '2026-11-01'};

  it('activates slacking motivation on a 3-day gap and NEVER suggests lightening pace', () => {
    const now = new Date('2026-12-10T10:00:00');
    const goal: Goal = {
      id: 'g1',
      title: 'حفظ سورة البقرة',
      benefit: 'ثبات القلب والعمل بالقرآن',
      createdAt: '2026-11-01',
      targetDate: '2026-12-20',
      steps: [
        {
          id: 's1',
          title: 'حفظ نصف وجه يوميًا',
          period: 'daily',
          done: {
            '2026-12-01': true,
            '2026-12-07': true,
          },
        },
      ],
    };

    const snap = buildSmartMotivation({
      goals: [goal],
      tasks: [],
      wirds: [],
      coachSettings: enabledSettings,
      achievementLog: [makeEntry('2026-12-07', 6)],
      now,
    });

    expect(snap.enabled).toBe(true);
    expect(snap.slacking.active).toBe(true);
    expect(snap.slacking.gapDays).toBe(3);
    expect(snap.slacking.wisdom.category).toBe('slacking');
    // Strictly zero lighten or lower-pace offers
    expect(snap.levelUps.every((o) => o.kind === 'goal-upgrade' || o.kind === 'wird-upgrade')).toBe(true);
    expect(snap.levelUps).toHaveLength(0);
    // Approaching deadline (10 days left) surfaces as momentum push
    expect(snap.deadlines).toHaveLength(1);
    expect(snap.deadlines[0].daysLeft).toBe(10);
  });

  it('tracks consecutive streak and flags evening protection when today is not yet logged', () => {
    const now = new Date('2026-12-10T18:30:00');
    const log = [
      makeEntry('2026-12-09', 6, 1),
      makeEntry('2026-12-08', 6, 2),
      makeEntry('2026-12-07', 6, 3),
      makeEntry('2026-12-06', 6, 4),
    ];
    const active = collectActiveDates({goals: [], achievementLog: log});
    const streakInfo = computeCurrentStreak(active, now);
    expect(streakInfo.currentStreak).toBe(4);
    expect(streakInfo.doneToday).toBe(false);
    expect(streakInfo.gapDays).toBe(1);

    const snap = buildSmartMotivation({
      goals: [],
      tasks: [],
      wirds: [],
      coachSettings: enabledSettings,
      achievementLog: log,
      now,
    });
    expect(snap.streak.currentStreak).toBe(4);
    expect(snap.streak.eveningUrgent).toBe(true);
    expect(snap.streak.wisdom.category).toBe('streak');
  });

  it('offers optional upward level-up ONLY on strong consistency and never lowers targets', () => {
    const now = new Date('2026-12-10T09:00:00');
    // Consistent weekly step over 4 completed weeks -> qualifies for upward upgrade to daily
    const goal: Goal = {
      id: 'g-up',
      title: 'قراءة كتب التزكية',
      benefit: 'تزكية النفس',
      createdAt: '2026-10-01',
      steps: [
        {
          id: 'step-up',
          title: 'قراءة فصل من كتاب',
          period: 'weekly',
          done: {
            '2026-11-15': true,
            '2026-11-22': true,
            '2026-11-29': true,
            '2026-12-06': true,
          },
        },
      ],
    };

    const wird: WirdWithCoach = {
      id: 'w-up',
      title: 'الاستغفار',
      target: 100,
      count: 100,
      period: 'daily',
      periodKey: '2026-12-10',
      coach: {
        enabled: true,
        enabledAt: '2026-11-01',
        log: [
          '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30',
          '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05',
          '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09',
        ],
      },
    };

    const snap = buildSmartMotivation({
      goals: [goal],
      tasks: [],
      wirds: [wird],
      coachSettings: enabledSettings,
      now,
    });

    const wirdUpgrade = snap.levelUps.find((o) => o.kind === 'wird-upgrade');
    expect(wirdUpgrade).toBeDefined();
    expect(wirdUpgrade!.nextTarget).toBeGreaterThan(wird.target);
  });

  it('compares last 7 days vs prior 7 days accurately in the honest weekly review', () => {
    const now = new Date('2026-12-10T11:00:00');
    const log = [
      // This week: 6 completions
      makeEntry('2026-12-10', 6, 1),
      makeEntry('2026-12-09', 6, 2),
      makeEntry('2026-12-08', 6, 3),
      makeEntry('2026-12-07', 6, 4),
      makeEntry('2026-12-06', 6, 5),
      makeEntry('2026-12-05', 6, 6),
      // Prior week: 3 completions
      makeEntry('2026-12-02', 6, 7),
      makeEntry('2026-12-01', 6, 8),
      makeEntry('2026-11-30', 6, 9),
    ];

    const snap = buildSmartMotivation({
      goals: [],
      tasks: [],
      wirds: [],
      coachSettings: enabledSettings,
      achievementLog: log,
      now,
    });

    expect(snap.weekly.thisWeekCount).toBe(6);
    expect(snap.weekly.prevWeekCount).toBe(3);
    expect(snap.weekly.deltaPct).toBe(100);
    expect(snap.peak.hasEvidence).toBe(true);
    expect(snap.peak.peakWindowLabelAr).toBeTruthy();
    expect(snap.peak.peakWindowLabelEn).toBeTruthy();
  });

  it('detects Friday Surah Al-Kahf and Monday/Thursday Sunnah prompts', () => {
    // 2026-12-11 is a Friday
    const fridayPrompts = detectSeasonalPrompts(new Date('2026-12-11T10:00:00'));
    const friday = fridayPrompts.find((p) => p.id === 'season:friday');
    expect(friday).toBeDefined();
    expect(friday?.openQuranSurah).toBe(18);

    // 2026-12-10 is a Thursday
    const thuPrompts = detectSeasonalPrompts(new Date('2026-12-10T10:00:00'));
    expect(thuPrompts.some((p) => p.id === 'season:thursday')).toBe(true);

    // 2026-12-09 is a Wednesday (prep for Thursday fast)
    const wedPrompts = detectSeasonalPrompts(new Date('2026-12-09T19:00:00'));
    expect(wedPrompts.some((p) => p.id === 'season:prep-thursday')).toBe(true);
  });

  it('respects explicit Smart Coach opt-out cleanly', () => {
    const snap = buildSmartMotivation({
      goals: [],
      tasks: [],
      wirds: [],
      coachSettings: {globalEnabled: false, suggestionsMuted: true, enabledAt: '2026-11-01'},
      now: new Date('2026-12-10T10:00:00'),
    });
    expect(snap.enabled).toBe(false);
    expect(snap.slacking.active).toBe(false);
    expect(snap.planningGuard.unplannedToday).toBe(false);
    expect(snap.overdueTasks).toHaveLength(0);
    expect(snap.neglectedGoals).toHaveLength(0);
  });

  it('triggers Daily Planning Guard when user has not logged tasks today and switches to Tomorrow Prep after Isha', () => {
    // Morning with only default untouched seed tasks -> unplannedToday = true
    const morning = buildSmartMotivation({
      goals: [],
      tasks: [
        {id: 'd1', title: 'قراءة ما تيسر من القرآن', period: 'daily', done: false, optional: true},
        {id: 'd2', title: 'أذكار الصباح', period: 'daily', done: false, optional: true},
      ],
      wirds: [],
      coachSettings: enabledSettings,
      prayers: {Fajr: '05:00', Dhuhr: '12:00', Asr: '15:15', Maghrib: '17:30', Isha: '19:00'},
      now: new Date('2026-12-10T08:30:00'),
    });
    expect(morning.dayPhase.phase).toBe('morning');
    expect(morning.planningGuard.unplannedToday).toBe(true);
    expect(morning.planningGuard.eveningTomorrowPrep).toBe(false);

    // Once user logs a real task for today -> unplannedToday = false
    const planned = buildSmartMotivation({
      goals: [],
      tasks: [
        {id: 'custom-1', title: 'إنهاء تقرير المشروع', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-10'},
      ],
      wirds: [],
      coachSettings: enabledSettings,
      prayers: {Fajr: '05:00', Dhuhr: '12:00', Asr: '15:15', Maghrib: '17:30', Isha: '19:00'},
      now: new Date('2026-12-10T20:15:00'),
    });
    expect(planned.dayPhase.phase).toBe('night');
    expect(planned.planningGuard.unplannedToday).toBe(false);
    expect(planned.planningGuard.eveningTomorrowPrep).toBe(true);
    expect(planned.planningGuard.remainingTodayTaskIds).toEqual(['custom-1']);
  });

  it('detects chronically overdue tasks and midday zero-progress accurately', () => {
    const now = new Date('2026-12-10T13:30:00');
    const snap = buildSmartMotivation({
      goals: [],
      tasks: [
        {id: 't-late-4', title: 'مراجعة الحسابات الشهرية', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-06'},
        {id: 't-late-1', title: 'اتصال بالوالدين', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-09'},
        {id: 't-done', title: 'مهمة منتهية', period: 'daily', done: true, doneKey: '2026-12-05', optional: false, scheduledDate: '2026-12-05'},
        {id: 't-today', title: 'مهمة اليوم', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-10'},
      ],
      wirds: [],
      coachSettings: enabledSettings,
      prayers: {Fajr: '05:00', Dhuhr: '12:00', Asr: '15:30', Maghrib: '17:30', Isha: '19:00'},
      now,
    });

    expect(snap.dayPhase.phase).toBe('midday');
    expect(snap.dayPhase.middayZeroProgress).toBe(true);
    expect(snap.overdueTasks).toHaveLength(2);
    expect(snap.overdueTasks[0].taskId).toBe('t-late-4');
    expect(snap.overdueTasks[0].daysOverdue).toBe(4);
    expect(snap.overdueTasks[1].daysOverdue).toBe(1);
    expect(snap.overdueTasks[0].suggestedTime).toMatch(/^\d{2}:\d{2}$/);
  });

  it('detects neglected goals idle 5+ days, evening Muhasabah gap, and builds 4-pillar weekly balance', () => {
    const now = new Date('2026-12-10T18:30:00');
    const idleGoal: Goal = {
      id: 'g-idle',
      title: 'إتقان اللغة الإنجليزية',
      benefit: 'النفع في الدعوة والعمل',
      createdAt: '2026-11-01',
      steps: [
        {
          id: 'st-1',
          title: 'قراءة مقال تقني لمدة ٢٠ دقيقة',
          period: 'daily',
          done: {'2026-12-02': true},
        },
      ],
    };

    const snap = buildSmartMotivation({
      goals: [idleGoal],
      tasks: [
        {id: 't-1', title: 'مهمة عمل', period: 'daily', done: true, doneKey: '2026-12-10', optional: false, scheduledDate: '2026-12-10'},
      ],
      wirds: [],
      reflections: [{id: 'r1', date: '2026-12-06', text: 'مراجعة سابقة'}],
      achievementLog: [
        makeEntry('2026-12-10', 9, 1),
        makeEntry('2026-12-09', 9, 2),
        makeEntry('2026-12-08', 9, 3),
      ],
      coachSettings: enabledSettings,
      prayers: {Fajr: '05:00', Dhuhr: '12:00', Asr: '15:15', Maghrib: '17:30', Isha: '19:30'},
      now,
    });

    expect(snap.neglectedGoals).toHaveLength(1);
    expect(snap.neglectedGoals[0].goalId).toBe('g-idle');
    expect(snap.neglectedGoals[0].daysIdle).toBe(8);
    expect(snap.neglectedGoals[0].alreadyInTodayTasks).toBe(false);

    expect(snap.dayPhase.phase).toBe('evening');
    expect(snap.reflectionGuard.active).toBe(true);
    expect(snap.reflectionGuard.daysSinceLast).toBe(4);

    expect(snap.weekly.balance.pillars).toHaveLength(4);
    const planningPillar = snap.weekly.balance.pillars.find((p) => p.id === 'planning');
    const reflectionPillar = snap.weekly.balance.pillars.find((p) => p.id === 'reflection');
    expect(planningPillar?.activeDays).toBe(3);
    expect(reflectionPillar?.activeDays).toBe(1);
    expect(snap.weekly.balance.strongestAr).toBe('المهام وتخطيط اليوم');
  });

  it('enforces fiqh prohibited fasting day guardrails on Eid al-Fitr, Eid al-Adha, and Days of Tashriq', async () => {
    const {hijriParts, isProhibitedFastingHijri} = await import('../hijri');

    expect(isProhibitedFastingHijri({month: 10, day: 1})).toBe(true); // Eid al-Fitr
    expect(isProhibitedFastingHijri({month: 12, day: 10})).toBe(true); // Eid al-Adha
    expect(isProhibitedFastingHijri({month: 12, day: 11})).toBe(true); // Tashriq 1
    expect(isProhibitedFastingHijri({month: 12, day: 12})).toBe(true); // Tashriq 2
    expect(isProhibitedFastingHijri({month: 12, day: 13})).toBe(true); // Tashriq 3 (even though 13 is White Day #)
    expect(isProhibitedFastingHijri({month: 10, day: 2})).toBe(false);
    expect(isProhibitedFastingHijri({month: 12, day: 9})).toBe(false); // Day of Arafah
    expect(isProhibitedFastingHijri({month: 12, day: 14})).toBe(false);

    // Scan 365 days of 2026 to locate exact Umm al-Qura dates for 1 Shawwal, 10-13 Dhul-Hijjah, and Ramadan
    const start = new Date('2026-01-01T12:00:00');
    let checkedProhibitedDays = 0;
    let checkedEveOfProhibited = 0;
    for (let i = 0; i < 365; i += 1) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
      const tomorrow = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i + 1, 12);
      const h = hijriParts(d);
      const hNext = hijriParts(tomorrow);
      const prompts = detectSeasonalPrompts(d);

      if (isProhibitedFastingHijri(h)) {
        checkedProhibitedDays += 1;
        // Must NEVER recommend Sunnah fasting or Shawwal fasting on prohibited days
        expect(prompts.some((p) => p.kind === 'sunnah_fasting')).toBe(false);
        expect(prompts.some((p) => p.id === 'season:shawwal')).toBe(false);
      }

      if (isProhibitedFastingHijri(hNext)) {
        checkedEveOfProhibited += 1;
        // Must NEVER suggest preparing for tomorrow's fast when tomorrow is prohibited
        expect(prompts.some((p) => p.id.startsWith('season:prep-'))).toBe(false);
        if (h?.day === 12 && h.month === 12) {
          expect(prompts.some((p) => p.id.startsWith('season:white-days'))).toBe(false);
        }
      }

      if (h?.month === 9) {
        // Voluntary Mon/Thu/White Days fasting prompts should not clutter obligatory Ramadan
        expect(prompts.some((p) => p.kind === 'sunnah_fasting')).toBe(false);
      }
    }

    expect(checkedProhibitedDays).toBeGreaterThanOrEqual(5);
    expect(checkedEveOfProhibited).toBeGreaterThanOrEqual(5);
  });

  it('supports Hijri moon-sighting offset (-2..+2), seasonal responses, suggestion lifecycle, wisdom favorites, and schema persistence', async () => {
    const {hijriParts} = await import('../hijri');
    const {
      deferCoachSuggestion,
      dismissCoachSuggestion,
      setHijriOffset,
      setSeasonalResponse,
      toggleFavoriteWisdom,
      updateCoachPreferences,
    } = await import('./types');
    const {parseStoredState} = await import('../state-schema');

    const baseDate = new Date('2026-12-10T10:00:00'); // Thursday
    const h0 = hijriParts(baseDate, 0);
    const hPlus1 = hijriParts(baseDate, 1);
    expect(h0).toBeDefined();
    expect(hPlus1).toBeDefined();
    expect(hPlus1?.day !== h0?.day || hPlus1?.month !== h0?.month).toBe(true);

    // Seasonal response: marking Thursday prompt 'not_applicable' suppresses it
    const thuPrompts = detectSeasonalPrompts(baseDate);
    const thu = thuPrompts.find((p) => p.id === 'season:thursday');
    expect(thu).toBeDefined();

    const hiddenThu = detectSeasonalPrompts(baseDate, {
      seasonalResponses: {[thu!.responseKey]: 'not_applicable'},
    });
    expect(hiddenThu.some((p) => p.id === 'season:thursday')).toBe(false);

    // Suggestion dismissal & deferral suppress planningGuard
    let settings = setHijriOffset(enabledSettings, 1);
    settings = dismissCoachSuggestion(settings, 'planning:today', '2026-12-10');
    settings = deferCoachSuggestion(settings, 'overdue:t1', '2026-12-10T15:00:00.000Z');
    settings = setSeasonalResponse(settings, thu!.responseKey, 'planned');
    settings = toggleFavoriteWisdom(settings, 'planning-ghazali-1');
    settings = updateCoachPreferences(settings, {sunnahFasting: false, dailyWisdom: false});

    const snap = buildSmartMotivation({
      goals: [],
      tasks: [{id: 't1', title: 'مهمة مؤجلة', period: 'daily', done: false, optional: false, scheduledDate: '2026-12-07'}],
      wirds: [],
      coachSettings: settings,
      now: baseDate,
    });
    expect(snap.planningGuard.unplannedToday).toBe(false);
    expect(snap.hijriOffsetDays).toBe(1);
    expect(snap.showDailyWisdom).toBe(false);
    expect(snap.seasons.some((s) => s.kind === 'sunnah_fasting')).toBe(false);

    // Wisdom exclusion prevents immediate repeat
    const first = selectWisdom('planning', '2026-12-10', 'today');
    const second = selectWisdom('planning', '2026-12-10', 'today', [first.id]);
    expect(second.id).not.toBe(first.id);

    // All new coachSettings fields survive strict Zod schema validation
    const serialized = JSON.stringify({coachSettings: settings});
    const parsed = parseStoredState(serialized);
    expect(parsed.coachSettings?.hijriOffsetDays).toBe(1);
    expect(parsed.coachSettings?.favoriteWisdomIds).toEqual(['planning-ghazali-1']);
    expect(parsed.coachSettings?.seasonalResponses?.[thu!.responseKey]).toBe('planned');
    expect(parsed.coachSettings?.preferences?.sunnahFasting).toBe(false);
  });
});

