import type {Period, Task, TaskSchedule, Wird} from '../../app-state';
import {isTaskDone} from '../../task-periods';
import type {Goal} from '../../goal-plan';
import {goalStepCompletionKey, goalStepDueDate, goalStepOccurrence, goalSteps, isGoalDateInRange} from '../../goal-plan';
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

export function filterGoalTasksForAgenda(
  goals: Goal[],
  taskSchedules: Record<string, TaskSchedule>,
  tab: AgendaTab,
  sub: DailySubFilter,
  todayKey: string,
  tomorrowKey: string,
): AgendaGoalItem[] {
  return goals.flatMap(goal =>
    goalSteps(goal).flatMap(step => {
      if (tab === 'weekly' || tab === 'monthly') {
        if (step.period !== tab) return [];
        if (!isGoalDateInRange(goal, todayKey)) return [];
        const key = goalStepCompletionKey(step, new Date(`${todayKey}T12:00:00`));
        if (step.done[key]) return [];
        const dueDate = goalStepDueDate(step, new Date(`${todayKey}T12:00:00`));
        return [
          {
            id: `goal:${goal.id}:${step.id}`,
            title: step.title,
            period: 'goal' as const,
            scheduledDate: dueDate,
            sourceLabel: `المؤمن القوي · ${goal.title}`,
            goalId: goal.id,
            stepId: step.id,
          },
        ];
      }

      const id = `goal:${goal.id}:${step.id}`;
      const savedDate = taskSchedules[id]?.confirmedDate ?? taskSchedules[id]?.initialDate;

      let dueDate = sub === 'today' ? todayKey : tomorrowKey;
      if (sub === 'upcoming') {
        if (step.period === 'custom' && step.customDate && step.customDate > tomorrowKey) {
          dueDate = step.customDate;
        } else if (savedDate && savedDate > tomorrowKey) {
          dueDate = savedDate;
        } else {
          return [];
        }
      } else if (sub === 'overdue') {
        if (!isGoalDateInRange(goal, todayKey)) return [];
        if (step.period === 'daily') {
          if (!goal.createdAt || goal.createdAt >= todayKey) return [];
          dueDate = goal.createdAt;
        } else if (step.period === 'custom') {
          if (!step.customDate || step.customDate >= todayKey) return [];
          dueDate = step.customDate;
        } else {
          const upcoming = goalStepDueDate(step, new Date(`${todayKey}T12:00:00`));
          const previous = new Date(`${upcoming}T12:00:00`);
          if (step.period === 'weekly') previous.setDate(previous.getDate() - 7);
          else if (step.period === 'monthly') previous.setDate(0);
          else previous.setFullYear(previous.getFullYear() - 1);
          dueDate = new Intl.DateTimeFormat('en-CA').format(previous);
          if (dueDate >= todayKey) return [];
        }
      }

      if (!dueDate || !goalStepOccurrence(goal, step, dueDate)) return [];
      if (step.period !== 'custom' && step.period !== 'daily') {
        if (savedDate && savedDate !== dueDate) return [];
      }

      return [
        {
          id,
          title: step.title,
          period: 'goal' as const,
          scheduledDate: dueDate,
          sourceLabel: `المؤمن القوي · ${goal.title}${sub === 'overdue' ? ' · متأخرة' : ''}`,
          goalId: goal.id,
          stepId: step.id,
        },
      ];
    }),
  );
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
