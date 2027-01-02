import {describe, expect, it} from 'vitest';
import {nearestTasks} from './home-tasks';
import type {Task, TaskSchedule} from './app-state';

const now = new Date('2026-11-24T10:00:00');
const day = (offset: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('en-CA');
};
const task = (id: string, period: Task['period'], extra: Partial<Task> = {}): Task =>
  ({id, title: `مهمة ${id}`, period, done: false, optional: true, ...extra});

describe('nearestTasks', () => {
  it('orders by date and marks overdue, date-only tasks get no time', () => {
    const tasks = [
      task('b', 'weekly', {scheduledDate: day(2), weekStart: day(-2)}),
      task('a', 'weekly', {scheduledDate: day(-1), weekStart: day(-7)}),
      task('c', 'monthly', {scheduledDate: day(1), monthKey: day(1).slice(0, 7)}),
    ];
    const result = nearestTasks(tasks, {}, {}, now);
    expect(result.map(r => r.id)).toEqual(['a', 'c', 'b']);
    expect(result[0].overdue).toBe(true);
    expect(result[1].overdue).toBe(false);
    expect(result.every(r => r.time === '')).toBe(true);
  });

  it('prefers schedule confirmed date/time over task fields', () => {
    const tasks = [task('x', 'weekly', {scheduledDate: day(3), weekStart: day(-2)})];
    const schedules: Record<string, TaskSchedule> = {
      x: {title: 'مهمة x', sourceLabel: '', confirmedDate: day(0), confirmedTime: '18:30'},
    };
    const [item] = nearestTasks(tasks, schedules, {}, now);
    expect(item.date).toBe(day(0));
    expect(item.time).toBe('18:30');
    expect(item.overdue).toBe(false);
  });

  it('counts daily tasks as today and skips done tasks', () => {
    const tasks = [
      task('d', 'daily'),
      task('done', 'daily', {done: true, doneKey: day(0)}),
    ];
    const result = nearestTasks(tasks, {}, {}, now);
    expect(result.map(r => r.id)).toEqual(['d']);
    expect(result[0].date).toBe(day(0));
  });

  it('respects the limit and excludes unscheduled non-daily tasks', () => {
    const tasks = [
      task('u', 'weekly', {weekStart: day(-2)}),
      task('1', 'daily'),
      task('2', 'daily'),
      task('3', 'daily'),
      task('4', 'daily'),
    ];
    const result = nearestTasks(tasks, {}, {}, now, 3);
    expect(result).toHaveLength(3);
    expect(result.some(r => r.id === 'u')).toBe(false);
  });
});

import {goalStepsForHome, planStepsToday, wirdsForHome} from './home-tasks';
import {goalPeriodKey, goalStepDueDate, type Goal} from './goal-plan';
import type {Wird} from './app-state';
import {periodKey} from './wird-periods';

describe('planStepsToday', () => {
  const now = new Date(2026, 10, 27, 12, 0, 0);
  const plan = {activities: {'time-12-02': [{id: 'a1', title: 'خطوة قريبة'}], 'time-06-00': [{id: 'a2', title: 'فاتت'}], 'time-12-30': [{id: 'a3', title: 'منجزة'}]}, completed: {a3: '2026-11-27'}};
  it('includes the upcoming undone step and skips old and done ones', () => {
    const out = planStepsToday(plan, {}, now);
    expect(out.map(i => i.title)).toEqual(['خطوة قريبة']);
    expect(out[0].time).toBe('12:02');
  });

  it('resolves user-added DayPlanner activities timed from منتصف الليل and skips injected confirmed: items', () => {
    const customPlan = {
      activities: {
        'after-dhuhr': [
          {id: 'custom-1', title: 'مراجعة التفسير', timing: {anchor: 'منتصف الليل', offset: 13 * 60 + 15}, scheduleStatus: 'initial' as const},
          {id: 'confirmed:task-9', title: 'مهمة محقونة', timing: {anchor: 'منتصف الليل', offset: 13 * 60 + 30}},
        ],
      },
      completed: {},
    };
    const out = planStepsToday(customPlan, {الظهر: '12:00'}, now);
    expect(out.map(i => i.title)).toEqual(['مراجعة التفسير']);
    expect(out[0].time).toBe('13:15');
  });
});

describe('unified nearest-time across all sources', () => {
  const now = new Date(2026, 10, 27, 12, 0, 0); // 2026-11-27 12:00
  const todayStr = '2026-11-27';

  it('orders items from Weekly, Monthly, DayPlanner, Strong Believer goals, and Wirds purely by nearest time', () => {
    const tasks: Task[] = [
      task('w1', 'weekly', {title: 'زيارة صلة رحم', scheduledDate: todayStr}),
      task('m1', 'monthly', {title: 'صدقة الشهر', scheduledDate: '2026-11-28'}),
      task('wird-task-dup', 'daily', {title: 'ورد مكرر له مهمة'}),
    ];
    const goals: Goal[] = [
      {
        id: 'g1',
        title: 'حفظ سورة الملك',
        benefit: 'تثبيت',
        createdAt: '2026-11-01',
        steps: [
          {id: 's1', title: 'تسميع 5 آيات', period: 'daily', done: {}},
          {id: 's2', title: 'اختبار سابق منجز', period: 'daily', done: {[todayStr]: true}},
        ],
      },
    ];
    const wirds: Wird[] = [
      {id: 'wird1', title: 'استغفار 100 مرة', target: 100, count: 0, period: 'daily', periodKey: periodKey('daily', now)},
      {id: 'dup', title: 'ورد مكرر له مهمة', target: 10, count: 0, period: 'daily', periodKey: periodKey('daily', now)},
    ];
    const dayPlan = {
      activities: {
        'after-dhuhr': [
          {id: 'dp1', title: 'قراءة التفسير', timing: {anchor: 'منتصف الليل', offset: 13 * 60}, scheduleStatus: 'confirmed' as const},
        ],
      },
      completed: {},
    };
    const schedules: Record<string, TaskSchedule> = {
      'goal:g1:s1': {title: 'تسميع 5 آيات', sourceLabel: 'المؤمن القوي', confirmedDate: todayStr, confirmedTime: '12:15'},
      'wird-task-wird1': {title: 'استغفار 100 مرة', sourceLabel: 'ورد يومي', confirmedDate: todayStr, confirmedTime: '12:40'},
      w1: {title: 'زيارة صلة رحم', sourceLabel: 'أسبوعي مع الله', confirmedDate: todayStr, confirmedTime: '13:30'},
    };

    const extra = [
      ...planStepsToday(dayPlan, {الظهر: '12:00'}, now, new Set(), schedules),
      ...goalStepsForHome(goals, schedules, {}, now),
      ...wirdsForHome(wirds, tasks, schedules, {}, now),
    ];

    const merged = nearestTasks(tasks, schedules, {}, now, 10, extra);
    // Expected strict chronological order regardless of source:
    // 1) goal step 12:15, 2) wird 12:40, 3) dayPlan 13:00, 4) weekly task 13:30, 5) untimed daily task, 6) monthly task tomorrow
    expect(merged.map(i => `${i.id}@${i.date}${i.time ? ` ${i.time}` : ''}`)).toEqual([
      `goal:g1:s1@${todayStr} 12:15`,
      `wird:wird1@${todayStr} 12:40`,
      `plan:after-dhuhr:dp1@${todayStr} 13:00`,
      `w1@${todayStr} 13:30`,
      `wird-task-dup@${todayStr}`,
      `m1@2026-11-28`,
    ]);
  });
});

describe('goalStepsForHome semantics', () => {
  const goalWith = (steps: Goal['steps'], extra: Partial<Goal> = {}): Goal => ({
    id: 'g',
    title: 'هدف',
    benefit: 'نية',
    createdAt: day(-5),
    targetDate: day(30),
    steps,
    ...extra,
  });
  const todayStr = day(0);
  const keyOf = (items: ReturnType<typeof goalStepsForHome>) => items.map(i => `${i.id}@${i.date}${i.time ? ` ${i.time}` : ''}`);

  it('hides a daily step completed today but shows it again tomorrow, and rolls stale schedules forward', () => {
    const goals = [
      goalWith([
        {id: 'doneToday', title: 'منجزة اليوم', period: 'daily', done: {[todayStr]: true}},
        {id: 'doneYesterday', title: 'منجزة أمس', period: 'daily', done: {[day(-1)]: true}},
        {id: 'stale', title: 'جدولة قديمة', period: 'daily', done: {}},
        {id: 'tomorrow', title: 'غدًا', period: 'daily', done: {}},
      ]),
    ];
    const schedules: Record<string, TaskSchedule> = {
      'goal:g:stale': {title: 'جدولة قديمة', sourceLabel: 'المؤمن القوي', confirmedDate: day(-1), confirmedTime: '09:00'},
      'goal:g:tomorrow': {title: 'غدًا', sourceLabel: 'المؤمن القوي', confirmedDate: day(1), confirmedTime: '09:00'},
    };
    expect(keyOf(goalStepsForHome(goals, schedules, {}, now))).toEqual([
      `goal:g:doneYesterday@${todayStr}`,
      `goal:g:stale@${todayStr} 09:00`,
      `goal:g:tomorrow@${day(1)} 09:00`,
    ]);
  });

  it('routes custom steps strictly by customDate, hides them once done, and respects the goal range', () => {
    const goals = [
      goalWith([
        {id: 'open', title: 'مفتوحة', period: 'custom', customDate: todayStr, done: {}},
        {id: 'done', title: 'منجزة', period: 'custom', customDate: todayStr, done: {[day(-1)]: true}},
        {id: 'tomorrow', title: 'غدًا', period: 'custom', customDate: day(1), done: {}},
        {id: 'outside', title: 'خارج المدة', period: 'custom', customDate: day(40), done: {}},
      ]),
    ];
    // A saved schedule date must not override a custom step's own date.
    const schedules: Record<string, TaskSchedule> = {
      'goal:g:tomorrow': {title: 'غدًا', sourceLabel: 'المؤمن القوي', confirmedDate: todayStr, confirmedTime: '08:00'},
    };
    expect(keyOf(goalStepsForHome(goals, schedules, {}, now))).toEqual([
      `goal:g:open@${todayStr}`,
      `goal:g:tomorrow@${day(1)} 08:00`,
    ]);
  });

  it('shows periodic steps only when the current period is incomplete, using their due dates', () => {
    const weekly: Goal['steps'] = [{id: 'w', title: 'أسبوعي', period: 'weekly', done: {}}];
    const monthly: Goal['steps'] = [{id: 'm', title: 'شهري', period: 'monthly', done: {}}];
    const goals = [
      goalWith([...weekly, ...monthly, {id: 'wDone', title: 'أسبوعي منجز', period: 'weekly', done: {[goalPeriodKey('weekly', now)]: true}}]),
    ];
    const out = goalStepsForHome(goals, {}, {}, now);
    expect(keyOf(out)).toEqual([
      `goal:g:w@${goalStepDueDate(weekly[0], now)}`,
      `goal:g:m@${goalStepDueDate(monthly[0], now)}`,
    ]);
    const futureGoal = [goalWith([{id: 'd', title: 'مستقبلي', period: 'daily', done: {}}], {createdAt: day(2)})];
    expect(goalStepsForHome(futureGoal, {}, {}, now)).toEqual([]);
  });
});
