import {describe, expect, it} from 'vitest';
import type {Task, TaskSchedule, Wird} from '../../app-state';
import type {Goal} from '../../goal-plan';
import {goalStepCompletionKey} from '../../goal-plan';
import {periodKey} from '../../wird-periods';
import {
  effectiveTaskScheduleDate,
  effectiveWirdScheduleDate,
  filterGoalTasksForAgenda,
  filterTasksForAgenda,
  filterWirdsForAgenda,
  goalCompletionDateFor,
  sortNonTodayAgendaItems,
} from './agenda-logic';

const TODAY = '2026-12-03'; // الخميس
const TOMORROW = '2026-12-04';
const NOW = new Date('2026-12-03T10:00:00');

const makeTask = (id: string, period: Task['period'], over: Partial<Task> = {}): Task => ({
  id,
  title: `مهمة ${id}`,
  period,
  done: false,
  optional: false,
  ...over,
});

const makeWird = (id: string, period: Wird['period'], over: Partial<Wird> = {}): Wird => ({
  id,
  title: `ورد ${id}`,
  target: 100,
  count: 0,
  period,
  periodKey: periodKey(period, NOW),
  ...over,
});

describe('agenda-logic', () => {
  it('rolls recurring daily task schedules from past days into today instead of dumping them in overdue forever', () => {
    const daily = makeTask('d1', 'daily');
    const weekly = makeTask('w1', 'weekly');
    const schedules: Record<string, TaskSchedule> = {
      d1: {title: daily.title, sourceLabel: '', confirmedDate: '2026-12-01', confirmedTime: '09:00'},
      w1: {title: weekly.title, sourceLabel: '', confirmedDate: '2026-12-01', confirmedTime: '09:00'},
    };

    expect(effectiveTaskScheduleDate(daily, schedules.d1, TODAY)).toBe(TODAY);
    expect(effectiveTaskScheduleDate(weekly, schedules.w1, TODAY)).toBe('2026-12-01');

    const todayItems = filterTasksForAgenda([daily, weekly], schedules, 'daily', 'today', TODAY, TOMORROW, NOW);
    const overdueItems = filterTasksForAgenda([daily, weekly], schedules, 'daily', 'overdue', TODAY, TOMORROW, NOW);
    expect(todayItems.map(t => t.id)).toEqual(['d1']);
    expect(overdueItems.map(t => t.id)).toEqual(['w1']);
  });

  it('keeps daily tasks explicitly scheduled for tomorrow or upcoming in those filters', () => {
    const dailyTomorrow = makeTask('dt', 'daily');
    const dailyUpcoming = makeTask('du', 'daily');
    const schedules: Record<string, TaskSchedule> = {
      dt: {title: dailyTomorrow.title, sourceLabel: '', confirmedDate: TOMORROW, confirmedTime: '08:00'},
      du: {title: dailyUpcoming.title, sourceLabel: '', confirmedDate: '2026-12-07', confirmedTime: '11:00'},
    };

    expect(filterTasksForAgenda([dailyTomorrow, dailyUpcoming], schedules, 'daily', 'today', TODAY, TOMORROW, NOW)).toEqual([]);
    expect(filterTasksForAgenda([dailyTomorrow, dailyUpcoming], schedules, 'daily', 'tomorrow', TODAY, TOMORROW, NOW).map(t => t.id)).toEqual(['dt']);
    expect(filterTasksForAgenda([dailyTomorrow, dailyUpcoming], schedules, 'daily', 'upcoming', TODAY, TOMORROW, NOW).map(t => t.id)).toEqual(['du']);
  });

  it('rolls daily wird past schedule dates to today and routes tomorrow-scheduled wirds into tomorrow', () => {
    const wirdYesterday = makeWird('wy', 'daily');
    const wirdTomorrow = makeWird('wt', 'daily');
    const schedules: Record<string, TaskSchedule> = {
      'wird-task-wy': {title: wirdYesterday.title, sourceLabel: '', confirmedDate: '2026-12-02', confirmedTime: '14:00'},
      'wird-task-wt': {title: wirdTomorrow.title, sourceLabel: '', confirmedDate: TOMORROW, confirmedTime: '07:30'},
    };

    expect(effectiveWirdScheduleDate(wirdYesterday, schedules['wird-task-wy'], TODAY)).toBe(TODAY);
    expect(filterWirdsForAgenda([wirdYesterday, wirdTomorrow], [], schedules, 'daily', 'today', TODAY, TOMORROW, NOW).map(w => w.id)).toEqual(['wy']);
    expect(filterWirdsForAgenda([wirdYesterday, wirdTomorrow], [], schedules, 'daily', 'tomorrow', TODAY, TOMORROW, NOW).map(w => w.id)).toEqual(['wt']);
  });

  it('sorts non-today agenda items earliest date & time first, then unscheduled items', () => {
    const items = [
      {id: 'u1', scheduledDate: undefined},
      {id: 'late', scheduledDate: '2026-12-06'},
      {id: 'early2', scheduledDate: '2026-12-04'},
      {id: 'early1', scheduledDate: '2026-12-04'},
      {id: 'u2', scheduledDate: undefined},
    ];
    const schedules: Record<string, TaskSchedule> = {
      early2: {title: '', sourceLabel: '', confirmedDate: '2026-12-04', confirmedTime: '16:00'},
      early1: {title: '', sourceLabel: '', confirmedDate: '2026-12-04', confirmedTime: '08:30'},
    };
    const sorted = sortNonTodayAgendaItems(items, schedules);
    expect(sorted.map(i => i.id)).toEqual(['early1', 'early2', 'late', 'u1', 'u2']);
  });

  it('computes the overdue period completion key using the overdue scheduled date, not today', () => {
    const goal: Goal = {
      id: 'g1',
      title: 'حفظ',
      benefit: 'إتقان',
      createdAt: '2026-11-01',
      steps: [{id: 's1', title: 'مراجعة أسبوعية', period: 'weekly', done: {}}],
    };
    const overdue = filterGoalTasksForAgenda([goal], {}, 'daily', 'overdue', TODAY, TOMORROW);
    expect(overdue).toHaveLength(1);
    const overdueDate = overdue[0].scheduledDate;
    expect(overdueDate < TODAY).toBe(true);

    const keyForOverdue = goalStepCompletionKey(goal.steps![0], goalCompletionDateFor(overdueDate, NOW));
    const keyForToday = goalStepCompletionKey(goal.steps![0], NOW);
    expect(keyForOverdue).not.toBe(keyForToday);
  });
});
