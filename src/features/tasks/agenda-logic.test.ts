import {describe, expect, it} from 'vitest';
import type {Task, TaskSchedule, Wird} from '../../app-state';
import type {Goal, GoalStep} from '../../goal-plan';
import {goalStepCompletionKey, goalStepDueDate, setGoalStepDone} from '../../goal-plan';
import {periodKey} from '../../wird-periods';
import {
  doneDayPlanForAgenda,
  doneGoalStepsForAgenda,
  effectiveTaskScheduleDate,
  effectiveWirdScheduleDate,
  filterDayPlanForAgenda,
  filterGoalTasksForAgenda,
  filterTasksForAgenda,
  filterWirdsForAgenda,
  goalCompletionDateFor,
  sortNonTodayAgendaItems,
} from './agenda-logic';
import type {DayPlan} from '../../DayPlanner';
import type {DayRecords} from '../../day-tracking';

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

  it('surfaces user-added DayPlanner activities (both initial and confirmed) in Agenda while hiding untouched defaults', () => {
    const dayPlan: DayPlan = {
      workStart: '08:00',
      sleep: '23:00',
      activities: {
        'after-fajr': [
          {id: 'after-fajr-default', title: 'أذكار الصباح', scheduleStatus: 'initial'},
          {id: 'user-draft-1', title: 'مراجعة درس التفسير', timing: {anchor: 'منتصف الليل', offset: 6 * 60 + 45}, scheduleStatus: 'initial'},
          {id: 'user-confirmed-2', title: 'قراءة كتاب الفقه', timing: {anchor: 'منتصف الليل', offset: 14 * 60 + 20}, scheduleStatus: 'confirmed'},
          {id: 'confirmed:legacy-task', title: 'مهمة محقونة', timing: {anchor: 'منتصف الليل', offset: 15 * 60}},
        ],
        'before-fajr-30': [
          {id: 'before-fajr-30-witr', title: 'صلاة الوتر (إن لم تُصلّها)', scheduleStatus: 'confirmed'},
          {id: 'before-fajr-30-istighfar', title: 'استغفار ودعاء قبل الفجر', scheduleStatus: 'initial'},
        ],
      },
      completed: {},
    };

    const prayers = {الفجر: '05:00', الشروق: '06:30', الظهر: '12:00', العصر: '15:15', المغرب: '17:45', العشاء: '19:15'};
    const items = filterDayPlanForAgenda(dayPlan, {}, prayers, {}, 'daily', 'today', TODAY, TOMORROW);

    expect(items.map(i => i.title)).toEqual(['مراجعة درس التفسير', 'قراءة كتاب الفقه', 'صلاة الوتر (إن لم تُصلّها)']);
    expect(items[0].id).toBe('dayplan:user-draft-1');
    expect(items[0].scheduledTime).toBe('06:45');
    expect(items[0].sourceLabel).toBe('يومي مع الله');
    expect(items[1].scheduledTime).toBe('14:20');
  });

  it('tracks completed DayPlanner items in doneDayPlanForAgenda and routes rescheduled items by date', () => {
    const dayPlan: DayPlan = {
      workStart: '08:00',
      sleep: '23:00',
      activities: {
        'after-dhuhr': [
          {id: 'dp-done', title: 'اتصال بالوالدين', timing: {anchor: 'منتصف الليل', offset: 13 * 60}, scheduleStatus: 'confirmed'},
          {id: 'dp-tomorrow', title: 'تحضير درس الغد', timing: {anchor: 'منتصف الليل', offset: 16 * 60}, scheduleStatus: 'confirmed'},
          {id: 'dp-past-rolled', title: 'قراءة صفحة يومية', timing: {anchor: 'منتصف الليل', offset: 18 * 60}, scheduleStatus: 'initial'},
        ],
      },
      completed: {},
    };
    const records: DayRecords = {
      [TODAY]: {
        date: TODAY,
        savedAt: '2026-12-03T10:00:00.000Z',
        items: [{
          id: 'after-dhuhr:dp-done',
          title: 'اتصال بالوالدين',
          period: 'بعد الظهر',
          start: '13:00',
          end: '13:30',
          startDay: '',
          endDay: '',
          duration: 30,
          status: 'done',
        }],
      },
    };
    const schedules: Record<string, TaskSchedule> = {
      'dayplan:dp-tomorrow': {title: 'تحضير درس الغد', sourceLabel: 'يومي مع الله', confirmedDate: TOMORROW, confirmedTime: '09:30'},
      'dayplan:dp-past-rolled': {title: 'قراءة صفحة يومية', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-01', confirmedTime: '18:00'},
    };
    const prayers = {الفجر: '05:00', الشروق: '06:30', الظهر: '12:00', العصر: '15:15', المغرب: '17:45', العشاء: '19:15'};

    const todayItems = filterDayPlanForAgenda(dayPlan, records, prayers, schedules, 'daily', 'today', TODAY, TOMORROW);
    const tomorrowItems = filterDayPlanForAgenda(dayPlan, records, prayers, schedules, 'daily', 'tomorrow', TODAY, TOMORROW);
    const doneItems = doneDayPlanForAgenda(dayPlan, records, TODAY);

    expect(todayItems.map(i => i.dayPlanItemId)).toEqual(['dp-past-rolled']);
    expect(tomorrowItems.map(i => ({id: i.dayPlanItemId, time: i.scheduledTime}))).toEqual([{id: 'dp-tomorrow', time: '09:30'}]);
    expect(doneItems.map(i => i.dayPlanItemId)).toEqual(['dp-done']);
  });
});

describe('goal step routing in agenda', () => {
  const UPCOMING = '2026-12-10';
  const goalWith = (steps: GoalStep[], over: Partial<Goal> = {}): Goal => ({
    id: 'g',
    title: 'هدف',
    benefit: 'نية',
    createdAt: '2026-11-01',
    targetDate: '2027-12-31',
    steps,
    ...over,
  });
  const ids = (items: Array<{id: string}>) => items.map(item => item.id);

  it('routes daily steps by effective schedule date, hides completed today and never carries completion to another day', () => {
    const goal = goalWith([
      {id: 'dUnscheduled', title: 'بلا جدولة', period: 'daily', done: {}},
      {id: 'dYesterday', title: 'أمس', period: 'daily', done: {}},
      {id: 'dTomorrow', title: 'غدًا', period: 'daily', done: {}},
      {id: 'dUpcoming', title: 'قريبًا', period: 'daily', done: {}},
      {id: 'dDoneToday', title: 'منجزة اليوم', period: 'daily', done: {[TODAY]: true}},
      {id: 'dDoneYesterday', title: 'منجزة أمس', period: 'daily', done: {'2026-12-02': true}},
    ]);
    const schedules: Record<string, TaskSchedule> = {
      'goal:g:dYesterday': {title: 'أمس', sourceLabel: 'المؤمن القوي', confirmedDate: '2026-12-02', confirmedTime: '09:00'},
      'goal:g:dTomorrow': {title: 'غدًا', sourceLabel: 'المؤمن القوي', confirmedDate: TOMORROW, confirmedTime: '09:00'},
      'goal:g:dUpcoming': {title: 'قريبًا', sourceLabel: 'المؤمن القوي', confirmedDate: UPCOMING, confirmedTime: '09:00'},
    };
    const today = filterGoalTasksForAgenda([goal], schedules, 'daily', 'today', TODAY, TOMORROW);
    const tomorrow = filterGoalTasksForAgenda([goal], schedules, 'daily', 'tomorrow', TODAY, TOMORROW);
    const upcoming = filterGoalTasksForAgenda([goal], schedules, 'daily', 'upcoming', TODAY, TOMORROW);
    const overdue = filterGoalTasksForAgenda([goal], schedules, 'daily', 'overdue', TODAY, TOMORROW);

    expect(ids(today)).toEqual(['goal:g:dUnscheduled', 'goal:g:dYesterday', 'goal:g:dDoneYesterday']);
    expect(today.find(i => i.stepId === 'dYesterday')?.scheduledDate).toBe(TODAY);
    expect(today.find(i => i.stepId === 'dYesterday')?.stepPeriod).toBe('daily');
    expect(ids(tomorrow)).toEqual(['goal:g:dTomorrow']);
    expect(tomorrow[0].scheduledDate).toBe(TOMORROW);
    expect(ids(upcoming)).toEqual(['goal:g:dUpcoming']);
    expect(upcoming[0].scheduledDate).toBe(UPCOMING);
    expect(overdue).toEqual([]);
  });

  it('routes custom steps strictly by their own date, once only, and within the goal range', () => {
    const goal = goalWith(
      [
        {id: 'cToday', title: 'اليوم', period: 'custom', customDate: TODAY, done: {}},
        {id: 'cTomorrow', title: 'غدًا', period: 'custom', customDate: TOMORROW, done: {}},
        {id: 'cUpcoming', title: 'قريبًا', period: 'custom', customDate: UPCOMING, done: {}},
        {id: 'cOverdue', title: 'متأخرة', period: 'custom', customDate: '2026-12-01', done: {}},
        {id: 'cDone', title: 'منجزة سابقًا', period: 'custom', customDate: TODAY, done: {'2026-12-02': true}},
        {id: 'cOutOfRange', title: 'خارج المدة', period: 'custom', customDate: '2026-10-15', done: {}},
      ],
      {createdAt: '2026-11-01', targetDate: '2026-12-31'},
    );
    // The saved alert date must not move a custom step away from its own date.
    const schedules: Record<string, TaskSchedule> = {
      'goal:g:cToday': {title: 'اليوم', sourceLabel: 'المؤمن القوي', confirmedDate: TOMORROW, confirmedTime: '09:00'},
    };
    expect(ids(filterGoalTasksForAgenda([goal], schedules, 'daily', 'today', TODAY, TOMORROW))).toEqual(['goal:g:cToday']);
    expect(filterGoalTasksForAgenda([goal], schedules, 'daily', 'today', TODAY, TOMORROW)[0].scheduledDate).toBe(TODAY);
    expect(ids(filterGoalTasksForAgenda([goal], schedules, 'daily', 'tomorrow', TODAY, TOMORROW))).toEqual(['goal:g:cTomorrow']);
    expect(ids(filterGoalTasksForAgenda([goal], schedules, 'daily', 'upcoming', TODAY, TOMORROW))).toEqual(['goal:g:cUpcoming']);
    const overdue = filterGoalTasksForAgenda([goal], schedules, 'daily', 'overdue', TODAY, TOMORROW);
    expect(ids(overdue)).toEqual(['goal:g:cOverdue']);
    expect(overdue[0].scheduledDate).toBe('2026-12-01');
    expect(overdue[0].sourceLabel).toContain('متأخرة');
  });

  it('routes weekly, monthly and yearly steps by their due dates across today, tomorrow, upcoming and overdue', () => {
    const goal = goalWith([
      {id: 'w', title: 'أسبوعي', period: 'weekly', done: {}},
      {id: 'm', title: 'شهري', period: 'monthly', done: {}},
      {id: 'y', title: 'سنوي', period: 'yearly', done: {}},
    ]);
    expect(filterGoalTasksForAgenda([goal], {}, 'daily', 'today', TODAY, TOMORROW)).toEqual([]);
    const tomorrow = filterGoalTasksForAgenda([goal], {}, 'daily', 'tomorrow', TODAY, TOMORROW);
    expect(ids(tomorrow)).toEqual(['goal:g:w']);
    expect(tomorrow[0].scheduledDate).toBe(TOMORROW); // Friday end of the Saturday–Friday week

    const upcoming = filterGoalTasksForAgenda([goal], {}, 'daily', 'upcoming', TODAY, TOMORROW);
    expect(upcoming.map(i => [i.stepId, i.scheduledDate])).toEqual([
      ['w', '2026-12-11'],
      ['m', '2026-12-31'],
      ['y', '2026-12-31'],
    ]);

    const overdue = filterGoalTasksForAgenda([goal], {}, 'daily', 'overdue', TODAY, TOMORROW);
    expect(overdue.map(i => [i.stepId, i.scheduledDate])).toEqual([
      ['w', '2026-11-27'],
      ['m', '2026-11-30'],
    ]);
  });

  it('suppresses a periodic step only when its own period is done, not when an earlier period was done', () => {
    const prevWeekDone = goalWith([{id: 'w', title: 'أسبوعي', period: 'weekly', done: {'2026-11-21': true}}]);
    // 2026-12-02 belongs to the week starting 2026-11-28, so last week's completion must not hide it.
    const schedules: Record<string, TaskSchedule> = {
      'goal:g:w': {title: 'أسبوعي', sourceLabel: 'المؤمن القوي', confirmedDate: '2026-12-02', confirmedTime: '10:00'},
    };
    expect(ids(filterGoalTasksForAgenda([prevWeekDone], schedules, 'daily', 'upcoming', TODAY, TOMORROW))).toEqual(['goal:g:w']);

    const currentWeekDone = goalWith([{id: 'w', title: 'أسبوعي', period: 'weekly', done: {'2026-11-28': true}}]);
    const currentSchedules: Record<string, TaskSchedule> = {
      'goal:g:w': {title: 'أسبوعي', sourceLabel: 'المؤمن القوي', confirmedDate: TOMORROW, confirmedTime: '10:00'},
    };
    expect(filterGoalTasksForAgenda([currentWeekDone], currentSchedules, 'daily', 'tomorrow', TODAY, TOMORROW)).toEqual([]);
  });

  it('shows matching weekly and monthly steps in their period tabs with the current due date and hides completed or out-of-range goals', () => {
    const goal = goalWith([
      {id: 'd', title: 'يومي', period: 'daily', done: {}},
      {id: 'w', title: 'أسبوعي', period: 'weekly', done: {}},
      {id: 'm', title: 'شهري', period: 'monthly', done: {}},
    ]);
    const weekly = filterGoalTasksForAgenda([goal], {}, 'weekly', 'today', TODAY, TOMORROW);
    const monthly = filterGoalTasksForAgenda([goal], {}, 'monthly', 'today', TODAY, TOMORROW);
    expect(weekly.map(i => [i.stepId, i.scheduledDate])).toEqual([['w', goalStepDueDate(goal.steps![1], new Date(`${TODAY}T12:00:00`))]]);
    expect(monthly.map(i => [i.stepId, i.scheduledDate])).toEqual([['m', '2026-12-31']]);

    const doneWeekly = goalWith([{id: 'w', title: 'أسبوعي', period: 'weekly', done: {'2026-11-28': true}}]);
    expect(filterGoalTasksForAgenda([doneWeekly], {}, 'weekly', 'today', TODAY, TOMORROW)).toEqual([]);
    const expired = goalWith([{id: 'w', title: 'أسبوعي', period: 'weekly', done: {}}], {targetDate: '2026-12-02'});
    expect(filterGoalTasksForAgenda([expired], {}, 'weekly', 'today', TODAY, TOMORROW)).toEqual([]);
  });

  it('lists only current-period completed goal steps in the done section and removes them on undo', () => {
    const steps: GoalStep[] = [
      {id: 'dDone', title: 'يومي منجز', period: 'daily', done: {[TODAY]: true}},
      {id: 'dOld', title: 'يومي قديم', period: 'daily', done: {'2026-12-02': true}},
      {id: 'cDoneToday', title: 'مخصص منجز اليوم', period: 'custom', customDate: TODAY, done: {[TODAY]: true}},
      {id: 'cDueTodayDone', title: 'مخصص مستحق اليوم', period: 'custom', customDate: TODAY, done: {'2026-12-02': true}},
      {id: 'cDoneOtherDay', title: 'مخصص منجز اليوم لموعد آخر', period: 'custom', customDate: TOMORROW, done: {[TODAY]: true}},
      {id: 'cDoneEarlier', title: 'مخصص منجز سابقًا', period: 'custom', customDate: TOMORROW, done: {'2026-12-02': true}},
      {id: 'wDone', title: 'أسبوعي منجز', period: 'weekly', done: {'2026-11-28': true}},
      {id: 'wOld', title: 'أسبوعي سابق', period: 'weekly', done: {'2026-11-21': true}},
      {id: 'mDone', title: 'شهري منجز', period: 'monthly', done: {'2026-12': true}},
      {id: 'mOld', title: 'شهري سابق', period: 'monthly', done: {'2026-11': true}},
    ];
    const goals = [goalWith(steps)];
    expect(ids(doneGoalStepsForAgenda(goals, 'daily', TODAY))).toEqual([
      'goal:g:dDone',
      'goal:g:cDoneToday',
      'goal:g:cDueTodayDone',
      'goal:g:cDoneOtherDay',
    ]);
    expect(ids(doneGoalStepsForAgenda(goals, 'weekly', TODAY))).toEqual(['goal:g:wDone']);
    expect(ids(doneGoalStepsForAgenda(goals, 'monthly', TODAY))).toEqual(['goal:g:mDone']);

    const afterUndo = [{...goals[0], steps: steps.map(step => (step.id === 'dDone' || step.id === 'cDueTodayDone' ? setGoalStepDone(step, false, NOW) : step))}];
    expect(ids(doneGoalStepsForAgenda(afterUndo, 'daily', TODAY))).toEqual([
      'goal:g:cDoneToday',
      'goal:g:cDoneOtherDay',
    ]);
  });
});
