import type {Period, Task, TaskSchedule, Wird} from '../../app-state';
import {isTaskDone} from '../../task-periods';
import type {Goal, GoalPeriod, GoalStep} from '../../goal-plan';
import {goalStepCompletedOn, goalStepDueDate, goalStepOccurrence, goalSteps, isGoalDateInRange} from '../../goal-plan';
import type {DayPlan} from '../../DayPlanner';
import type {DayRecords} from '../../day-tracking';
import {activitySchedule, slotClockTime} from '../../day-timing';
import {isUntouchedDefaultDayActivity} from '../../home-tasks';
import {wirdsForAgendaPeriod} from './TodayWirdsBlock';

export type AgendaTab = Period; // 'daily' | 'weekly' | 'monthly'
export type DailySubFilter = 'today' | 'tomorrow' | 'overdue' | 'upcoming';

export type AgendaGoalItem = {
  id: string;
  title: string;
  period: 'goal';
  scheduledDate: string;
  sourceLabel: string;
  goalId: string;
  stepId: string;
  stepPeriod?: GoalPeriod;
};

export type AgendaDoneGoalItem = {
  id: string;
  title: string;
  sourceLabel: string;
  goalId: string;
  stepId: string;
  stepPeriod: GoalPeriod;
};

export type AgendaDayPlanItem = {
  id: string;
  title: string;
  period: 'dayplan';
  scheduledDate: string;
  scheduledTime: string;
  sourceLabel: string;
  dayPlanSlot: string;
  dayPlanItemId: string;
};

export function dateAfterKey(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return new Intl.DateTimeFormat('en-CA').format(value);
}

export function formatAgendaSourceLabel(task: Task): string {
  if (task.sourceLabel) return task.sourceLabel;
  if (task.period === 'daily') return 'يومي مع الله';
  if (task.period === 'weekly') return 'أسبوعي مع الله';
  return 'شهري مع الله';
}

export function matchesDailySubFilter(date: string, sub: DailySubFilter, todayKey: string, tomorrowKey: string): boolean {
  if (sub === 'today') return date === todayKey;
  if (sub === 'tomorrow') return date === tomorrowKey;
  if (sub === 'upcoming') return date > tomorrowKey;
  return date < todayKey;
}

/**
 * تاريخ الجدولة الفعلي للمهمة:
 * المهام اليومية المتكررة التي حُدِّد لها موعد في يوم سابق تنتقل تلقائيًا إلى «اليوم» بنفس وقتها
 * بدل أن تختفي من مهام اليوم وتتراكم في «متأخرة» للأبد.
 */
export function effectiveTaskScheduleDate(
  task: Task,
  schedule: TaskSchedule | undefined,
  todayKey: string,
): string | undefined {
  const savedDate = schedule?.confirmedDate ?? schedule?.initialDate;
  if (!savedDate) return undefined;
  if (task.period === 'daily' && savedDate < todayKey) return todayKey;
  return savedDate;
}

/**
 * تاريخ الجدولة الفعلي للورد:
 * الورد اليومي المجدول بوقت محدد في يوم سابق ينتقل تلقائيًا إلى اليوم بنفس ساعته.
 */
export function effectiveWirdScheduleDate(
  wird: Wird,
  schedule: TaskSchedule | undefined,
  todayKey: string,
): string | undefined {
  const savedDate = schedule?.confirmedDate ?? schedule?.initialDate;
  if (!savedDate) return undefined;
  if (wird.period === 'daily' && savedDate < todayKey) return todayKey;
  return savedDate;
}

export function filterTasksForAgenda(
  tasks: Task[],
  taskSchedules: Record<string, TaskSchedule>,
  tab: AgendaTab,
  sub: DailySubFilter,
  todayKey: string,
  tomorrowKey: string,
  nowDate: Date,
): Array<Task & {sourceLabel: string}> {
  return tasks
    .filter(task => {
      if (isTaskDone(task, nowDate)) return false;
      if (tab === 'weekly') return task.period === 'weekly';
      if (tab === 'monthly') return task.period === 'monthly';
      const effDate = effectiveTaskScheduleDate(task, taskSchedules[task.id], todayKey);
      if (effDate) return matchesDailySubFilter(effDate, sub, todayKey, tomorrowKey);
      if (sub === 'today') return task.period === 'daily' || task.scheduledDate === todayKey;
      if (sub === 'tomorrow') return task.scheduledDate === tomorrowKey;
      if (sub === 'upcoming') return Boolean(task.scheduledDate && task.scheduledDate > tomorrowKey);
      return Boolean(task.scheduledDate && task.scheduledDate < todayKey);
    })
    .map(task => ({
      ...task,
      sourceLabel: formatAgendaSourceLabel(task),
    }));
}

function localKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** الموعد السابق لدورة أسبوعية/شهرية/سنوية، محسوبًا من موعد الدورة الحالية. */
function previousGoalDueDate(step: GoalStep, currentDue: string): string {
  const date = new Date(`${currentDue}T12:00:00`);
  if (step.period === 'weekly') date.setDate(date.getDate() - 7);
  else if (step.period === 'monthly') date.setDate(0);
  else date.setFullYear(date.getFullYear() - 1);
  return localKey(date);
}

/** الموعد التالي لدورة أسبوعية/شهرية/سنوية، محسوبًا من موعد الدورة الحالية. */
function nextGoalDueDate(step: GoalStep, currentDue: string): string {
  const date = new Date(`${currentDue}T12:00:00`);
  if (step.period === 'weekly') {
    date.setDate(date.getDate() + 7);
    return localKey(date);
  }
  if (step.period === 'monthly') {
    date.setDate(1);
    date.setMonth(date.getMonth() + 2, 0);
    return localKey(date);
  }
  date.setFullYear(date.getFullYear() + 1, 11, 31);
  return localKey(date);
}

function makeGoalAgendaItem(goal: Goal, step: GoalStep, dueDate: string, overdue = false): AgendaGoalItem {
  return {
    id: `goal:${goal.id}:${step.id}`,
    title: step.title,
    period: 'goal',
    scheduledDate: dueDate,
    sourceLabel: `المؤمن القوي · ${goal.title}${overdue ? ' · متأخرة' : ''}`,
    goalId: goal.id,
    stepId: step.id,
    stepPeriod: step.period,
  };
}

export function filterGoalTasksForAgenda(
  goals: Goal[],
  taskSchedules: Record<string, TaskSchedule>,
  tab: AgendaTab,
  sub: DailySubFilter,
  todayKey: string,
  tomorrowKey: string,
): AgendaGoalItem[] {
  const todayDate = new Date(`${todayKey}T12:00:00`);
  return goals.flatMap(goal =>
    goalSteps(goal).flatMap(step => {
      if (tab === 'weekly' || tab === 'monthly') {
        if (step.period !== tab) return [];
        if (!isGoalDateInRange(goal, todayKey)) return [];
        if (goalStepCompletedOn(step, todayKey)) return [];
        const dueDate = goalStepDueDate(step, todayDate);
        return [makeGoalAgendaItem(goal, step, dueDate)];
      }

      const id = `goal:${goal.id}:${step.id}`;

      if (step.period === 'custom') {
        const dueDate = step.customDate;
        if (!dueDate) return [];
        if (goalStepCompletedOn(step, dueDate)) return [];
        if (!isGoalDateInRange(goal, dueDate)) return [];
        if (!matchesDailySubFilter(dueDate, sub, todayKey, tomorrowKey)) return [];
        return [makeGoalAgendaItem(goal, step, dueDate, dueDate < todayKey)];
      }

      if (step.period === 'daily') {
        const savedDate = taskSchedules[id]?.confirmedDate ?? taskSchedules[id]?.initialDate;
        let dueDate: string | undefined;
        if (savedDate) {
          dueDate = savedDate < todayKey ? todayKey : savedDate;
        } else if (sub === 'today') {
          dueDate = todayKey;
        }
        if (!dueDate) return [];
        if (!matchesDailySubFilter(dueDate, sub, todayKey, tomorrowKey)) return [];
        if (!isGoalDateInRange(goal, dueDate)) return [];
        if (goalStepCompletedOn(step, dueDate)) return [];
        return [makeGoalAgendaItem(goal, step, dueDate, dueDate < todayKey)];
      }

      // weekly / monthly / yearly within the daily tabs are routed by their due dates.
      let dueDate: string | undefined;
      if (sub === 'today' || sub === 'tomorrow') {
        const candidate = sub === 'today' ? todayKey : tomorrowKey;
        if (goalStepOccurrence(goal, step, candidate)) dueDate = candidate;
      } else if (sub === 'overdue') {
        const currentDue = goalStepDueDate(step, todayDate);
        const previousDue = previousGoalDueDate(step, currentDue);
        if (previousDue < todayKey && goalStepOccurrence(goal, step, previousDue)) dueDate = previousDue;
      } else {
        let candidate = goalStepDueDate(step, todayDate);
        for (let guard = 0; guard < 4 && candidate <= tomorrowKey; guard += 1) {
          candidate = nextGoalDueDate(step, candidate);
        }
        if (candidate > tomorrowKey && goalStepOccurrence(goal, step, candidate)) dueDate = candidate;
      }
      if (!dueDate) return [];
      return [makeGoalAgendaItem(goal, step, dueDate, dueDate < todayKey)];
    }),
  );
}

/** خطوات الأهداف المنجزة في الفترة الحالية لعرضها في قسم «المنجزة» مع إمكانية التراجع. */
export function doneGoalStepsForAgenda(
  goals: Goal[],
  tab: AgendaTab,
  todayKey: string,
): AgendaDoneGoalItem[] {
  const out: AgendaDoneGoalItem[] = [];
  for (const goal of goals) {
    for (const step of goalSteps(goal)) {
      let done = false;
      if (tab === 'daily') {
        if (step.period === 'daily') done = Boolean(step.done[todayKey]);
        else if (step.period === 'custom') {
          done = goalStepCompletedOn(step, todayKey) && (Boolean(step.done[todayKey]) || step.customDate === todayKey);
        }
      } else {
        done = step.period === tab && goalStepCompletedOn(step, todayKey);
      }
      if (!done) continue;
      out.push({
        id: `goal:${goal.id}:${step.id}`,
        title: step.title,
        sourceLabel: `المؤمن القوي · ${goal.title}`,
        goalId: goal.id,
        stepId: step.id,
        stepPeriod: step.period,
      });
    }
  }
  return out;
}

export function filterWirdsForAgenda(
  wirds: Wird[],
  tasks: Task[],
  taskSchedules: Record<string, TaskSchedule>,
  tab: AgendaTab,
  sub: DailySubFilter,
  todayKey: string,
  tomorrowKey: string,
  nowDate: Date,
): Wird[] {
  const inPeriod = wirdsForAgendaPeriod(wirds, tasks, tab, nowDate);
  if (tab !== 'daily') return inPeriod;
  return inPeriod.filter(wird => {
    const effDate = effectiveWirdScheduleDate(wird, taskSchedules[`wird-task-${wird.id}`], todayKey);
    if (effDate) return matchesDailySubFilter(effDate, sub, todayKey, tomorrowKey);
    return sub === 'today';
  });
}

function dayPlanDoneStepIds(dayRecords: DayRecords | undefined, todayKey: string): Set<string> {
  return new Set(
    (dayRecords?.[todayKey]?.items ?? [])
      .filter(item => item.status === 'done')
      .map(item => item.id),
  );
}

/**
 * يستخرج الأعمال المضافة أو المؤكّدة في «يومي مع الله» لعرضها داخل الأجندة اليومية
 * بوقتها المحدد (سواء أضيفت مبدئيًا أو مؤكدة، أو كانت من القالب الافتراضي بعد تأكيدها).
 */
export function filterDayPlanForAgenda(
  dayPlan: DayPlan | undefined,
  dayRecords: DayRecords | undefined,
  prayers: Record<string, string>,
  taskSchedules: Record<string, TaskSchedule>,
  tab: AgendaTab,
  sub: DailySubFilter,
  todayKey: string,
  tomorrowKey: string,
): AgendaDayPlanItem[] {
  if (!dayPlan?.activities || tab !== 'daily') return [];
  const doneStepIds = dayPlanDoneStepIds(dayRecords, todayKey);
  const out: AgendaDayPlanItem[] = [];
  const seenIds = new Set<string>();

  for (const [slotId, items] of Object.entries(dayPlan.activities)) {
    if (!Array.isArray(items) || !items.length) continue;
    const slotTime = slotClockTime(slotId, prayers);
    const anchors: Record<string, string> = {
      ...prayers,
      'بداية العمل': dayPlan.workStart ?? '',
      'موعد النوم': dayPlan.sleep ?? '',
      'منتصف الليل': '00:00',
      ...(slotTime ? {[slotId]: slotTime} : {}),
    };
    const computed = activitySchedule(slotId, items, anchors);

    items.forEach((activity, index) => {
      if (!activity || !activity.title?.trim()) return;
      if (activity.id.startsWith('confirmed:')) return;
      if (isUntouchedDefaultDayActivity(activity)) return;
      if (dayPlan.completed?.[activity.id] === todayKey || doneStepIds.has(`${slotId}:${activity.id}`)) return;

      const agendaId = `dayplan:${activity.id}`;
      if (seenIds.has(agendaId)) return;
      seenIds.add(agendaId);

      const schedule = taskSchedules[agendaId];
      const savedDate = schedule?.confirmedDate ?? schedule?.initialDate;
      const effDate = savedDate ? (savedDate < todayKey ? todayKey : savedDate) : todayKey;
      if (!matchesDailySubFilter(effDate, sub, todayKey, tomorrowKey)) return;

      const scheduledTime = schedule?.confirmedTime ?? schedule?.initialTime ?? computed[index]?.start.time ?? '';
      out.push({
        id: agendaId,
        title: activity.title,
        period: 'dayplan',
        scheduledDate: effDate,
        scheduledTime,
        sourceLabel: 'يومي مع الله',
        dayPlanSlot: slotId,
        dayPlanItemId: activity.id,
      });
    });
  }

  return out;
}

export function doneDayPlanForAgenda(
  dayPlan: DayPlan | undefined,
  dayRecords: DayRecords | undefined,
  todayKey: string,
): Array<{id: string; title: string; dayPlanSlot: string; dayPlanItemId: string}> {
  if (!dayPlan?.activities) return [];
  const doneStepIds = dayPlanDoneStepIds(dayRecords, todayKey);
  const out: Array<{id: string; title: string; dayPlanSlot: string; dayPlanItemId: string}> = [];
  const seenIds = new Set<string>();

  for (const [slotId, items] of Object.entries(dayPlan.activities)) {
    if (!Array.isArray(items) || !items.length) continue;
    for (const activity of items) {
      if (!activity || activity.id.startsWith('confirmed:')) continue;
      if (dayPlan.completed?.[activity.id] !== todayKey && !doneStepIds.has(`${slotId}:${activity.id}`)) continue;
      const agendaId = `dayplan:${activity.id}`;
      if (seenIds.has(agendaId)) continue;
      seenIds.add(agendaId);
      out.push({
        id: agendaId,
        title: activity.title,
        dayPlanSlot: slotId,
        dayPlanItemId: activity.id,
      });
    }
  }

  return out;
}

/**
 * ترتيب حتمي لعناصر التبويبات غير «اليوم» (أسبوعي / شهري / غدًا / متأخرة / قادمة):
 * المجدولة بالتاريخ والوقت الأسبق أولًا، تليها غير المجدولة بترتيبها الأصلي.
 */
export function sortNonTodayAgendaItems<T extends {id: string; scheduledDate?: string}>(
  items: T[],
  taskSchedules: Record<string, TaskSchedule>,
): T[] {
  return items
    .map((item, idx) => {
      const sch = taskSchedules[item.id];
      const date = sch?.confirmedDate ?? sch?.initialDate ?? item.scheduledDate ?? '';
      const time = sch?.confirmedTime ?? sch?.initialTime ?? '';
      return {item, idx, date, time};
    })
    .sort((a, b) => {
      if (a.date && b.date) {
        const dc = a.date.localeCompare(b.date);
        if (dc !== 0) return dc;
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return a.idx - b.idx;
      }
      if (a.date) return -1;
      if (b.date) return 1;
      return a.idx - b.idx;
    })
    .map(entry => entry.item);
}

/** تاريخ الإنجاز الصحيح لخطوة هدف: يحافظ على تاريخ الخطوة المتأخرة بدل وسم اليوم/الأسبوع الحالي بالخطأ. */
export function goalCompletionDateFor(scheduledDate: string | undefined, fallbackNow: Date): Date {
  if (scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
    const parsed = new Date(`${scheduledDate}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallbackNow;
}
