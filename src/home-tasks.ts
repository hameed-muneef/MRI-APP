// أقرب المهام غير المكتملة لكارت «الأجندة» في الرئيسية: يجمع من جميع مصادر التطبيق
// (المهام اليومية/الأسبوعية/الشهرية، يومي مع الله، المؤمن القوي، الأوراد، خطط القرآن)
// والمعيار الوحيد هو الأقرب وقتًا بغض النظر عن مصدر المهمة.
import type {Task, TaskSchedule, Wird} from './app-state';
import {isTaskDone} from './task-periods';
import {slotClockTime, activitySchedule, type ActivityTiming} from './day-timing';
import {localDateKey} from './day-tracking';
import {
  goalStepCompleted,
  goalStepCompletionKey,
  goalStepDueDate,
  goalSteps,
  isGoalDateInRange,
  type Goal,
} from './goal-plan';
import {periodKey} from './wird-periods';

export type HomeTaskSourceKind = 'daily' | 'weekly' | 'monthly' | 'goal' | 'wird' | 'quran';
export type HomeTask = {
  id: string;
  title: string;
  date: string;
  time: string;
  overdue: boolean;
  sourceKind?: HomeTaskSourceKind;
};

const DEFAULT_DAY_PLAN_TITLES = new Set([
  'أذكار الصباح',
  'قراءة ما تيسر من القرآن',
  'أذكار ما بعد الصلاة',
  'أذكار المساء',
  'ورد من القرآن',
  'أذكار النوم',
  'صلاة الوتر (إن لم تُصلّها)',
  'استغفار ودعاء قبل الفجر',
  'صلاة الضحى بعد ارتفاع الشمس',
]);

export function isUntouchedDefaultDayActivity(activity: {
  id: string;
  title: string;
  scheduleStatus?: 'initial' | 'confirmed';
}): boolean {
  if (activity.scheduleStatus !== 'initial') return false;
  const isDefaultId =
    activity.id.endsWith('-default') ||
    activity.id === 'before-fajr-30-witr' ||
    activity.id === 'before-fajr-30-istighfar';
  return isDefaultId && DEFAULT_DAY_PLAN_TITLES.has(activity.title);
}

type PlanLike = {
  workStart?: string;
  sleep?: string;
  activities: Record<
    string,
    {id: string; title: string; duration?: number; timing?: ActivityTiming; scheduleStatus?: 'initial' | 'confirmed'}[]
  >;
  completed: Record<string, string>;
};

/** خطوات «يومي مع الله» المحددة وغير المنجزة، بوقتها المحسوب أو المعدّل من الأجندة. */
export function planStepsToday(
  plan: PlanLike | undefined,
  prayers: Record<string, string>,
  now: Date,
  doneIds: Set<string> = new Set(),
  taskSchedules: Record<string, TaskSchedule> = {},
): HomeTask[] {
  if (!plan) return [];
  const todayKey = localDateKey(now);
  const out: HomeTask[] = [];
  for (const [slot, items] of Object.entries(plan.activities ?? {})) {
    if (!items?.length) continue;
    const clock = /^time-(\d{2})-(\d{2})$/.exec(slot);
    const slotTime = clock ? `${clock[1]}:${clock[2]}` : slotClockTime(slot, prayers);
    const anchors: Record<string, string> = {
      ...prayers,
      'بداية العمل': plan.workStart ?? '',
      'موعد النوم': plan.sleep ?? '',
      'منتصف الليل': '00:00',
      ...(slotTime ? {[slot]: slotTime} : {}),
    };
    const times = activitySchedule(slot, items, anchors);
    items.forEach((item, index) => {
      if (item.id.startsWith('confirmed:')) return;
      if (isUntouchedDefaultDayActivity(item)) return;
      if (plan.completed?.[item.id] === todayKey || doneIds.has(`${slot}:${item.id}`)) return;
      const sch = taskSchedules[`dayplan:${item.id}`];
      const savedDate = sch?.confirmedDate ?? sch?.initialDate;
      const date = savedDate ? (savedDate < todayKey ? todayKey : savedDate) : todayKey;
      const time = sch?.confirmedTime ?? sch?.initialTime ?? times[index]?.start.time ?? '';
      if (!time) return;
      if (date === todayKey) {
        const [h, m] = time.split(':').map(Number);
        const at = new Date(now);
        at.setHours(h, m, 0, 0);
        if (at.getTime() < now.getTime() - 30 * 60000) return; // الأقرب وقتًا: لا نعرض ما مضى عليه أكثر من نصف ساعة
      }
      out.push({id: `plan:${slot}:${item.id}`, title: item.title, date, time, overdue: date < todayKey, sourceKind: 'daily'});
    });
  }
  return out;
}

/** خطوات «المؤمن القوي» المستحقة أو القريبة بوقتها/تاريخها الفعلي لتتنافس مع بقية المهام حسب الأقرب وقتًا. */
export function goalStepsForHome(
  goals: Goal[] | undefined,
  schedules: Record<string, TaskSchedule>,
  prayers: Record<string, string>,
  now: Date = new Date(),
): HomeTask[] {
  if (!goals?.length) return [];
  const todayKey = localDateKey(now);
  const out: HomeTask[] = [];
  for (const goal of goals) {
    for (const step of goalSteps(goal)) {
      if (goalStepCompleted(step)) continue;
      const id = `goal:${goal.id}:${step.id}`;
      const sch = schedules[id];
      const savedDate = sch?.confirmedDate ?? sch?.initialDate;
      let date: string | undefined;
      if (savedDate) {
        date = step.period === 'daily' && savedDate < todayKey ? todayKey : savedDate;
      } else if (step.period === 'custom') {
        if (step.customDate && isGoalDateInRange(goal, step.customDate)) {
          date = step.customDate;
        }
      } else if (isGoalDateInRange(goal, todayKey)) {
        date = step.period === 'daily' ? todayKey : goalStepDueDate(step, now);
      }
      if (!date) continue;
      if (step.period !== 'custom' && !isGoalDateInRange(goal, date)) continue;
      const completionKey = goalStepCompletionKey(step, new Date(`${date}T12:00:00`));
      if (step.done[completionKey]) continue;
      const time =
        sch?.confirmedTime ??
        sch?.initialTime ??
        slotClockTime(sch?.confirmedSlot ?? sch?.initialSlot, prayers) ??
        '';
      out.push({id, title: step.title, date, time, overdue: date < todayKey, sourceKind: 'goal'});
    }
  }
  return out;
}

/** الأوراد النشطة غير المكتملة (اليومية، والأسبوعية/الشهرية المحددة بتاريخ) لتتنافس حسب الأقرب وقتًا دون تكرار. */
export function wirdsForHome(
  wirds: Wird[] | undefined,
  tasks: Task[],
  schedules: Record<string, TaskSchedule>,
  prayers: Record<string, string>,
  now: Date = new Date(),
): HomeTask[] {
  if (!wirds?.length) return [];
  const todayKey = localDateKey(now);
  const withTask = new Set(tasks.map(task => task.id));
  const out: HomeTask[] = [];
  for (const wird of wirds) {
    if (wird.target < 1 || withTask.has(`wird-task-${wird.id}`)) continue;
    const count = wird.periodKey === periodKey(wird.period, now) ? wird.count : 0;
    if (count >= wird.target) continue;
    const sch = schedules[`wird-task-${wird.id}`];
    const savedDate = sch?.confirmedDate ?? sch?.initialDate;
    const date = savedDate
      ? (wird.period === 'daily' && savedDate < todayKey ? todayKey : savedDate)
      : (wird.period === 'daily' ? todayKey : undefined);
    if (!date) continue;
    const time =
      sch?.confirmedTime ??
      sch?.initialTime ??
      slotClockTime(sch?.confirmedSlot ?? sch?.initialSlot, prayers) ??
      '';
    out.push({id: `wird:${wird.id}`, title: wird.title, date, time, overdue: date < todayKey, sourceKind: 'wird'});
  }
  return out;
}

export function nearestTasks(
  tasks: Task[],
  schedules: Record<string, TaskSchedule>,
  prayers: Record<string, string>,
  now: Date = new Date(),
  limit = 3,
  extra: HomeTask[] = [],
): HomeTask[] {
  const todayKey = localDateKey(now);
  return tasks
    .filter(task => !isTaskDone(task, now))
    .map((task): HomeTask | undefined => {
      const schedule = schedules[task.id];
      const savedDate = schedule?.confirmedDate ?? schedule?.initialDate;
      const date = savedDate
        ? (task.period === 'daily' && savedDate < todayKey ? todayKey : savedDate)
        : (task.scheduledDate ?? (task.period === 'daily' ? todayKey : undefined));
      if (!date) return undefined;
      const time = schedule?.confirmedTime ?? schedule?.initialTime
        ?? slotClockTime(schedule?.confirmedSlot ?? schedule?.initialSlot, prayers);
      const sourceKind: HomeTaskSourceKind =
        task.id.startsWith('wird-task-') || task.sourceLabel?.startsWith('ورد')
          ? 'wird'
          : task.hifz || task.plan || task.id.startsWith('quran:') || task.id.startsWith('hifz:')
            ? 'quran'
            : task.id.startsWith('goal-pull:') || task.sourceLabel?.includes('المؤمن القوي')
              ? 'goal'
              : task.period === 'weekly'
                ? 'weekly'
                : task.period === 'monthly'
                  ? 'monthly'
                  : 'daily';
      return {id: task.id, title: task.title, date, time, overdue: date < todayKey, sourceKind};
    })
    .filter((item): item is HomeTask => Boolean(item))
    .concat(extra)
    .sort((a, b) => a.date === b.date
      ? (a.time || '99:99').localeCompare(b.time || '99:99')
      : a.date.localeCompare(b.date))
    .slice(0, limit);
}
