// Smart Motivational Coach (المدرّب الذكي التحفيزي)
// Purely local, deterministic, offline engine built on top of existing user state.
// Philosophy: NEVER asks the user to lower/lighten their pace or halve their goals.
// Watches real daily life signals:
//  1. Daily Planning Guard (notices when today has no logged tasks + after-Isha Tomorrow 1-Min Prep)
//  2. Chronic Procrastination / Overdue Tasks Detector (names overdue tasks + 1-tap schedule into today's free prayer slot)
//  3. Neglected Goals Detector (flags goals idle for 5+ days + 1-tap pull step into today's tasks)
//  4. Prayer-Anchored Daily Rhythm Checkpoints (Morning / Midday zero-progress wake-up / Afternoon / Evening / Night)
//  5. Evening Self-Reflection (Muhasabah) Guard
//  6. Slacking Motivation with classical wisdom from كتب الصالحين
//  7. Streak Protection, Approaching Deadlines, Optional Level-Up ONLY, Peak Window, Weekly Life Balance & Blessed Seasons.

import type { AchievementEntry } from '../achievement/log';
import type { Task, TaskSchedule, Wird } from '../app-state';
import type { DayPlan } from '../DayPlanner';
import { localDateKey, type DayRecords } from '../day-tracking';
import { daysToGoal, goalPeriodKey, goalStepCompleted, goalSteps, type Goal } from '../goal-plan';
import { clampHijriOffset, hijriDate, hijriParts, isProhibitedFastingHijri, type HijriOffsetDays } from '../hijri';
import type { MasteryStateRoot } from '../quran-mastery/types';
import type { MemorizationPassage } from '../quran/types';
import { isTaskDone } from '../task-periods';
import type { CourseCoach } from './course';
import { coachOn, suggestionsFor, type CoachablePeriod } from './engine';
import { habitOn, habitSuggestions, wirdPace, type WirdWithCoach } from './habit';
import {
  analyzePatterns,
  buildSmartTodayPlan,
  buildWeeklyReport,
  type SmartCoachInput,
  type SmartTodayItem,
} from './smart';
import {
  isSuggestionSuppressed,
  resolveCoachPreferences,
  resolveHijriOffset,
  suggestionsEnabled,
  type CoachPreferences,
  type CoachSettings,
  type SeasonalResponseStatus,
} from './types';
import { selectWisdom, type WisdomEntry, type WisdomTag } from './wisdom';

export interface ReflectionNote {
  id: string;
  date: string;
  text: string;
}

export interface SmartMotivationInput extends SmartCoachInput {
  reflections?: ReflectionNote[];
  /** Stable per-app-launch seed so each app open selects a fresh contextual wisdom without flickering mid-session. */
  sessionSeed?: string;
  /** Optional frozen snapshot of recently displayed wisdom IDs for the current session (falls back to coachSettings.wisdomHistory). */
  wisdomExcludeIds?: readonly string[];
}

export type DayPhaseId = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';

export interface DayPhaseCheck {
  phase: DayPhaseId;
  labelAr: string;
  labelEn: string;
  cueAr: string;
  cueEn: string;
  middayZeroProgress: boolean;
  completedTodayCount: number;
  pendingTodayCount: number;
}

export interface DailyPlanningGuard {
  /** True when the user has not logged any real tasks or day-plan steps for today. */
  unplannedToday: boolean;
  userTodayTasksCount: number;
  dayPlanStepsCount: number;
  /** True after Isha (or >= 20:00) to encourage preparing tomorrow's top tasks in 1 minute. */
  eveningTomorrowPrep: boolean;
  tomorrowDateKey: string;
  tomorrowPlannedCount: number;
  remainingTodayTaskIds: string[];
  wisdom: WisdomEntry;
}

export interface OverdueTaskAlert {
  taskId: string;
  title: string;
  sourceLabel?: string;
  dueDate: string;
  daysOverdue: number;
  suggestedSlotLabelAr: string | null;
  suggestedSlotLabelEn: string | null;
  suggestedTime: string;
  wisdom: WisdomEntry;
}

export interface NeglectedGoalAlert {
  goalId: string;
  goalTitle: string;
  daysIdle: number;
  nextStepId?: string;
  nextStepTitle: string;
  alreadyInTodayTasks: boolean;
  wisdom: WisdomEntry;
}

export interface ReflectionGuard {
  active: boolean;
  daysSinceLast: number | null;
  reflectedToday: boolean;
  wisdom: WisdomEntry;
}

export interface BalancePillar {
  id: 'planning' | 'goals' | 'worship' | 'reflection';
  labelAr: string;
  labelEn: string;
  activeDays: number;
  pct: number;
}

export interface WeeklyBalanceInsight {
  pillars: BalancePillar[];
  strongestAr: string | null;
  strongestEn: string | null;
  neglectedAr: string | null;
  neglectedEn: string | null;
  summaryAr: string;
  summaryEn: string;
}

export interface SlackingAlert {
  active: boolean;
  gapDays: number;
  behindCount: number;
  targetTitle?: string;
  targetKind?: 'goal' | 'wird' | 'quran' | 'course';
  targetId?: string;
  targetGoalId?: string;
  wisdom: WisdomEntry;
}

export interface PeakTimeInsight {
  hasEvidence: boolean;
  peakWindowLabelAr: string | null;
  peakWindowLabelEn: string | null;
  bestFreeSlotLabelAr: string | null;
  bestFreeSlotStart: string | null;
  bestFreeSlotMinutes: number | null;
  wisdom: WisdomEntry;
}

export interface StreakProtectionInsight {
  currentStreak: number;
  doneToday: boolean;
  remainingTodayCount: number;
  eveningUrgent: boolean;
  nextPendingTitle?: string;
  nextPendingKind?: 'goal' | 'wird' | 'course';
  nextPendingId?: string;
  nextPendingGoalId?: string;
  wisdom: WisdomEntry;
}

export interface DeadlineMomentumNudge {
  goalId: string;
  goalTitle: string;
  daysLeft: number;
  completionPct: number;
  nextStepId?: string;
  nextStepTitle?: string;
  wisdom: WisdomEntry;
}

export interface LevelUpOffer {
  id: string;
  kind: 'goal-upgrade' | 'wird-upgrade';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  goal?: Goal;
  stepId?: string;
  nextPeriod?: CoachablePeriod;
  suggestionId: string;
  wird?: WirdWithCoach;
  nextTarget?: number;
  wisdom: WisdomEntry;
}

export interface TopFocusAction {
  title: string;
  sourceLabelAr: string;
  sourceLabelEn: string;
  reasonAr: string;
  reasonEn: string;
  kind: 'quran' | 'wird' | 'goal' | 'course';
  item?: SmartTodayItem;
  taskId?: string;
  goalId?: string;
  stepId?: string;
  wirdId?: string;
}

export interface WeeklyMotivationalReview {
  thisWeekCount: number;
  prevWeekCount: number;
  deltaPct: number | null;
  overallRatePct: number | null;
  strongestLabelAr: string | null;
  strongestLabelEn: string | null;
  strongestRatePct: number | null;
  focusNextLabelAr: string | null;
  focusNextLabelEn: string | null;
  focusNextRatePct: number | null;
  balance: WeeklyBalanceInsight;
  wisdom: WisdomEntry;
}

export interface SeasonalPrompt {
  id: string;
  kind: 'sunnah_fasting' | 'major_season' | 'friday';
  dateKey: string;
  responseKey: string;
  response?: SeasonalResponseStatus;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  evidenceAr?: string;
  evidenceEn?: string;
  moonSightingNoteAr?: string;
  moonSightingNoteEn?: string;
  actionTaskTitleAr: string;
  actionTaskTitleEn: string;
  openQuranSurah?: number;
  wisdom: WisdomEntry;
}

export interface SmartMotivationSnapshot {
  enabled: boolean;
  dateKey: string;
  hijriOffsetDays: HijriOffsetDays;
  hijriDateAr?: string;
  hijriDateEn?: string;
  showDailyWisdom: boolean;
  dayPhase: DayPhaseCheck;
  planningGuard: DailyPlanningGuard;
  overdueTasks: OverdueTaskAlert[];
  neglectedGoals: NeglectedGoalAlert[];
  reflectionGuard: ReflectionGuard;
  slacking: SlackingAlert;
  peak: PeakTimeInsight;
  streak: StreakProtectionInsight;
  deadlines: DeadlineMomentumNudge[];
  levelUps: LevelUpOffer[];
  topFocus: TopFocusAction | null;
  weekly: WeeklyMotivationalReview;
  seasons: SeasonalPrompt[];
  dailyWisdom: WisdomEntry;
}

const PEAK_WINDOW_EN: Record<string, string> = {
  'الفجر والصباح الباكر': 'Fajr & Early Morning',
  'الصباح': 'Morning',
  'الظهيرة': 'Midday',
  'بعد العصر': 'After Asr',
  'المغرب والمساء': 'Maghrib & Evening',
  'العشاء والليل': 'Isha & Night',
  'الليل المتأخر': 'Late Night',
};

const SLOT_EN_MAP: Array<[string, string]> = [
  ['بعد الفجر', 'After Fajr'],
  ['الضحى', 'Duha (Mid-Morning)'],
  ['بعد الظهر', 'After Dhuhr'],
  ['بعد العصر', 'After Asr'],
  ['بعد المغرب', 'After Maghrib'],
  ['بعد العشاء', 'After Isha'],
];

const PILLAR_EN: Record<string, string> = {
  'الأهداف': 'Goals',
  'الأوراد': 'Wirds',
  'المقرر': 'Daily Course',
};

const PERIOD_LABEL_AR: Record<CoachablePeriod, string> = {
  daily: 'يوميًا',
  weekly: 'أسبوعيًا',
  monthly: 'شهريًا',
};

const PERIOD_LABEL_EN: Record<CoachablePeriod, string> = {
  daily: 'daily',
  weekly: 'weekly',
  monthly: 'monthly',
};

const DEFAULT_SEED_IDS = new Set(['d1', 'd2', 'd3', 'w1', 'm1']);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function shiftDayKey(now: Date, deltaDays: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + deltaDays, 12);
  return localDateKey(d);
}

function daysBetweenKeys(earlierKey: string, laterKey: string): number {
  const a = new Date(`${earlierKey}T12:00:00`).getTime();
  const b = new Date(`${laterKey}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

function parseClockMinutes(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function prayerMinutes(prayers: Record<string, string> | undefined, keys: string[], fallbackMin: number): number {
  if (prayers) {
    for (const key of keys) {
      const parsed = parseClockMinutes(prayers[key]);
      if (parsed !== null) return parsed;
    }
  }
  return fallbackMin;
}

function translateSlotLabelEn(labelAr: string | null): string | null {
  if (!labelAr) return null;
  for (const [ar, en] of SLOT_EN_MAP) {
    if (labelAr.includes(ar)) return en;
  }
  return labelAr;
}

function fallbackSuggestedTime(now: Date): string {
  const nextMin = Math.min(22 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes() + 30) / 15) * 15);
  const hh = String(Math.floor(nextMin / 60)).padStart(2, '0');
  const mm = String(nextMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Collect all YYYY-MM-DD dates with at least one verified completion across the app. */
export function collectActiveDates(input: {
  achievementLog?: AchievementEntry[];
  dayRecords?: DayRecords;
  goals: Goal[];
  wirds?: Wird[];
  courseCoach?: CourseCoach;
  tasks?: Task[];
}): Set<string> {
  const dates = new Set<string>();

  for (const entry of input.achievementLog ?? []) {
    if (entry.date && DAY_RE.test(entry.date)) dates.add(entry.date);
  }
  for (const [dateKey, record] of Object.entries(input.dayRecords ?? {})) {
    if (DAY_RE.test(dateKey) && record.items.some((item) => item.status === 'done')) {
      dates.add(dateKey);
    }
  }
  for (const goal of input.goals) {
    for (const step of goalSteps(goal)) {
      for (const [k, done] of Object.entries(step.done ?? {})) {
        if (done && DAY_RE.test(k)) dates.add(k);
      }
    }
  }
  for (const wird of (input.wirds ?? []) as WirdWithCoach[]) {
    for (const k of wird.coach?.log ?? []) {
      if (DAY_RE.test(k)) dates.add(k);
    }
    if (wird.period === 'daily' && wird.target > 0 && wird.count >= wird.target && DAY_RE.test(wird.periodKey)) {
      dates.add(wird.periodKey);
    }
  }
  for (const k of input.courseCoach?.log?.day ?? []) {
    if (DAY_RE.test(k)) dates.add(k);
  }
  for (const task of input.tasks ?? []) {
    if (task.done && task.doneKey && DAY_RE.test(task.doneKey)) {
      dates.add(task.doneKey);
    }
  }
  return dates;
}

/** Compute consecutive active days ending today (or yesterday if today is still in progress). */
export function computeCurrentStreak(activeDates: Set<string>, now: Date): {
  currentStreak: number;
  doneToday: boolean;
  gapDays: number;
} {
  const todayKey = localDateKey(now);
  const doneToday = activeDates.has(todayKey);

  let gapDays = 0;
  if (!doneToday) {
    let found = false;
    for (let i = 1; i <= 60; i += 1) {
      if (activeDates.has(shiftDayKey(now, -i))) {
        gapDays = i;
        found = true;
        break;
      }
    }
    if (!found && activeDates.size > 0) gapDays = 60;
  }

  let streak = 0;
  const startOffset = doneToday ? 0 : -1;
  for (let offset = startOffset; offset >= startOffset - 365; offset -= 1) {
    if (activeDates.has(shiftDayKey(now, offset))) {
      streak += 1;
    } else {
      break;
    }
  }

  return { currentStreak: streak, doneToday, gapDays };
}

/** Detect the current prayer-anchored phase of the day. */
export function detectDayPhase(
  now: Date,
  prayers: Record<string, string> | undefined,
  completedTodayCount: number,
  pendingTodayCount: number,
): DayPhaseCheck {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dhuhrMin = prayerMinutes(prayers, ['Dhuhr', 'الظهر'], 12 * 60 + 15);
  const asrMin = prayerMinutes(prayers, ['Asr', 'العصر'], 15 * 60 + 30);
  const maghribMin = prayerMinutes(prayers, ['Maghrib', 'المغرب'], 18 * 60);
  const ishaMin = prayerMinutes(prayers, ['Isha', 'العشاء'], 19 * 60 + 30);

  let phase: DayPhaseId;
  let labelAr: string;
  let labelEn: string;
  let cueAr: string;
  let cueEn: string;

  if (nowMin < dhuhrMin) {
    phase = 'morning';
    labelAr = 'محطة الصباح والبكور';
    labelEn = 'Morning & Early Barakah';
    cueAr = 'اضبط نية اليوم، ثبّت أهم ٣ مهام، وابدأ بأثقلها في ساعات البركة.';
    cueEn = 'Set your intention, lock in your top 3 tasks, and tackle the heaviest one early.';
  } else if (nowMin < asrMin) {
    phase = 'midday';
    labelAr = 'فحص منتصف اليوم';
    labelEn = 'Midday Check-in';
    cueAr = completedTodayCount === 0
      ? 'مضى نصف النهار ولم يُسجَّل إنجاز بعد — حرّك يومك الآن بخطوة واحدة حاسمة.'
      : 'أحسنت البداية؛ راجع ما تبقّى للظهيرة واستثمر الوقت قبل العصر.';
    cueEn = completedTodayCount === 0
      ? 'Half the day has passed with no logged completion yet — ignite momentum with one firm step now.'
      : 'Good start today — review what remains for midday and keep momentum steady before Asr.';
  } else if (nowMin < maghribMin) {
    phase = 'afternoon';
    labelAr = 'محطة ما بعد العصر';
    labelEn = 'After-Asr Push';
    cueAr = 'ساعات ما قبل المغرب ثمينة لأذكار المساء وإغلاق أهم ما بقي من مهام النهار.';
    cueEn = 'The hours before Maghrib are golden for evening Adhkar and closing your main daylight tasks.';
  } else if (nowMin < ishaMin) {
    phase = 'evening';
    labelAr = 'محطة المساء (بين المغرب والعشاء)';
    labelEn = 'Evening Checkpoint';
    cueAr = 'اغتنم ما بين المغرب والعشاء لإتمام وردك وإنقاذ سلسلتك قبل انقضاء اليوم.';
    cueEn = 'Use the window between Maghrib and Isha to complete your Wird and safeguard your streak.';
  } else {
    phase = 'night';
    labelAr = 'ختام اليوم وتهيئة الغد';
    labelEn = 'Day Close & Tomorrow Prep';
    cueAr = 'اختم يومك بوقفة محاسبة صادقة، وحدّد أهم خطوات الغد في دقيقة قبل النوم.';
    cueEn = 'Close your day with a brief self-reflection and line up tomorrow’s priorities in one minute.';
  }

  const middayZeroProgress =
    (phase === 'midday' || phase === 'afternoon') &&
    completedTodayCount === 0 &&
    pendingTodayCount > 0;

  return {
    phase,
    labelAr,
    labelEn,
    cueAr,
    cueEn,
    middayZeroProgress,
    completedTodayCount,
    pendingTodayCount,
  };
}

function phaseToWisdomTag(phase: DayPhaseId): WisdomTag {
  if (phase === 'morning') return 'morning';
  if (phase === 'midday' || phase === 'afternoon') return 'midday';
  if (phase === 'evening') return 'evening';
  return 'night';
}

/** Detect chronically overdue / postponed tasks that need action today. */
export function detectOverdueTasks(
  tasks: Task[],
  taskSchedules: Record<string, TaskSchedule> | undefined,
  now: Date,
  bestSlotLabelAr: string | null,
  bestSlotStart: string | null,
  excludeWisdom?: readonly string[],
  sessionSeed?: string,
  phaseTag?: WisdomTag,
): OverdueTaskAlert[] {
  const todayKey = localDateKey(now);
  const alerts: OverdueTaskAlert[] = [];
  const suggestedTime = bestSlotStart ?? fallbackSuggestedTime(now);
  const suggestedSlotLabelEn = translateSlotLabelEn(bestSlotLabelAr);
  const overdueTags: WisdomTag[] = phaseTag
    ? ['procrastination', 'time_value', phaseTag]
    : ['procrastination', 'time_value'];

  for (const task of tasks) {
    if (isTaskDone(task, now)) continue;
    const sched = taskSchedules?.[task.id];
    const effectiveDate = sched?.confirmedDate ?? sched?.initialDate ?? task.scheduledDate;
    if (!effectiveDate || !DAY_RE.test(effectiveDate)) continue;
    if (task.done && task.doneKey && DAY_RE.test(task.doneKey) && task.doneKey >= effectiveDate) continue;
    if (effectiveDate >= todayKey) continue;
    const daysOverdue = daysBetweenKeys(effectiveDate, todayKey);
    if (daysOverdue < 1) continue;

    alerts.push({
      taskId: task.id,
      title: task.title,
      sourceLabel: task.sourceLabel ?? sched?.sourceLabel,
      dueDate: effectiveDate,
      daysOverdue,
      suggestedSlotLabelAr: bestSlotLabelAr,
      suggestedSlotLabelEn,
      suggestedTime,
      wisdom: selectWisdom('slacking', todayKey, `overdue:${task.id}`, excludeWisdom, {
        preferredTags: overdueTags,
        sessionSeed,
      }),
    });
  }

  alerts.sort((a, b) => b.daysOverdue - a.daysOverdue || a.title.localeCompare(b.title));
  return alerts.slice(0, 3);
}

/** Detect active goals that haven't had a single logged step in 5+ days. */
export function detectNeglectedGoals(
  goals: Goal[],
  tasks: Task[],
  now: Date,
  excludeWisdom?: readonly string[],
  sessionSeed?: string,
): NeglectedGoalAlert[] {
  const todayKey = localDateKey(now);
  const existingTodayTitles = new Set(
    tasks
      .filter((t) => !isTaskDone(t, now) && (!t.scheduledDate || t.scheduledDate === todayKey))
      .map((t) => t.title.trim()),
  );
  const alerts: NeglectedGoalAlert[] = [];

  for (const goal of goals) {
    const steps = goalSteps(goal);
    if (steps.length === 0) continue;
    const nextStep = steps.find((s) =>
      s.period === 'custom'
        ? !goalStepCompleted(s)
        : !s.done[goalPeriodKey(s.period, now, s.customDate)],
    );
    if (!nextStep) continue; // Goal already completed for current period

    let latestDate: string | null = null;
    for (const s of steps) {
      for (const [k, done] of Object.entries(s.done ?? {})) {
        if (done && DAY_RE.test(k) && (!latestDate || k > latestDate)) {
          latestDate = k;
        }
      }
    }

    const referenceDate = latestDate ?? (goal.createdAt && DAY_RE.test(goal.createdAt) ? goal.createdAt : null);
    if (!referenceDate || referenceDate >= todayKey) continue;
    const daysIdle = daysBetweenKeys(referenceDate, todayKey);
    if (daysIdle < 5) continue;

    const alreadyInTodayTasks = existingTodayTitles.has(nextStep.title.trim());
    alerts.push({
      goalId: goal.id,
      goalTitle: goal.title,
      daysIdle,
      nextStepId: nextStep.id,
      nextStepTitle: nextStep.title,
      alreadyInTodayTasks,
      wisdom: selectWisdom('deadline', todayKey, `neglected:${goal.id}`, excludeWisdom, {
        preferredTags: ['high_resolve', 'consistency', 'time_value'],
        sessionSeed,
      }),
    });
  }

  alerts.sort((a, b) => b.daysIdle - a.daysIdle);
  return alerts.slice(0, 2);
}

/** Build the 4-pillar Weekly Life Balance breakdown over the last 7 days. */
function buildWeeklyBalance(input: {
  achievementLog?: AchievementEntry[];
  dayRecords?: DayRecords;
  goals: Goal[];
  wirds: WirdWithCoach[];
  reflections?: ReflectionNote[];
  tasks: Task[];
  now: Date;
}): WeeklyBalanceInsight {
  const last7 = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    last7.add(shiftDayKey(input.now, -i));
  }

  const planningDays = new Set<string>();
  const goalsDays = new Set<string>();
  const worshipDays = new Set<string>();
  const reflectionDays = new Set<string>();

  for (const entry of input.achievementLog ?? []) {
    if (!last7.has(entry.date)) continue;
    if (entry.kind === 'task_complete' || entry.kind === 'day_item_complete') planningDays.add(entry.date);
    else if (
      entry.kind === 'wird_complete' ||
      entry.kind === 'adhkar_category' ||
      entry.kind === 'quran_page' ||
      entry.kind === 'bilquran_step'
    ) worshipDays.add(entry.date);
    else if (entry.kind === 'reflection_entry') reflectionDays.add(entry.date);
  }

  for (const [dateKey, rec] of Object.entries(input.dayRecords ?? {})) {
    if (last7.has(dateKey) && rec.items.some((i) => i.status === 'done')) {
      planningDays.add(dateKey);
    }
  }
  for (const t of input.tasks) {
    if (t.done && t.doneKey && last7.has(t.doneKey)) {
      planningDays.add(t.doneKey);
    }
  }
  for (const g of input.goals) {
    for (const s of goalSteps(g)) {
      for (const [k, done] of Object.entries(s.done ?? {})) {
        if (done && last7.has(k)) goalsDays.add(k);
      }
    }
  }
  for (const w of input.wirds) {
    for (const k of w.coach?.log ?? []) {
      if (last7.has(k)) worshipDays.add(k);
    }
    if (w.period === 'daily' && w.target > 0 && w.count >= w.target && last7.has(w.periodKey)) {
      worshipDays.add(w.periodKey);
    }
  }
  for (const note of input.reflections ?? []) {
    const key = note.date?.slice(0, 10);
    if (key && last7.has(key) && note.text.trim().length > 0) {
      reflectionDays.add(key);
    }
  }

  const pillars: BalancePillar[] = [
    {
      id: 'planning',
      labelAr: 'المهام وتخطيط اليوم',
      labelEn: 'Tasks & Daily Plan',
      activeDays: planningDays.size,
      pct: Math.round((planningDays.size / 7) * 100),
    },
    {
      id: 'goals',
      labelAr: 'الأهداف والمشاريع',
      labelEn: 'Goals & Projects',
      activeDays: goalsDays.size,
      pct: Math.round((goalsDays.size / 7) * 100),
    },
    {
      id: 'worship',
      labelAr: 'الأوراد والقرآن',
      labelEn: 'Wirds & Quran',
      activeDays: worshipDays.size,
      pct: Math.round((worshipDays.size / 7) * 100),
    },
    {
      id: 'reflection',
      labelAr: 'المحاسبة والتفكّر',
      labelEn: 'Self-Reflection',
      activeDays: reflectionDays.size,
      pct: Math.round((reflectionDays.size / 7) * 100),
    },
  ];

  const sorted = [...pillars].sort((a, b) => b.activeDays - a.activeDays);
  const top = sorted[0];
  const low = sorted[sorted.length - 1];
  const hasAny = top.activeDays > 0;

  const strongestAr = hasAny ? top.labelAr : null;
  const strongestEn = hasAny ? top.labelEn : null;
  const neglectedAr = hasAny && low.activeDays < top.activeDays ? low.labelAr : null;
  const neglectedEn = hasAny && low.activeDays < top.activeDays ? low.labelEn : null;

  let summaryAr: string;
  let summaryEn: string;
  if (!hasAny) {
    summaryAr = 'ابدأ بتسجيل مهامك وأورادك ووقفة محاسبة هذا الأسبوع ليكتمل ميزان توازنك العملي.';
    summaryEn = 'Log your daily tasks, Wirds, and brief reflections this week to build your life balance profile.';
  } else if (neglectedAr && low.activeDays === 0) {
    summaryAr = `أحسنت الثبات في «${top.labelAr}» (${top.pct}٪)، لكن «${neglectedAr}» لم ينل حظّه هذا الأسبوع — أعد له التوازن اليوم.`;
    summaryEn = `Strong steadiness in ${top.labelEn} (${top.pct}%), while ${neglectedEn} had no logged activity this week — restore balance today.`;
  } else if (neglectedAr) {
    summaryAr = `نقطة قوّتك هذا الأسبوع «${top.labelAr}» (${top.pct}٪)، ورفع همّتك في «${neglectedAr}» (${low.pct}٪) يجعل يومك أكثر اتزانًا.`;
    summaryEn = `Your strongest pillar is ${top.labelEn} (${top.pct}%); raising consistency in ${neglectedEn} (${low.pct}%) will balance your week.`;
  } else {
    summaryAr = `توازنٌ جميل بين جوانب يومك الأربعة (${top.pct}٪) — واصل هذا الثبات المتكامل.`;
    summaryEn = `Balanced momentum across all four pillars of your week (${top.pct}%) — keep this steady harmony.`;
  }

  return {
    pillars,
    strongestAr,
    strongestEn,
    neglectedAr,
    neglectedEn,
    summaryAr,
    summaryEn,
  };
}

export interface SeasonalDetectionOptions {
  hijriOffsetDays?: number;
  preferences?: Partial<CoachPreferences>;
  seasonalResponses?: Record<string, SeasonalResponseStatus>;
  wisdomHistory?: readonly string[];
  sessionSeed?: string;
}

const MOON_SIGHTING_NOTE_AR =
  'يُحسب التاريخ الهجري وفق تقويم أم القرى، وقد يختلف يومًا باختلاف رؤية الهلال في بلدك — يمكنك تعديله من إعدادات المدرّب الذكي.';
const MOON_SIGHTING_NOTE_EN =
  'Hijri dates follow the Umm al-Qura calendar and may vary by a day with local moon sighting — adjust the offset in Smart Coach settings if needed.';

/** Detect blessed Islamic seasons and Sunnah days for a given date, enforcing fiqh fasting rules & user preferences. */
export function detectSeasonalPrompts(
  now: Date,
  options: SeasonalDetectionOptions = {},
): SeasonalPrompt[] {
  const dateKey = localDateKey(now);
  const weekday = now.getDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const offsetDays = clampHijriOffset(options.hijriOffsetDays ?? 0);
  const allowSunnahFasting = options.preferences?.sunnahFasting ?? true;
  const allowMajorSeasons = options.preferences?.majorSeasons ?? true;
  const allowFriday = (options.preferences?.majorSeasons ?? true) || (options.preferences?.worshipReminders ?? true);
  const responses = options.seasonalResponses;
  const excludeWisdom = options.wisdomHistory;
  const sessionSeed = options.sessionSeed;

  const hijri = hijriParts(now, offsetDays);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const tomorrowHijri = hijriParts(tomorrow, offsetDays);

  // Fiqh guardrail: NEVER recommend fasting on prohibited days (1 Shawwal, 10-13 Dhul-Hijjah)
  // nor prompt to prepare for fasting when tomorrow is a prohibited day.
  const todayFastingProhibited = isProhibitedFastingHijri(hijri);
  const tomorrowFastingProhibited = isProhibitedFastingHijri(tomorrowHijri);
  const isRamadanToday = hijri?.month === 9;
  const isRamadanTomorrow = tomorrowHijri?.month === 9;

  const rawPrompts: SeasonalPrompt[] = [];
  const pushPrompt = (
    prompt: Omit<SeasonalPrompt, 'dateKey' | 'responseKey' | 'response'>,
  ) => {
    const responseKey = `${prompt.id}:${dateKey}`;
    const response = responses?.[responseKey];
    if (response === 'not_applicable') return;
    rawPrompts.push({
      ...prompt,
      dateKey,
      responseKey,
      response,
    });
  };

  if (hijri && allowMajorSeasons) {
    if (hijri.month === 9) {
      const lastTen = hijri.day >= 21;
      pushPrompt({
        id: `season:ramadan:${hijri.day}`,
        kind: 'major_season',
        titleAr: lastTen ? 'العشر الأواخر من رمضان' : 'موسم شهر رمضان المبارك',
        titleEn: lastTen ? 'Last Ten Nights of Ramadan' : 'Blessed Month of Ramadan',
        subtitleAr: lastTen
          ? 'ليالي العتق وليلة القدر — شدّ المئزر وأحيِ الليل بالقرآن والقيام والدعاء.'
          : 'أيام معدودات تتضاعف فيها الحسنات؛ اجعل للقرآن والقيام والصدقة نصيبًا ثابتًا اليوم.',
        subtitleEn: lastTen
          ? 'Nights of mercy and Laylat al-Qadr — elevate your Quran recitation, Qiyam, and heartfelt Dua.'
          : 'Precious days of multiplied reward — anchor your day with Quran, Qiyam, and charity.',
        evidenceAr: 'متفق عليه: «من قام ليلة القدر إيمانًا واحتسابًا غُفر له ما تقدّم من ذنبه»',
        evidenceEn: 'Agreed upon (Bukhari & Muslim): Standing in prayer on Laylat al-Qadr with faith and seeking reward.',
        moonSightingNoteAr: MOON_SIGHTING_NOTE_AR,
        moonSightingNoteEn: MOON_SIGHTING_NOTE_EN,
        actionTaskTitleAr: lastTen ? 'قيام الليل والدعاء في العشر الأواخر' : 'ورد قرآن وقيام رمضاني اليوم',
        actionTaskTitleEn: lastTen ? 'Qiyam & Dua in the Last Ten Nights' : 'Ramadan Quran & Qiyam session',
        wisdom: selectWisdom('season', dateKey, 'ramadan', excludeWisdom, {
          preferredTags: lastTen ? ['ramadan', 'night', 'quran'] : ['ramadan', 'quran', 'fasting'],
          sessionSeed,
        }),
      });
    }

    if (hijri.month === 10 && hijri.day >= 2 && hijri.day <= 29 && !todayFastingProhibited) {
      pushPrompt({
        id: 'season:shawwal',
        kind: 'major_season',
        titleAr: 'صيام الست من شوال',
        titleEn: 'Six Days of Shawwal',
        subtitleAr: 'من صام رمضان ثم أتبعه ستًا من شوال كان كصيام الدهر — يمكنك صيامها متتابعة أو متفرقة خلال الشهر.',
        subtitleEn: 'Fasting six days of Shawwal after Ramadan carries the reward of fasting the whole year — consecutive or spaced across the month.',
        evidenceAr: 'صحيح مسلم (1164) — وتُستثنى أيام عيد الفطر (1 شوال)',
        evidenceEn: 'Sahih Muslim (1164) — starting from 2 Shawwal (never on Eid day, 1 Shawwal).',
        moonSightingNoteAr: MOON_SIGHTING_NOTE_AR,
        moonSightingNoteEn: MOON_SIGHTING_NOTE_EN,
        actionTaskTitleAr: 'صيام يوم من الست من شوال',
        actionTaskTitleEn: 'Fast a day of Shawwal',
        wisdom: selectWisdom('season', dateKey, 'shawwal', excludeWisdom, {
          preferredTags: ['fasting', 'consistency', 'gratitude'],
          sessionSeed,
        }),
      });
    }

    if (hijri.month === 12 && hijri.day >= 1 && hijri.day <= 9) {
      const arafah = hijri.day === 9;
      pushPrompt({
        id: arafah ? 'season:arafah' : `season:dhulhijjah:${hijri.day}`,
        kind: 'major_season',
        titleAr: arafah ? 'يوم عرفة — خير يوم طلعت عليه الشمس' : 'العشر الأوائل من ذي الحجة',
        titleEn: arafah ? 'Day of Arafah' : 'First Ten Days of Dhul-Hijjah',
        subtitleAr: arafah
          ? 'يُستحب صيامه لغير الحاج ويكفّر سنتين؛ أكثر اليوم من التهليل والتكبير والدعاء قبل الغروب.'
          : 'ما من أيام العمل الصالح فيها أحب إلى الله من هذه الأيام — أكثر من التكبير والذكر والصدقة.',
        subtitleEn: arafah
          ? 'Fasting today is recommended for non-pilgrims and expiates two years; fill the hours before Maghrib with Takbir, Dhikr, and Dua.'
          : 'No days are more beloved to Allah for righteous deeds — abound in Takbir, Quran, and charity.',
        evidenceAr: arafah ? 'صحيح مسلم (1162) — لغير الحاج' : 'صحيح البخاري (969)',
        evidenceEn: arafah ? 'Sahih Muslim (1162) — for non-pilgrims' : 'Sahih al-Bukhari (969)',
        moonSightingNoteAr: MOON_SIGHTING_NOTE_AR,
        moonSightingNoteEn: MOON_SIGHTING_NOTE_EN,
        actionTaskTitleAr: arafah ? 'صيام يوم عرفة والإكثار من الدعاء والتكبير' : 'التكبير والذكر في عشر ذي الحجة',
        actionTaskTitleEn: arafah ? 'Fast Day of Arafah & abundant Dua' : 'Dhul-Hijjah Takbir & righteous deeds',
        wisdom: selectWisdom('season', dateKey, 'dhulhijjah', excludeWisdom, {
          preferredTags: arafah ? ['dhul_hijjah', 'fasting', 'dhikr'] : ['dhul_hijjah', 'dhikr', 'high_resolve'],
          sessionSeed,
        }),
      });
    }

    if (hijri.month === 1 && hijri.day >= 8 && hijri.day <= 11) {
      pushPrompt({
        id: 'season:ashura',
        kind: 'major_season',
        titleAr: 'أيام عاشوراء في شهر المحرم',
        titleEn: 'Days of Ashura (Muharram)',
        subtitleAr: 'صيام عاشوراء يكفّر السنة الماضية، ويُستحب صيام تاسوعاء أو الحادي عشر معه.',
        subtitleEn: 'Fasting Ashura expiates the past year, with the Sunnah of pairing it with the 9th or 11th.',
        evidenceAr: 'صحيح مسلم (1162، 1134)',
        evidenceEn: 'Sahih Muslim (1162, 1134)',
        moonSightingNoteAr: MOON_SIGHTING_NOTE_AR,
        moonSightingNoteEn: MOON_SIGHTING_NOTE_EN,
        actionTaskTitleAr: 'صيام يوم عاشوراء وتاسوعاء',
        actionTaskTitleEn: 'Fast Ashura (Muharram)',
        wisdom: selectWisdom('season', dateKey, 'ashura', excludeWisdom, {
          preferredTags: ['fasting', 'gratitude', 'patience'],
          sessionSeed,
        }),
      });
    }
  }

  if (hijri && allowSunnahFasting && !isRamadanToday) {
    // White days (13–15), excluding prohibited Tashriq day 13 Dhul-Hijjah AND excluding prep on 12 Dhul-Hijjah
    const isWhiteDayPrep = hijri.day === 12 && !tomorrowFastingProhibited && !isRamadanTomorrow;
    const isWhiteDayActual = hijri.day >= 13 && hijri.day <= 15 && !todayFastingProhibited;
    if (isWhiteDayPrep || isWhiteDayActual) {
      const prep = isWhiteDayPrep;
      pushPrompt({
        id: `season:white-days:${hijri.month}:${hijri.day}`,
        kind: 'sunnah_fasting',
        titleAr: prep ? 'غدًا تبدأ الأيام البيض (13–15)' : 'الأيام البيض (13–15 هجري)',
        titleEn: prep ? 'White Days Start Tomorrow (13–15)' : 'The White Days (13–15 Hijri)',
        subtitleAr: prep
          ? 'تهيّأ لصيام ثلاثة أيام من الشهر الهجري؛ فإنها كصيام الدهر.'
          : 'اغتنم صيام الأيام البيض، فثلاثة أيام من كل شهر كصيام الدهر.',
        subtitleEn: prep
          ? 'Prepare your intention to fast the three White Days starting tomorrow.'
          : 'Fasting three days each Hijri month carries the reward of continuous fasting.',
        evidenceAr: 'سنن النسائي والترمذي — وصية النبي ﷺ بصيام ثلاثة أيام من كل شهر',
        evidenceEn: 'Sunan al-Nasa’i & al-Tirmidhi — Prophetic recommendation to fast 3 days each lunar month.',
        moonSightingNoteAr: MOON_SIGHTING_NOTE_AR,
        moonSightingNoteEn: MOON_SIGHTING_NOTE_EN,
        actionTaskTitleAr: 'صيام يوم من الأيام البيض',
        actionTaskTitleEn: 'Fast a White Day (Sunnah)',
        wisdom: selectWisdom('season', dateKey, 'white', excludeWisdom, {
          preferredTags: ['fasting', 'consistency'],
          sessionSeed,
        }),
      });
    }
  }

  if (weekday === 5 && allowFriday) {
    pushPrompt({
      id: 'season:friday',
      kind: 'friday',
      titleAr: 'سنن يوم الجمعة المبارك',
      titleEn: 'Blessed Friday Sunnahs',
      subtitleAr: 'اقرأ سورة الكهف، وأكثر من الصلاة على النبي ﷺ، وتحرّ ساعة الإجابة قبل المغرب.',
      subtitleEn: 'Recite Surah Al-Kahf, send abundant Salawat upon the Prophet ﷺ, and make Dua before Maghrib.',
      evidenceAr: 'متفق عليه في ساعة الإجابة، وسنن أبي داود في الإكثار من الصلاة على النبي ﷺ',
      evidenceEn: 'Agreed upon (hour of answered Dua) & Sunan Abi Dawud (abundant Salawat on Friday).',
      actionTaskTitleAr: 'قراءة سورة الكهف والصلاة على النبي ﷺ',
      actionTaskTitleEn: 'Recite Surah Al-Kahf & send Salawat',
      openQuranSurah: 18,
      wisdom: selectWisdom('season', dateKey, 'friday', excludeWisdom, {
        preferredTags: ['friday', 'quran', 'prayer'],
        sessionSeed,
      }),
    });
  }

  if (allowSunnahFasting) {
    if ((weekday === 1 || weekday === 4) && !todayFastingProhibited && !isRamadanToday) {
      const isMon = weekday === 1;
      pushPrompt({
        id: isMon ? 'season:monday' : 'season:thursday',
        kind: 'sunnah_fasting',
        titleAr: isMon ? 'يوم الإثنين — تُعرض فيه الأعمال' : 'يوم الخميس — تُعرض فيه الأعمال',
        titleEn: isMon ? 'Monday — Deeds Are Presented' : 'Thursday — Deeds Are Presented',
        subtitleAr: 'تُعرض الأعمال يوم الإثنين والخميس؛ اغتنم اليوم بالصيام إن تيسّر أو زيادة الطاعة والاستغفار.',
        subtitleEn: 'Deeds are presented on Mondays and Thursdays; enrich today with voluntary fasting if able, or extra devotion.',
        evidenceAr: 'سنن الترمذي (747) — «تُعرض الأعمال يوم الإثنين والخميس»',
        evidenceEn: 'Jami al-Tirmidhi (747) — "Deeds are presented on Monday and Thursday."',
        actionTaskTitleAr: isMon ? 'صيام أو طاعة يوم الإثنين' : 'صيام أو طاعة يوم الخميس',
        actionTaskTitleEn: isMon ? 'Monday Sunnah fast or extra devotion' : 'Thursday Sunnah fast or extra devotion',
        wisdom: selectWisdom('season', dateKey, isMon ? 'mon' : 'thu', excludeWisdom, {
          preferredTags: ['fasting', 'sincerity', 'consistency'],
          sessionSeed,
        }),
      });
    } else if ((weekday === 0 || weekday === 3) && !tomorrowFastingProhibited && !isRamadanTomorrow) {
      const forMon = weekday === 0;
      pushPrompt({
        id: forMon ? 'season:prep-monday' : 'season:prep-thursday',
        kind: 'sunnah_fasting',
        titleAr: forMon ? 'تذكير: غدًا الإثنين (صيام السنّة)' : 'تذكير: غدًا الخميس (صيام السنّة)',
        titleEn: forMon ? 'Reminder: Monday Sunnah Fast Tomorrow' : 'Reminder: Thursday Sunnah Fast Tomorrow',
        subtitleAr: 'إن رغبت في صيام الغد اقتداءً بالسنة فاعقد النية من الليلة وتهيّأ للسحور.',
        subtitleEn: 'If you wish to fast tomorrow following the Sunnah, set your intention tonight and prepare for Suhoor.',
        evidenceAr: 'سنن الترمذي (747)',
        evidenceEn: 'Jami al-Tirmidhi (747)',
        actionTaskTitleAr: forMon ? 'تجهيز نية وسحور صيام الإثنين' : 'تجهيز نية وسحور صيام الخميس',
        actionTaskTitleEn: forMon ? 'Prepare for Monday Sunnah fast' : 'Prepare for Thursday Sunnah fast',
        wisdom: selectWisdom('season', dateKey, forMon ? 'prepmon' : 'prepthu', excludeWisdom, {
          preferredTags: ['fasting', 'intention', 'night'],
          sessionSeed,
        }),
      });
    }
  }

  // بطاقتان هما ميزانية قسم المواسم، لكن صيام الإثنين والخميس (وتهيئته مساء اليوم
  // السابق) هو المواسم الوحيد الذي يُرسل منه إشعار، فلا يجوز أن يكون هو المُسقَط
  // حين يملأ موسم كبير والأيام البيض البطاقتين (مثل 22 مارس 2027: الإثنين 14 شوال).
  const SEASONAL_PROMPT_BUDGET = 2;
  const kept = rawPrompts.slice(0, SEASONAL_PROMPT_BUDGET);
  const NOTIFIED_SEASONAL_IDS = ['season:monday', 'season:thursday', 'season:prep-monday', 'season:prep-thursday'];
  for (const prompt of rawPrompts.slice(SEASONAL_PROMPT_BUDGET)) {
    if (NOTIFIED_SEASONAL_IDS.includes(prompt.id)) kept.push(prompt);
  }
  return kept;
}

/** Build the complete, offline, no-lightening Smart Motivational Coach snapshot. */
export function buildSmartMotivation(input: SmartMotivationInput): SmartMotivationSnapshot {
  const now = input.now ?? new Date();
  const dateKey = localDateKey(now);
  const tomorrowDateKey = shiftDayKey(now, 1);
  const enabled = suggestionsEnabled(input.coachSettings);
  const prefs = resolveCoachPreferences(input.coachSettings);
  const hijriOffsetDays = resolveHijriOffset(input.coachSettings);
  const excludeWisdom = input.wisdomExcludeIds ?? input.coachSettings?.wisdomHistory;
  const sessionSeed = input.sessionSeed;
  const wirds = (input.wirds ?? []) as WirdWithCoach[];

  const plan = buildSmartTodayPlan(input);
  const report = buildWeeklyReport(input);
  const patterns = analyzePatterns({
    goals: input.goals,
    wirds,
    courseCoach: input.courseCoach,
    dayRecords: input.dayRecords,
    achievementLog: input.achievementLog,
    coachSettings: input.coachSettings,
    now,
  });

  const activeDates = collectActiveDates({
    achievementLog: input.achievementLog,
    dayRecords: input.dayRecords,
    goals: input.goals,
    wirds,
    courseCoach: input.courseCoach,
    tasks: input.tasks,
  });
  const { currentStreak, doneToday, gapDays } = computeCurrentStreak(activeDates, now);

  // Combine recommended + deferred so NO step is hidden under "half load"
  const allTodayItems: SmartTodayItem[] = [...plan.recommended, ...plan.deferred];
  const behindItems = allTodayItems.filter((item) => item.reason === 'behind');
  const behindWirds = wirds.filter((w) => habitOn(w, input.coachSettings) && wirdPace(w, now).behind);

  // Count today's real user tasks, tomorrow's planned tasks, and today's completions
  const userTodayTasks = input.tasks.filter((t) => {
    const isUntouchedSeed = t.optional && DEFAULT_SEED_IDS.has(t.id) && !t.scheduledDate && !input.taskSchedules?.[t.id];
    if (isUntouchedSeed) return false;
    const schedDate = input.taskSchedules?.[t.id]?.confirmedDate ?? input.taskSchedules?.[t.id]?.initialDate ?? t.scheduledDate;
    if (schedDate) return schedDate === dateKey;
    return t.period === 'daily';
  });

  const tomorrowPlannedCount = input.tasks.filter((t) => {
    const schedDate = input.taskSchedules?.[t.id]?.confirmedDate ?? input.taskSchedules?.[t.id]?.initialDate ?? t.scheduledDate;
    return schedDate === tomorrowDateKey && !isTaskDone(t, now);
  }).length;

  const remainingTodayTaskIds = userTodayTasks
    .filter((t) => !isTaskDone(t, now) && !t.plan && !t.hifz && !t.id.startsWith('quran:'))
    .map((t) => t.id);

  const dayPlanStepsCount = Object.values(input.dayPlan?.activities ?? {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0,
  );
  const completedTodayLog = (input.achievementLog ?? []).filter((e) => e.date === dateKey).length;
  const completedTodayTasks = input.tasks.filter((t) => t.done && t.doneKey === dateKey).length;
  const completedTodayDaySteps = (input.dayRecords?.[dateKey]?.items ?? []).filter((i) => i.status === 'done').length;
  const completedTodayCount = Math.max(completedTodayLog, completedTodayTasks + completedTodayDaySteps);
  const pendingTodayCount = remainingTodayTaskIds.length + allTodayItems.length;

  // 0. Prayer-Anchored Daily Phase Checkpoint
  const rawDayPhase = detectDayPhase(now, input.prayers, completedTodayCount, pendingTodayCount);
  const dayPhase: DayPhaseCheck = {
    ...rawDayPhase,
    middayZeroProgress:
      enabled &&
      rawDayPhase.middayZeroProgress &&
      !isSuggestionSuppressed('midday:zero', input.coachSettings, dateKey, now),
  };

  const phaseTag = phaseToWisdomTag(dayPhase.phase);

  // 0b. Daily Planning Guard & Tomorrow 1-Min Prep
  const unplannedToday =
    enabled &&
    prefs.morningPlanning &&
    !isSuggestionSuppressed('planning:today', input.coachSettings, dateKey, now) &&
    userTodayTasks.length === 0 &&
    dayPlanStepsCount === 0 &&
    dayPhase.phase !== 'night';
  const eveningTomorrowPrep =
    enabled &&
    prefs.eveningClosure &&
    !isSuggestionSuppressed('planning:tomorrow', input.coachSettings, dateKey, now) &&
    dayPhase.phase === 'night';

  const planningGuard: DailyPlanningGuard = {
    unplannedToday,
    userTodayTasksCount: userTodayTasks.length,
    dayPlanStepsCount,
    eveningTomorrowPrep,
    tomorrowDateKey,
    tomorrowPlannedCount,
    remainingTodayTaskIds,
    wisdom: selectWisdom('planning', dateKey, eveningTomorrowPrep ? 'tomorrow' : 'today', excludeWisdom, {
      preferredTags: eveningTomorrowPrep
        ? ['night', 'time_value', 'tawakkul']
        : ['morning', 'intention', 'time_value'],
      sessionSeed,
    }),
  };

  // 2. Peak Productivity Window Discovery (computed early so overdue tasks can offer the nearest free prayer slot)
  const peakAr = patterns.peakWindowLabel;
  const bestSlot = plan.freeSlots[0];
  const peak: PeakTimeInsight = {
    hasEvidence: Boolean(peakAr),
    peakWindowLabelAr: peakAr,
    peakWindowLabelEn: peakAr ? (PEAK_WINDOW_EN[peakAr] ?? peakAr) : null,
    bestFreeSlotLabelAr: bestSlot?.label ?? null,
    bestFreeSlotStart: bestSlot?.startTime ?? null,
    bestFreeSlotMinutes: bestSlot?.freeMinutes ?? null,
    wisdom: selectWisdom('peak', dateKey, peakAr ?? 'default', excludeWisdom, {
      preferredTags: [phaseTag, 'time_value', 'morning'],
      sessionSeed,
    }),
  };

  // 0c. Chronic Procrastination / Overdue Tasks Detector
  const overdueTasks = enabled && prefs.taskReminders
    ? detectOverdueTasks(
        input.tasks,
        input.taskSchedules,
        now,
        peak.bestFreeSlotLabelAr,
        peak.bestFreeSlotStart,
        excludeWisdom,
        sessionSeed,
        phaseTag,
      )
        .filter((alert) => !isSuggestionSuppressed(`overdue:${alert.taskId}`, input.coachSettings, dateKey, now))
    : [];

  // 0d. Neglected Goals Detector (active goals idle for 5+ days)
  const neglectedGoals = enabled && prefs.taskReminders
    ? detectNeglectedGoals(input.goals, input.tasks, now, excludeWisdom, sessionSeed)
        .filter((alert) => !isSuggestionSuppressed(`neglected:${alert.goalId}`, input.coachSettings, dateKey, now))
    : [];

  // 0e. Evening Self-Reflection (Muhasabah) Guard
  const validReflectionDates = (input.reflections ?? [])
    .filter((r) => r.text && r.text.trim().length > 0 && r.date && DAY_RE.test(r.date.slice(0, 10)))
    .map((r) => r.date.slice(0, 10))
    .sort();
  const latestReflectionDate = validReflectionDates[validReflectionDates.length - 1] ?? null;
  const reflectedToday = latestReflectionDate === dateKey;
  const daysSinceLast = latestReflectionDate ? daysBetweenKeys(latestReflectionDate, dateKey) : null;
  const reflectionGuard: ReflectionGuard = {
    active:
      enabled &&
      prefs.eveningClosure &&
      !isSuggestionSuppressed('reflection:evening', input.coachSettings, dateKey, now) &&
      (dayPhase.phase === 'evening' || dayPhase.phase === 'night') &&
      !reflectedToday &&
      (daysSinceLast === null || daysSinceLast >= 2),
    daysSinceLast,
    reflectedToday,
    wisdom: selectWisdom('reflection', dateKey, String(daysSinceLast ?? 'none'), excludeWisdom, {
      preferredTags: ['muhasabah', phaseTag, 'sincerity'],
      sessionSeed,
    }),
  };

  // 1. Slacking Motivation (NO lightening ever — pure encouragement + immediate action)
  const behindCount = behindItems.length + (behindItems.length === 0 ? behindWirds.length : 0);
  const slackingActive =
    enabled &&
    (prefs.worshipReminders || prefs.taskReminders) &&
    !isSuggestionSuppressed('slacking:today', input.coachSettings, dateKey, now) &&
    (gapDays >= 2 || behindCount > 0);
  const primarySlackingItem = behindItems[0];
  const primarySlackingWird = !primarySlackingItem ? behindWirds[0] : undefined;
  const slackingTags: WisdomTag[] = gapDays >= 2
    ? ['comeback', 'patience', 'tawakkul', phaseTag]
    : (primarySlackingItem?.source === 'habit' || primarySlackingWird)
      ? ['dhikr', 'consistency', 'procrastination', phaseTag]
      : dayPhase.middayZeroProgress
        ? ['procrastination', 'midday', 'time_value']
        : ['procrastination', 'consistency', 'high_resolve', phaseTag];

  const slacking: SlackingAlert = {
    active: slackingActive,
    gapDays,
    behindCount,
    targetTitle: primarySlackingItem?.title ?? primarySlackingWird?.title,
    targetKind: primarySlackingItem
      ? (primarySlackingItem.source === 'habit'
        ? 'wird'
        : primarySlackingItem.source === 'goal'
          ? 'goal'
          : 'course')
      : primarySlackingWird
        ? 'wird'
        : undefined,
    targetId: primarySlackingItem?.stepId ?? primarySlackingWird?.id,
    targetGoalId: primarySlackingItem?.goalId,
    wisdom: selectWisdom('slacking', dateKey, primarySlackingItem?.stepId ?? String(gapDays), excludeWisdom, {
      preferredTags: slackingTags,
      sessionSeed,
    }),
  };

  // 3. Streak Protection Insight
  const nextPending = allTodayItems[0];
  const eveningUrgent =
    enabled &&
    prefs.eveningClosure &&
    !isSuggestionSuppressed('streak:evening', input.coachSettings, dateKey, now) &&
    currentStreak >= 2 &&
    !doneToday &&
    now.getHours() >= 15;
  const streak: StreakProtectionInsight = {
    currentStreak,
    doneToday,
    remainingTodayCount: allTodayItems.length,
    eveningUrgent,
    nextPendingTitle: nextPending?.title,
    nextPendingKind: nextPending
      ? (nextPending.source === 'habit' ? 'wird' : nextPending.source === 'goal' ? 'goal' : 'course')
      : undefined,
    nextPendingId: nextPending?.stepId,
    nextPendingGoalId: nextPending?.goalId,
    wisdom: selectWisdom('streak', dateKey, String(currentStreak), excludeWisdom, {
      preferredTags: eveningUrgent ? ['consistency', 'evening', 'patience'] : ['consistency', 'dhikr', phaseTag],
      sessionSeed,
    }),
  };

  // 4. Deadline Momentum Coach (push forward, never cut the goal)
  const deadlines: DeadlineMomentumNudge[] = [];
  for (const goal of input.goals) {
    if (!coachOn(goal, input.coachSettings) || !goal.targetDate) continue;
    const daysLeft = daysToGoal(goal.targetDate, now);
    if (daysLeft === null || daysLeft < 0 || daysLeft > 21) continue;
    const steps = goalSteps(goal);
    if (steps.length === 0) continue;
    const isStepDoneThisPeriod = (s: Goal['steps'] extends Array<infer T> | undefined ? T : never) =>
      s.period === 'custom'
        ? goalStepCompleted(s)
        : Boolean(s.done[goalPeriodKey(s.period, now, s.customDate)]);
    const doneNow = steps.filter(isStepDoneThisPeriod).length;
    const pct = Math.round((doneNow / steps.length) * 100);
    if (pct >= 100 && daysLeft > 3) continue;
    const nextStep = steps.find((s) => !isStepDoneThisPeriod(s));
    deadlines.push({
      goalId: goal.id,
      goalTitle: goal.title,
      daysLeft,
      completionPct: pct,
      nextStepId: nextStep?.id,
      nextStepTitle: nextStep?.title,
      wisdom: selectWisdom('deadline', dateKey, goal.id, excludeWisdom, {
        preferredTags: daysLeft <= 3 ? ['time_value', 'high_resolve', 'patience'] : ['high_resolve', 'consistency', phaseTag],
        sessionSeed,
      }),
    });
  }
  deadlines.sort((a, b) => a.daysLeft - b.daysLeft);

  // 5. Level-Up Offers ONLY (strictly excludes `lighten` and `lighten-target`)
  const levelUps: LevelUpOffer[] = [];
  for (const goal of input.goals) {
    if (!coachOn(goal, input.coachSettings)) continue;
    for (const s of suggestionsFor(goal, now, input.coachSettings)) {
      if (s.kind !== 'increase' || !s.stepId || !s.to) continue;
      const step = goalSteps(goal).find((x) => x.id === s.stepId);
      if (!step) continue;
      levelUps.push({
        id: `levelup:goal:${s.id}`,
        kind: 'goal-upgrade',
        titleAr: `رفع همّة خطوة «${step.title}»`,
        titleEn: `Level up "${step.title}"`,
        detailAr: `ثباتك ممتاز في «${goal.title}»؛ يمكنك ترقية هذه الخطوة إلى ${PERIOD_LABEL_AR[s.to]}.`,
        detailEn: `Strong consistency in "${goal.title}"; you can optionally upgrade this step to ${PERIOD_LABEL_EN[s.to]}.`,
        goal,
        stepId: s.stepId,
        nextPeriod: s.to,
        suggestionId: s.id,
        wisdom: selectWisdom('upgrade', dateKey, s.id, excludeWisdom, {
          preferredTags: ['high_resolve', 'knowledge', 'consistency'],
          sessionSeed,
        }),
      });
    }
  }
  for (const w of wirds) {
    if (!habitOn(w, input.coachSettings)) continue;
    for (const hs of habitSuggestions(w, now, input.coachSettings)) {
      if (hs.kind !== 'raise-target' || hs.target === undefined) continue;
      levelUps.push({
        id: `levelup:wird:${hs.id}`,
        kind: 'wird-upgrade',
        titleAr: `زيادة ورد «${w.title}»`,
        titleEn: `Raise Wird "${w.title}"`,
        detailAr: `التزامك متواصل على (${w.target})؛ يمكنك رفع الهدف التنظيمي اختياريًا إلى (${hs.target}).`,
        detailEn: `Steady consistency at ${w.target}; you can optionally raise your target to ${hs.target}.`,
        wird: w,
        nextTarget: hs.target,
        suggestionId: hs.id,
        wisdom: selectWisdom('upgrade', dateKey, hs.id, excludeWisdom, {
          preferredTags: ['high_resolve', 'dhikr', 'sincerity'],
          sessionSeed,
        }),
      });
    }
  }

  // 6. Single Top Focus Action Right Now
  let topFocus: TopFocusAction | null = null;
  if (plan.quran.overdueReviews > 0 || plan.quran.weakCount > 0) {
    topFocus = {
      title: plan.quran.overdueReviews > 0
        ? (plan.quran.topDueTaskId
          ? (input.tasks.find((t) => t.id === plan.quran.topDueTaskId)?.title ?? 'مراجعة المحفوظ المتأخر')
          : 'مراجعة المحفوظ المتأخر')
        : 'تثبيت مقاطع الحفظ',
      sourceLabelAr: 'القرآن والحفظ',
      sourceLabelEn: 'Quran & Hifz',
      reasonAr: 'الأولوية لتثبيت المحفوظ المتأخر قبل تراكمه',
      reasonEn: 'Priority: consolidate overdue memorization first',
      kind: 'quran',
      taskId: plan.quran.topDueTaskId,
    };
  } else if (overdueTasks[0]) {
    const od = overdueTasks[0];
    topFocus = {
      title: od.title,
      sourceLabelAr: od.sourceLabel ?? 'مهمة متأخرة',
      sourceLabelEn: od.sourceLabel ?? 'Overdue Task',
      reasonAr: od.daysOverdue === 1 ? 'مؤجّلة منذ الأمس — احسمها اليوم' : `مؤجّلة منذ ${od.daysOverdue} أيام — احسمها اليوم`,
      reasonEn: od.daysOverdue === 1 ? 'Overdue since yesterday — finish it today' : `Overdue by ${od.daysOverdue} days — resolve it today`,
      kind: 'course',
      taskId: od.taskId,
    };
  } else if (primarySlackingItem) {
    topFocus = {
      title: primarySlackingItem.title,
      sourceLabelAr: primarySlackingItem.goalTitle,
      sourceLabelEn: primarySlackingItem.goalTitle,
      reasonAr: 'تأخرت في الفترات الأخيرة — ابدأ بها لاستعادة الزخم',
      reasonEn: 'Slipped recently — start here to rebuild momentum',
      kind: primarySlackingItem.source === 'habit'
        ? 'wird'
        : primarySlackingItem.source === 'goal'
          ? 'goal'
          : 'course',
      item: primarySlackingItem,
      goalId: primarySlackingItem.goalId,
      stepId: primarySlackingItem.stepId,
      wirdId: primarySlackingItem.source === 'habit' ? primarySlackingItem.stepId : undefined,
      taskId: primarySlackingItem.source === 'course' ? primarySlackingItem.stepId : undefined,
    };
  } else if (deadlines[0]?.nextStepTitle) {
    const d = deadlines[0];
    topFocus = {
      title: d.nextStepTitle!,
      sourceLabelAr: d.goalTitle,
      sourceLabelEn: d.goalTitle,
      reasonAr: d.daysLeft === 0 ? 'موعد الهدف اليوم' : `بقي ${d.daysLeft} يوم على موعد الهدف`,
      reasonEn: d.daysLeft === 0 ? 'Goal target date is today' : `${d.daysLeft} days left until goal target date`,
      kind: 'goal',
      goalId: d.goalId,
      stepId: d.nextStepId,
    };
  } else if (allTodayItems[0]) {
    const first = allTodayItems[0];
    topFocus = {
      title: first.title,
      sourceLabelAr: first.goalTitle,
      sourceLabelEn: first.goalTitle === 'ورد'
        ? 'Wird'
        : first.goalTitle === 'مقرر الخطة'
          ? 'Daily Plan'
          : first.goalTitle,
      reasonAr: 'أقرب خطوة مستحقة اليوم',
      reasonEn: 'Next due step today',
      kind: first.source === 'habit' ? 'wird' : first.source === 'goal' ? 'goal' : 'course',
      item: first,
      goalId: first.goalId,
      stepId: first.stepId,
      wirdId: first.source === 'habit' ? first.stepId : undefined,
      taskId: first.source === 'course' ? first.stepId : undefined,
    };
  }

  // 7. Honest Weekly Review + 4-Pillar Weekly Balance
  const thisWeekDates = new Set<string>();
  const prevWeekDates = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    thisWeekDates.add(shiftDayKey(now, -i));
    prevWeekDates.add(shiftDayKey(now, -(i + 7)));
  }
  let thisWeekCount = 0;
  let prevWeekCount = 0;
  for (const entry of input.achievementLog ?? []) {
    if (thisWeekDates.has(entry.date)) thisWeekCount += 1;
    else if (prevWeekDates.has(entry.date)) prevWeekCount += 1;
  }
  if (thisWeekCount === 0 && prevWeekCount === 0) {
    for (const d of activeDates) {
      if (thisWeekDates.has(d)) thisWeekCount += 1;
      else if (prevWeekDates.has(d)) prevWeekCount += 1;
    }
  }
  const deltaPct = prevWeekCount > 0
    ? Math.round(((thisWeekCount - prevWeekCount) / prevWeekCount) * 100)
    : null;

  const ratedPillars = report.pillars.filter((p) => p.rate !== null);
  ratedPillars.sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
  const strongest = ratedPillars[0];
  const weakest = ratedPillars.length > 1 ? ratedPillars[ratedPillars.length - 1] : (
    strongest && (strongest.rate ?? 1) < 0.7 ? strongest : undefined
  );

  const balance = buildWeeklyBalance({
    achievementLog: input.achievementLog,
    dayRecords: input.dayRecords,
    goals: input.goals,
    wirds,
    reflections: input.reflections,
    tasks: input.tasks,
    now,
  });

  const weeklyTags: WisdomTag[] =
    thisWeekCount > prevWeekCount && prevWeekCount > 0
      ? ['gratitude', 'consistency', 'sincerity']
      : balance.neglectedAr
        ? ['muhasabah', 'consistency', 'patience']
        : ['muhasabah', 'gratitude', 'consistency'];

  const weekly: WeeklyMotivationalReview = {
    thisWeekCount,
    prevWeekCount,
    deltaPct,
    overallRatePct: report.overallRate === null ? null : Math.round(report.overallRate * 100),
    strongestLabelAr: strongest?.label ?? null,
    strongestLabelEn: strongest ? (PILLAR_EN[strongest.label] ?? strongest.label) : null,
    strongestRatePct: strongest?.rate != null ? Math.round(strongest.rate * 100) : null,
    focusNextLabelAr: weakest && weakest !== strongest ? weakest.label : (weakest && (weakest.rate ?? 1) < 0.7 ? weakest.label : null),
    focusNextLabelEn: weakest && weakest !== strongest
      ? (PILLAR_EN[weakest.label] ?? weakest.label)
      : (weakest && (weakest.rate ?? 1) < 0.7 ? (PILLAR_EN[weakest.label] ?? weakest.label) : null),
    focusNextRatePct: weakest?.rate != null ? Math.round(weakest.rate * 100) : null,
    balance,
    wisdom: selectWisdom('weekly', dateKey, 'review', excludeWisdom, {
      preferredTags: weeklyTags,
      sessionSeed,
    }),
  };

  // 8. Seasonal Sunnah Prompts (fiqh-guarded + offset-aware + response-aware)
  const seasons = detectSeasonalPrompts(now, {
    hijriOffsetDays,
    preferences: prefs,
    seasonalResponses: input.coachSettings?.seasonalResponses,
    wisdomHistory: excludeWisdom,
    sessionSeed,
  });

  // Calm-day contextual fallback wisdom tailored to Quran urgency, time-of-day, and completion state
  const calmDayWisdom = (plan.quran.overdueReviews > 0 || plan.quran.weakCount > 0)
    ? selectWisdom('streak', dateKey, 'quran-focus', excludeWisdom, {
        preferredTags: ['quran', 'consistency', phaseTag],
        sessionSeed,
      })
    : (dayPhase.phase === 'evening' || dayPhase.phase === 'night')
      ? selectWisdom('reflection', dateKey, 'evening-calm', excludeWisdom, {
          preferredTags: ['muhasabah', phaseTag, 'gratitude'],
          sessionSeed,
        })
      : (completedTodayCount > 0 && pendingTodayCount === 0)
        ? selectWisdom('weekly', dateKey, 'done-today', excludeWisdom, {
            preferredTags: ['gratitude', 'sincerity', phaseTag],
            sessionSeed,
          })
        : dayPhase.phase === 'morning'
          ? selectWisdom('planning', dateKey, 'morning-calm', excludeWisdom, {
              preferredTags: ['morning', 'intention', 'tawakkul'],
              sessionSeed,
            })
          : peak.wisdom;

  // Daily anchor wisdom reflects the user's highest-signal current reality
  const dailyWisdom = planningGuard.unplannedToday
    ? planningGuard.wisdom
    : overdueTasks.length > 0
      ? overdueTasks[0].wisdom
      : slacking.active
        ? slacking.wisdom
        : streak.eveningUrgent
          ? streak.wisdom
          : reflectionGuard.active
            ? reflectionGuard.wisdom
            : neglectedGoals.length > 0
              ? neglectedGoals[0].wisdom
              : deadlines.length > 0
                ? deadlines[0].wisdom
                : levelUps.length > 0
                  ? levelUps[0].wisdom
                  : seasons.length > 0
                    ? seasons[0].wisdom
                    : calmDayWisdom;

  return {
    enabled,
    dateKey,
    hijriOffsetDays,
    hijriDateAr: hijriDate(now, 'ar', hijriOffsetDays),
    hijriDateEn: hijriDate(now, 'en', hijriOffsetDays),
    showDailyWisdom: prefs.dailyWisdom,
    dayPhase,
    planningGuard,
    overdueTasks,
    neglectedGoals,
    reflectionGuard,
    slacking,
    peak,
    streak,
    deadlines,
    levelUps,
    topFocus,
    weekly,
    seasons,
    dailyWisdom,
  };
}

export type { DayPlan, DayRecords, MasteryStateRoot, MemorizationPassage, Task, TaskSchedule, CoachSettings };
