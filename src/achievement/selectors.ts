import type {State, Task, Wird} from '../app-state';
import type {QuranLearningState} from '../quran/types';
import type {MasteryStateRoot, MasteryPlan} from '../quran-mastery/types';
import type {ActiveBilQuranPlanState} from '../quran-mastery/bilquran-plans';
import {goalSteps, type Goal, type GoalStep} from '../goal-plan';
import {localDay} from '../quran-mastery/planning';
import {planProgress} from '../quran/learning';
import {isTaskDone} from '../task-periods';
import {normalizeWirds} from '../wird-periods';
import {addDaysKey, dayKey, daysBetweenInclusive, inRange, lastNDays, periodRange, weekdayOf, type PeriodId} from './dates';
import type {AchievementEntry} from './log';

/** يحوّل طابعًا زمنيًا إلى مفتاح يوم محلي YYYY-MM-DD بأمان. */
function toDayKey(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  return dayKey(parsed);
}

/** يحوّل مفتاح إنجاز خطوة الهدف إلى يوم فعلي؛ الشهري/السنوي يُنسب لنهاية الفترة أو لليوم إن كانت جارية. */
function goalStepDoneDate(step: Pick<GoalStep, 'period'>, key: string, today: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key;
  if (step.period === 'monthly' && /^\d{4}-\d{2}$/.test(key)) {
    const [year, month] = key.split('-').map(Number);
    if (!Number.isFinite(year) || month < 1 || month > 12) return null;
    const current = today.slice(0, 7);
    if (key > current) return null;
    if (key === current) return today;
    const lastDay = new Date(year, month, 0).getDate();
    return `${key}-${String(lastDay).padStart(2, '0')}`;
  }
  if (step.period === 'yearly' && /^\d{4}$/.test(key)) {
    const current = today.slice(0, 4);
    if (key > current) return null;
    return key === current ? today : `${key}-12-31`;
  }
  return null;
}

/** هل المهمة تخص هذا اليوم فعلًا (يومية أو مجدولة لتاريخ اليوم)؟ */
function isTodayScopedTask(task: Task, todayStr: string): boolean {
  return task.period === 'daily' || task.scheduledDate === todayStr;
}

// ألوان الحالة تتبع الإنجاز الفعلي مقابل المقرر. «لا بيانات» و«راحة» ليستا تقصيرًا.
export type Tone = 'good' | 'steady' | 'behind' | 'none';
export type Stat = {headline: string; detail: string; ratio?: number; tone: Tone; status: string};

export function toneOf(done: number, planned: number): Tone {
  if (planned <= 0) return 'none';
  const r = done / planned;
  return r >= 1 ? 'good' : r >= 0.8 ? 'steady' : 'behind'; // الأخضر فقط عند بلوغ المقرر كاملًا
}
export const statusOf = (tone: Tone): string => tone === 'good' ? 'بلغ المقرر' : tone === 'steady' ? 'قريب من المقرر' : tone === 'behind' ? 'متأخر عن المقرر' : 'لا مقرر أو لا سجل بعد';
export const ratioOf = (done: number, planned: number) => planned > 0 ? Math.min(1, done / planned) : undefined;

// ============ القرآن: تغطية الآيات بلا عدّ مزدوج ============
export type VerseState = 'started' | 'weak' | 'mastered';
type Evidence = {state: VerseState; at: string};
export type Coverage = {started: number; mastered: number; weak: number; undated: number};

function pick(a: Evidence | undefined, b: Evidence): Evidence {
  if (!a) return b;
  if (a.at && b.at && a.at !== b.at) return a.at > b.at ? a : b; // الأحدث تقييمًا يغلب
  if (!!a.at !== !!b.at) return a.at ? a : b;                     // المؤرّخ يغلب غير المؤرّخ
  const rank = {weak: 3, started: 2, mastered: 1} as const;       // عند التساوي: الأحوط
  return rank[a.state] >= rank[b.state] ? a : b;
}

/** اتحاد مفاتيح الآيات من المخزنين. الآية تُحسب مرة واحدة، والأحدث دليلًا هو المعتمد. */
export function verseCoverage(root: MasteryStateRoot | null | undefined, quran: Pick<QuranLearningState, 'passages'>): Coverage {
  const map = new Map<string, Evidence>();
  const put = (key: string, ev: Evidence) => map.set(key, pick(map.get(key), ev));
  if (root) {
    const started = new Set(root.sessions.map(s => s.passageId));
    for (const p of root.passages) {
      if (!started.has(p.id)) continue;
      const proj = root.projections.find(x => x.passageId === p.id);
      const state: VerseState = proj?.state === 'mastered' ? 'mastered' : proj?.state === 'needs_reinforcement' ? 'weak' : 'started';
      const at = proj?.updatedAt ?? '';
      for (const r of p.group && p.group.length ? p.group : [p.range]) for (let a = r.ayahStart; a <= r.ayahEnd; a++) put(`${r.surah}:${a}`, {state, at});
    }
  }
  for (const p of quran.passages) {
    if (p.contentType !== 'quran' || p.state === 'new' || p.surah == null || p.ayahStart == null || p.ayahEnd == null) continue;
    const state: VerseState = p.state === 'mastered' ? 'mastered' : p.state === 'needs_revision' ? 'weak' : 'started';
    for (let a = p.ayahStart; a <= p.ayahEnd; a++) put(`${p.surah}:${a}`, {state, at: p.lastReviewedAt ?? ''});
  }
  let mastered = 0, weak = 0, undated = 0;
  for (const ev of map.values()) { if (ev.state === 'mastered') mastered++; if (ev.state === 'weak') weak++; if (!ev.at) undated++; }
  return {started: map.size, mastered, weak, undated};
}

// ============ القرآن: الانتظام مع الخطة ============
export type DayKind = 'done' | 'partial' | 'missed' | 'pending' | 'off' | 'unknown' | 'future';
export type PlanDay = {date: string; kind: DayKind; verses: number; target: number; sched: boolean};
export type PlanWindow = {plan: MasteryPlan; days: PlanDay[]; assigned: number; full: number; noRecord: number; plannedVerses: number; doneVerses: number};

/** السجل غير كافٍ للحكم: توجد أيام مقررة بلا أي سجل على هذا الجهاز والمقرر لم يُبلغ بعد، فلا يُعدّ ذلك تقصيرًا مؤكدًا. */
export const insufficientRecords = (w: Pick<PlanWindow, 'noRecord' | 'full' | 'assigned' | 'doneVerses' | 'plannedVerses'>) =>
  w.noRecord > 0 && (w.full < w.assigned || w.doneVerses < w.plannedVerses);

/** آيات الحفظ الجديد المكتملة لكل يوم محلي ضمن خطة بعينها. */
export function versesByDay(root: MasteryStateRoot, plan: MasteryPlan): Map<string, Set<string>> {
  const zone = plan.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const own = new Set(root.passages.filter(p => p.planId === plan.id).map(p => p.id));
  const out = new Map<string, Set<string>>();
  for (const s of root.sessions) {
    if (s.purpose !== 'new' || s.completionReason !== 'completed' || !s.endedAt || !own.has(s.passageId)) continue;
    const day = localDay(new Date(s.endedAt), zone);
    const set = out.get(day) ?? new Set<string>();
    for (let a = s.range.ayahStart; a <= s.range.ayahEnd; a++) set.add(`${s.range.surah}:${a}`);
    out.set(day, set);
  }
  return out;
}

export function activeMasteryPlan(root: MasteryStateRoot | null | undefined): MasteryPlan | undefined {
  return root?.plans.filter(p => p.status === 'active').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export function planWindow(root: MasteryStateRoot, plan: MasteryPlan, period: PeriodId, now = new Date()): PlanWindow {
  const range = periodRange(period, now);
  const byDay = versesByDay(root, plan);
  const zone = plan.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const created = localDay(new Date(plan.createdAt), zone);
  const target = Math.max(1, plan.dailyTargetVerses);
  const weekdays = plan.weekdays?.length ? plan.weekdays : [0, 1, 2, 3, 4, 5, 6];
  const days: PlanDay[] = daysBetweenInclusive(range.start, range.end).map(date => {
    const verses = byDay.get(date)?.size ?? 0;
    let kind: DayKind;
    if (date > range.today) kind = 'future';
    else if (date < created) kind = 'unknown';
    else if (!weekdays.includes(weekdayOf(date))) kind = verses > 0 ? 'done' : 'off';
    else if (verses >= target) kind = 'done';
    else if (verses > 0) kind = 'partial';
    else kind = date === range.today ? 'pending' : 'missed';
    return {date, kind, verses, target, sched: weekdays.includes(weekdayOf(date))};
  });
  const assignedDays = days.filter(d => ['done', 'partial', 'missed', 'pending'].includes(d.kind) && weekdays.includes(weekdayOf(d.date)));
  // المقرر حتى اليوم: أيام مقررة مضت، واليوم نفسه فقط إن بدأ أو اكتمل.
  const counted = assignedDays.filter(d => d.kind !== 'pending');
  return {
    plan, days,
    assigned: counted.length,
    full: counted.filter(d => d.kind === 'done').length,
    noRecord: counted.filter(d => d.kind === 'missed').length,
    plannedVerses: counted.length * target,
    doneVerses: counted.reduce((n, d) => n + d.verses, 0),
  };
}

export function readingIn(quran: Pick<QuranLearningState, 'history'>, range: {start: string; end: string}) {
  const keys = new Set<string>();
  let sessions = 0;
  for (const h of quran.history) {
    const day = toDayKey(h.readAt);
    if (!inRange(day, range)) continue;
    sessions++;
    for (let a = h.ayahStart; a <= h.ayahEnd; a++) keys.add(`${h.surah}:${a}`);
  }
  // السجل محدود بآخر ٥٠٠ جلسة: إن كان أقدم عنصر فيه داخل المدى فقد تكون هناك جلسات أقدم محذوفة.
  const oldest = quran.history.length ? toDayKey(quran.history[quran.history.length - 1].readAt) : '';
  const truncated = quran.history.length >= 500 && oldest >= range.start;
  return {sessions, verses: keys.size, truncated};
}

export function mushafReadingSummary(
  quran: Pick<QuranLearningState, 'readingPosition' | 'history'>,
  log: AchievementEntry[] | undefined,
  range: {start: string; end: string},
  khatmahMaxPage = 0,
) {
  const pageLogs = (log ?? []).filter(e => e.kind === 'quran_page' && inRange(e.date, range));
  const pagesInPeriod = new Set(pageLogs.map(e => `${e.date}:${e.refId}`)).size;
  const activeDays = new Set<string>(pageLogs.map(e => e.date));
  for (const h of quran.history) {
    const day = toDayKey(h.readAt);
    if (inRange(day, range)) activeDays.add(day);
  }
  const currentPage = quran.readingPosition?.page ?? 0;
  const posDay = quran.readingPosition?.updatedAt ? toDayKey(quran.readingPosition.updatedAt) : undefined;
  if (posDay && inRange(posDay, range) && currentPage > 1) activeDays.add(posDay);
  const rawBest = Math.min(604, Math.max(0, khatmahMaxPage, currentPage));
  // الصفحة 1 الافتراضية قبل أي قراءة لا تُعدّ تقدّم ختمة فعلي
  const hasRealProgress = rawBest > 1 || pagesInPeriod > 0 || activeDays.size > 0;
  const bestPage = hasRealProgress ? rawBest : 0;
  return {
    pagesInPeriod,
    activeDays: activeDays.size,
    currentPage: hasRealProgress ? currentPage : 0,
    khatmahPage: bestPage,
    khatmahRatio: bestPage > 0 ? bestPage / 604 : undefined,
  };
}

export function logDays(log: AchievementEntry[] | undefined, kind: AchievementEntry['kind'], range: {start: string; end: string}, refId?: string) {
  return new Set((log ?? []).filter(e => e.kind === kind && inRange(e.date, range) && (refId === undefined || e.refId === refId)).map(e => e.date));
}
export const firstLogDate = (log: AchievementEntry[] | undefined, kind: AchievementEntry['kind']) =>
  (log ?? []).filter(e => e.kind === kind).map(e => e.date).sort()[0];

export function adhkarEntriesIn(log: AchievementEntry[] | undefined, range: {start: string; end: string}) {
  const mine = (log ?? []).filter(e => e.kind === 'adhkar_category' && inRange(e.date, range));
  const days = new Set(mine.map(e => e.date));
  const categories = [...new Set(mine.map(e => e.label).filter((x): x is string => Boolean(x)))];
  return {count: mine.length, days, categories};
}

export function bilQuranSummary(plan: ActiveBilQuranPlanState | null, totalSteps: number, log: AchievementEntry[] | undefined, range: {start: string; end: string}) {
  if (!plan) return null;
  const mine = (log ?? []).filter(e => e.kind === 'bilquran_step' && inRange(e.date, range) && (e.refId === plan.planId || e.refId.startsWith(`${plan.planId}#`)));
  // حدث لكل مقرر فعلي مع تاريخه؛ الأيام المسجلة تُعدّ مرة واحدة لكل يوم، والمقررات المنجزة تأتي من حالة الخطة لا من السجل فلا يتضاعف الائتمان.
  return {planId: plan.planId, done: new Set(plan.completedIndices).size, total: totalSteps, daysLogged: new Set(mine.map(e => e.date)).size, stepsLogged: new Set(mine.map(e => e.refId)).size};
}

// ============ السنة ============
export function sunnahStats(quran: QuranLearningState, range: {start: string; end: string}) {
  const hadith = quran.passages.filter(p => p.contentType === 'hadith');
  const ids = new Set(hadith.map(p => p.id));
  const plans = quran.plans.filter(p => p.contentType === 'hadith' && p.status === 'active').map(p => ({plan: p, progress: planProgress(p, quran.passages)}));
  const reviewedPassed = quran.revisionEvents.filter(e => ids.has(e.passageId) && e.outcome === 'passed' && inRange(toDayKey(e.reviewedAt), range)).length;
  const days = new Set(quran.activityLog.filter(e => (e.kind === 'hadith_reading' || e.kind === 'hadith_memorization') && inRange(e.date, range)).map(e => e.date));
  return {total: hadith.length, mastered: hadith.filter(p => p.state === 'mastered').length, started: hadith.filter(p => p.state !== 'new').length, plans, reviewedPassed, routineDays: days.size};
}

// ============ الأهداف ============
export function goalStats(goals: Goal[], period: PeriodId, now = new Date()) {
  const range = periodRange(period, now);
  const days = daysBetweenInclusive(range.start, range.end).filter(d => d <= range.today);
  let planned = 0, done = 0;
  for (const goal of goals) {
    const from = goal.createdAt ?? '0000-00-00', to = goal.targetDate ?? '9999-99-99';
    for (const step of goalSteps(goal)) {
      if (step.period === 'daily') {
        for (const d of days) if (d >= from && d <= to) { planned++; if (step.done[d]) done++; }
      } else if (step.period === 'custom') {
        if (step.customDate && inRange(step.customDate, range) && step.customDate <= range.today) { planned++; if (Object.values(step.done).some(Boolean)) done++; }
      } else {
        // أسبوعية/شهرية/سنوية: تُعدّ الفترات التي تنتهي ضمن المدى أو تبدأ فيه وقد بدأت فعلًا.
        const keys = new Set<string>();
        for (const d of days) keys.add(step.period === 'weekly' ? addDaysKey(d, -((new Date(`${d}T12:00:00`).getDay() + 1) % 7)) : step.period === 'monthly' ? d.slice(0, 7) : d.slice(0, 4));
        for (const k of keys) { planned++; if (step.done[k]) done++; }
      }
    }
  }
  return {planned, done};
}

// ============ الصلاة ============
export function prayerStats(records: State['dayRecords'], period: PeriodId, now = new Date()) {
  const range = periodRange(period, now);
  let ontime = 0, late = 0, excused = 0, missed = 0, days = 0;
  for (const d of daysBetweenInclusive(range.start, range.end)) {
    if (d > range.today) break;
    days++;
    for (const v of Object.values(records?.[d]?.prayers ?? {})) { if (v === 'ontime') ontime++; else if (v === 'late') late++; else if (v === 'excused') excused++; else missed++; }
  }
  const recorded = ontime + late + excused + missed;
  const accountable = ontime + late + missed; // المعذور بعذر شرعي لا يُخصم من نسبة الالتزام
  return {ontime, late, excused, missed, recorded, accountable, expected: days * 5, unknown: Math.max(0, days * 5 - recorded)};
}

// ============ متابعة اليوم (أنشطة اليوم المجدولة) ============
export function dayItemsStats(records: State['dayRecords'], period: PeriodId, now = new Date()) {
  const range = periodRange(period, now);
  let done = 0, deferred = 0, pending = 0, total = 0;
  const activeDays = new Set<string>();
  for (const d of daysBetweenInclusive(range.start, range.end)) {
    if (d > range.today) break;
    const items = records?.[d]?.items ?? [];
    for (const item of items) {
      total++;
      if (item.status === 'done') { done++; activeDays.add(d); }
      else if (item.status === 'deferred') deferred++;
      else pending++;
    }
  }
  return {done, deferred, pending, total, activeDays};
}

// ============ المراجعة اليومية («حاسب نفسك») ============
export function reflectionStats(
  reflections: State['reflections'],
  records: State['dayRecords'],
  _log: AchievementEntry[] | undefined,
  period: PeriodId,
  now = new Date(),
) {
  const range = periodRange(period, now);
  const days = new Set<string>();
  let count = 0;
  let latestText: string | undefined;
  let latestDate = '';
  for (const r of reflections ?? []) {
    const d = toDayKey(r.date);
    if (!inRange(d, range)) continue;
    count++;
    days.add(d);
    if (d >= latestDate) { latestDate = d; latestText = r.text; }
  }
  for (const d of daysBetweenInclusive(range.start, range.end)) {
    if (d > range.today) break;
    const rev = records?.[d]?.review;
    if (rev && (rev.gratitude.trim() || rev.improvement.trim())) {
      count++;
      days.add(d);
      if (d >= latestDate) { latestDate = d; latestText = rev.gratitude.trim() || rev.improvement.trim(); }
    }
  }
  return {count, days, latestText};
}

// ============ المهام والأوراد: دمج الحالة الحية (المضبوطة بالفترة) + السجل المؤرّخ + متابعة اليوم ============
export function taskStats(tasks: Task[], now = new Date()) {
  const counted = tasks;
  return {done: counted.filter(t => isTaskDone(t, now)).length, total: counted.length};
}
export function wirdStats(wirds: Wird[], now = new Date()) {
  const current = normalizeWirds(wirds, now);
  return {complete: current.filter(w => w.target > 0 && w.count >= w.target).length, total: current.length};
}

export function historicalTaskStats(
  tasks: Task[],
  wirds: Wird[],
  log: AchievementEntry[] | undefined,
  records: State['dayRecords'],
  period: PeriodId,
  now = new Date(),
) {
  const range = periodRange(period, now);
  const today = range.today;
  const normalizedWirds = normalizeWirds(wirds, now);
  const todayScopedTasks = tasks.filter(t => isTodayScopedTask(t, today));
  const todayDone = todayScopedTasks.filter(t => isTaskDone(t, now)).length;
  const todayTotal = todayScopedTasks.length;

  const dailyWirds = normalizedWirds.filter(w => w.period === 'daily');
  const dailyWirdsComplete = dailyWirds.filter(w => w.target > 0 && w.count >= w.target).length;

  const live = taskStats(tasks, now);
  const liveWirds = wirdStats(normalizedWirds, now);
  const taskLogs = (log ?? []).filter(e => e.kind === 'task_complete' && inRange(e.date, range));
  const wirdLogs = (log ?? []).filter(e => e.kind === 'wird_complete' && inRange(e.date, range));
  const dayItems = dayItemsStats(records, period, now);

  // تجنب العدّ المزدوج بين المهام اليومية الحية وسجل اليوم، دون احتساب مهام أسبوعية/شهرية قديمة كيومٍ جديد
  const loggedTaskIdsToday = new Set(taskLogs.filter(e => e.date === today).map(e => e.refId));
  const liveTodayUnlogged = inRange(today, range)
    ? todayScopedTasks.filter(t => isTaskDone(t, now) && !loggedTaskIdsToday.has(t.id)).length
    : 0;
  const historicalTasksDone = taskLogs.length + liveTodayUnlogged;

  const loggedWirdIdsToday = new Set(wirdLogs.filter(e => e.date === today).map(e => e.refId));
  const liveWirdsUnlogged = inRange(today, range)
    ? dailyWirds.filter(w => w.target > 0 && w.count >= w.target && !loggedWirdIdsToday.has(w.id)).length
    : 0;
  const historicalWirdsDone = wirdLogs.length + liveWirdsUnlogged;

  // أنشطة متابعة اليوم التي ليست نسخًا من مهام الأجندة (extra:...)
  let standaloneDayItemsDone = 0;
  let standaloneDayItemsTotal = 0;
  const standaloneActiveDays = new Set<string>();
  for (const d of daysBetweenInclusive(range.start, range.end)) {
    if (d > today) break;
    for (const item of records?.[d]?.items ?? []) {
      if (item.id.startsWith('extra:')) continue;
      standaloneDayItemsTotal++;
      if (item.status === 'done') {
        standaloneDayItemsDone++;
        standaloneActiveDays.add(d);
      }
    }
  }

  const activeDays = new Set<string>([...dayItems.activeDays, ...standaloneActiveDays]);
  for (const e of taskLogs) activeDays.add(e.date);
  for (const e of wirdLogs) activeDays.add(e.date);
  if (todayDone > 0 || dailyWirdsComplete > 0) activeDays.add(today);

  return {
    todayDone,
    todayTotal,
    dailyWirdsComplete,
    dailyWirdsTotal: dailyWirds.length,
    liveDone: live.done,
    liveTotal: live.total,
    liveWirdsComplete: liveWirds.complete,
    liveWirdsTotal: liveWirds.total,
    historicalTasksDone,
    historicalWirdsDone,
    dayItemsDone: standaloneDayItemsDone,
    dayItemsTotal: standaloneDayItemsTotal,
    allDayItemsDone: dayItems.done,
    allDayItemsTotal: dayItems.total,
    activeDays,
    totalCompleted: historicalTasksDone + standaloneDayItemsDone + historicalWirdsDone,
  };
}

// ============ أيام الحضور الحقيقية لكل مجال (للشريط المرئي والاستمرارية) ============
export type DomainKey = 'quran' | 'sunnah' | 'goals' | 'adhkar' | 'prayer' | 'tasks' | 'reflect';

export function domainActiveDays(
  state: State,
  root: MasteryStateRoot | null | undefined,
  now = new Date(),
): Record<DomainKey, Set<string>> {
  const today = dayKey(now);
  const log = state.achievementLog ?? [];
  const q = state.quran;
  const normalizedWirds = normalizeWirds(state.wirds, now);

  const quranDays = new Set<string>();
  if (root) {
    for (const s of root.sessions) {
      if (s.completionReason === 'completed' && s.endedAt) quranDays.add(toDayKey(s.endedAt));
    }
  }
  for (const e of log) {
    if (e.kind === 'bilquran_step' || e.kind === 'quran_page') quranDays.add(e.date);
  }
  for (const h of q.history) quranDays.add(toDayKey(h.readAt));
  if (q.readingPosition?.updatedAt && (q.readingPosition.page ?? 0) > 1) quranDays.add(toDayKey(q.readingPosition.updatedAt));
  for (const a of q.activityLog) {
    if (a.kind === 'quran_reading' || a.kind === 'quran_memorization' || a.kind === 'quran_revision') quranDays.add(a.date);
  }

  const sunnahDays = new Set<string>();
  const hadithIds = new Set(q.passages.filter(p => p.contentType === 'hadith').map(p => p.id));
  for (const a of q.activityLog) {
    if (a.kind === 'hadith_reading' || a.kind === 'hadith_memorization') sunnahDays.add(a.date);
  }
  for (const r of q.revisionEvents) {
    if (hadithIds.has(r.passageId) && r.outcome === 'passed') sunnahDays.add(toDayKey(r.reviewedAt));
  }

  const goalDays = new Set<string>();
  for (const goal of state.goals) {
    for (const step of goalSteps(goal)) {
      for (const [k, v] of Object.entries(step.done)) {
        if (!v) continue;
        const date = goalStepDoneDate(step, k, today);
        if (date) goalDays.add(date);
        else if (step.period === 'custom' && step.customDate && /^\d{4}-\d{2}-\d{2}$/.test(step.customDate)) goalDays.add(step.customDate);
      }
    }
  }

  const adhkarDays = new Set<string>();
  for (const e of log) if (e.kind === 'adhkar_category') adhkarDays.add(e.date);

  const prayerDays = new Set<string>();
  for (const [d, rec] of Object.entries(state.dayRecords ?? {})) {
    const vals = Object.values(rec?.prayers ?? {});
    if (vals.some(v => v === 'ontime' || v === 'late' || v === 'excused')) prayerDays.add(d);
  }

  const taskDays = new Set<string>();
  for (const e of log) if (e.kind === 'task_complete' || e.kind === 'wird_complete' || e.kind === 'day_item_complete') taskDays.add(e.date);
  for (const [d, rec] of Object.entries(state.dayRecords ?? {})) {
    if ((rec?.items ?? []).some(i => i.status === 'done')) taskDays.add(d);
  }
  if (
    state.tasks.some(t => isTodayScopedTask(t, today) && isTaskDone(t, now)) ||
    normalizedWirds.some(w => w.period === 'daily' && w.target > 0 && w.count >= w.target)
  ) {
    taskDays.add(today);
  }

  const reflectDays = new Set<string>();
  for (const r of state.reflections ?? []) reflectDays.add(toDayKey(r.date));
  for (const [d, rec] of Object.entries(state.dayRecords ?? {})) {
    if (rec?.review && (rec.review.gratitude.trim() || rec.review.improvement.trim())) reflectDays.add(d);
  }

  return {
    quran: quranDays,
    sunnah: sunnahDays,
    goals: goalDays,
    adhkar: adhkarDays,
    prayer: prayerDays,
    tasks: taskDays,
    reflect: reflectDays,
  };
}

export type PresenceCell = {date: string; state: 'done' | 'empty' | 'today' | 'future'};

export function attendanceStripFor(activeDays: Set<string>, period: PeriodId, now = new Date()): {cells: PresenceCell[]; activeCount: number; elapsedCount: number} {
  const today = dayKey(now);
  const dates = period === 'today' ? lastNDays(7, now) : daysBetweenInclusive(periodRange(period, now).start, periodRange(period, now).end);
  let activeCount = 0;
  let elapsedCount = 0;
  const cells: PresenceCell[] = dates.map(date => {
    if (date > today) return {date, state: 'future'};
    elapsedCount++;
    if (activeDays.has(date)) {
      activeCount++;
      return {date, state: 'done'};
    }
    return {date, state: date === today ? 'today' : 'empty'};
  });
  return {cells, activeCount, elapsedCount};
}

// ============ سجل الإنجازات الأخيرة (تغذية واقعية مرتبة زمنيًا) ============
export type ActivityFeedItem = {
  id: string;
  date: string;
  sortKey: string;
  domain: DomainKey;
  title: string;
  meta: string;
};

export function buildActivityFeed(
  state: State,
  root: MasteryStateRoot | null | undefined,
  range: {start: string; end: string},
  now = new Date(),
  limit = 24,
): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];
  const seen = new Set<string>();
  const push = (item: ActivityFeedItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  // 1. سجل الإنجاز المؤرّخ (أذكار، أوراد، مهام، صفحات مصحف، حفظ)
  const quranPagesByDay = new Map<string, {pages: Set<string>; latestAt: string}>();
  for (const e of state.achievementLog ?? []) {
    if (!inRange(e.date, range)) continue;
    if (e.kind === 'quran_page') {
      const bucket = quranPagesByDay.get(e.date) ?? {pages: new Set<string>(), latestAt: e.at};
      bucket.pages.add(e.refId);
      if (e.at > bucket.latestAt) bucket.latestAt = e.at;
      quranPagesByDay.set(e.date, bucket);
      continue;
    }
    if (e.kind === 'adhkar_category') {
      push({id: e.id, date: e.date, sortKey: e.at, domain: 'adhkar', title: e.label ? `أتممت ${e.label}` : 'أتممت ورد الأذكار', meta: 'الأذكار'});
    } else if (e.kind === 'wird_complete') {
      push({id: e.id, date: e.date, sortKey: e.at, domain: 'tasks', title: e.label ? `أتممت ورد: ${e.label}` : 'أتممت وردًا يوميًا', meta: 'الأوراد'});
    } else if (e.kind === 'task_complete') {
      push({id: e.id, date: e.date, sortKey: e.at, domain: 'tasks', title: e.label ? `أنجزت: ${e.label}` : 'أنجزت مهمة من الأجندة', meta: 'الأجندة'});
    } else if (e.kind === 'bilquran_step') {
      push({id: e.id, date: e.date, sortKey: e.at, domain: 'quran', title: e.label ? `أتممت المقرر رقم ${e.label} في خطة الحفظ` : 'أتممت مقررًا في خطة الحفظ', meta: 'القرآن'});
    }
  }
  for (const [d, info] of quranPagesByDay) {
    const count = info.pages.size;
    push({
      id: `quran_pages:${d}`,
      date: d,
      sortKey: info.latestAt,
      domain: 'quran',
      title: count === 1 ? `قرأت صفحة ${[...info.pages][0]} من المصحف` : `قرأت ${count} صفحات من المصحف`,
      meta: 'المصحف الشريف',
    });
  }

  // 2. الصلوات ومتابعة اليوم والمراجعة اليومية من dayRecords
  for (const [d, rec] of Object.entries(state.dayRecords ?? {})) {
    if (!inRange(d, range) || !rec) continue;
    const prayers = Object.values(rec.prayers ?? {});
    const ontime = prayers.filter(p => p === 'ontime').length;
    const excused = prayers.filter(p => p === 'excused').length;
    const totalLogged = prayers.length;
    if (totalLogged > 0) {
      push({
        id: `prayers:${d}`,
        date: d,
        sortKey: rec.savedAt || `${d}T20:00:00Z`,
        domain: 'prayer',
        title:
          ontime === 5
            ? 'أدّيت الصلوات الخمس في وقتها'
            : ontime > 0
              ? `صلّيت ${ontime} من ${totalLogged} صلوات مسجلة في وقتها`
              : excused === totalLogged
                ? `سجّلت ${excused} صلوات بعذر معتبر`
                : `سجّلت ${totalLogged} صلوات`,
        meta: 'الصلاة',
      });
    }
    const doneDayItems = (rec.items ?? []).filter(i => i.status === 'done' && !i.id.startsWith('extra:'));
    if (doneDayItems.length > 0 && doneDayItems.length <= 3) {
      for (const item of doneDayItems) {
        push({
          id: `dayitem:${d}:${item.id}`,
          date: d,
          sortKey: rec.savedAt || `${d}T18:00:00Z`,
          domain: 'tasks',
          title: `أنجزت: ${item.title}`,
          meta: 'متابعة اليوم',
        });
      }
    } else if (doneDayItems.length > 3) {
      push({
        id: `dayitems:${d}`,
        date: d,
        sortKey: rec.savedAt || `${d}T18:00:00Z`,
        domain: 'tasks',
        title: `أنجزت ${doneDayItems.length} أنشطة من خطة يومك`,
        meta: 'متابعة اليوم',
      });
    }
    if (rec.review && (rec.review.gratitude.trim() || rec.review.improvement.trim())) {
      push({
        id: `dayreview:${d}`,
        date: d,
        sortKey: rec.review.savedAt || `${d}T21:30:00Z`,
        domain: 'reflect',
        title: 'أتممت المراجعة اليومية لمحاسبة النفس',
        meta: 'حاسب نفسك',
      });
    }
  }

  // 3. المهام والأوراد اليومية الحية المكتملة اليوم فقط (إن لم تُسجّل في achievementLog بعد)
  const todayStr = dayKey(now);
  if (inRange(todayStr, range)) {
    for (const task of state.tasks) {
      if (!isTodayScopedTask(task, todayStr) || !isTaskDone(task, now)) continue;
      const logId = `task_complete:${task.id}:${todayStr}`;
      if (!seen.has(logId)) {
        push({id: logId, date: todayStr, sortKey: `${todayStr}T12:00:00Z`, domain: 'tasks', title: `أنجزت: ${task.title}`, meta: 'الأجندة'});
      }
    }
    for (const wird of normalizeWirds(state.wirds, now)) {
      if (wird.period !== 'daily' || wird.target <= 0 || wird.count < wird.target) continue;
      const logId = `wird_complete:${wird.id}:${todayStr}`;
      if (!seen.has(logId)) {
        push({id: logId, date: todayStr, sortKey: `${todayStr}T12:30:00Z`, domain: 'tasks', title: `أتممت ورد: ${wird.title}`, meta: 'الأوراد'});
      }
    }
  }

  // 4. المراجعات المحفوظة في «حاسب نفسك»
  for (const r of state.reflections ?? []) {
    const d = toDayKey(r.date);
    if (!inRange(d, range)) continue;
    const excerpt = r.text.trim().slice(0, 52);
    push({
      id: `refl:${r.id}`,
      date: d,
      sortKey: `${d}T21:00:00Z`,
      domain: 'reflect',
      title: excerpt ? `مراجعة: «${excerpt}${r.text.trim().length > 52 ? '…' : ''}»` : 'دوّنت مراجعة يومية',
      meta: 'حاسب نفسك',
    });
  }

  // 5. جلسات الحفظ في مصحف الإتقان
  if (root) {
    const masteryByDay = new Map<string, {verses: number; latestAt: string}>();
    for (const s of root.sessions) {
      if (s.completionReason !== 'completed' || !s.endedAt) continue;
      const d = toDayKey(s.endedAt);
      if (!inRange(d, range)) continue;
      const count = Math.max(1, s.range.ayahEnd - s.range.ayahStart + 1);
      const b = masteryByDay.get(d) ?? {verses: 0, latestAt: s.endedAt};
      b.verses += count;
      if (s.endedAt > b.latestAt) b.latestAt = s.endedAt;
      masteryByDay.set(d, b);
    }
    for (const [d, info] of masteryByDay) {
      push({
        id: `mastery:${d}`,
        date: d,
        sortKey: info.latestAt,
        domain: 'quran',
        title: `أتممت جلسة حفظ ومراجعة (${info.verses} آية)`,
        meta: 'الحفظ والإتقان',
      });
    }
  }

  // 6. خطوات الأهداف المكتملة ضمن المدى
  for (const goal of state.goals) {
    for (const step of goalSteps(goal)) {
      for (const [k, done] of Object.entries(step.done)) {
        if (!done) continue;
        const date = goalStepDoneDate(step, k, todayStr);
        if (!date || !inRange(date, range)) continue;
        push({
          id: `goalstep:${goal.id}:${step.id}:${k}`,
          date,
          sortKey: `${date}T16:00:00Z`,
          domain: 'goals',
          title: `أنجزت خطوة: ${step.title}`,
          meta: goal.title,
        });
      }
    }
  }

  // 7. مراجعات السنة الناجحة
  const hadithIds = new Set(state.quran.passages.filter(p => p.contentType === 'hadith').map(p => p.id));
  const hadithByDay = new Map<string, {count: number; latestAt: string}>();
  for (const ev of state.quran.revisionEvents) {
    if (!hadithIds.has(ev.passageId) || ev.outcome !== 'passed') continue;
    const d = toDayKey(ev.reviewedAt);
    if (!inRange(d, range)) continue;
    const b = hadithByDay.get(d) ?? {count: 0, latestAt: ev.reviewedAt};
    b.count++;
    if (ev.reviewedAt > b.latestAt) b.latestAt = ev.reviewedAt;
    hadithByDay.set(d, b);
  }
  for (const [d, info] of hadithByDay) {
    push({
      id: `hadith:${d}`,
      date: d,
      sortKey: info.latestAt,
      domain: 'sunnah',
      title: info.count === 1 ? 'راجعت حديثًا بنجاح' : `راجعت ${info.count} أحاديث بنجاح`,
      meta: 'السنة النبوية',
    });
  }

  return items.sort((a, b) => b.date.localeCompare(a.date) || b.sortKey.localeCompare(a.sortKey)).slice(0, limit);
}
