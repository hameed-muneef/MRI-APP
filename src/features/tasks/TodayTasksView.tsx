import {Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {AlertCircle, Bell, BellOff, BellRing, CalendarClock, CheckCircle2, Clock3, MoreHorizontal, RotateCcw} from 'lucide-react';
import type {Period, Task, TaskSchedule, Wird} from '../../app-state';
import type {Goal} from '../../goal-plan';
import {goalStepCompletionKey, goalSteps} from '../../goal-plan';
import {TaskTimeSelect} from '../../TaskTimeSelect';
import {dateLabel, timeLabel} from '../../day-timing';
import {localDateKey} from '../../day-tracking';
import '../../weekly-planning.css';
import {isTaskDone, markTaskDone} from '../../task-periods';
import {NOTIFICATIONS_CHANGED_EVENT, notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import {loadPrefs} from '../../notifications/prefs-store';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  getTaskNotificationSettings,
  type NotificationPreference,
} from '../../notifications/types';
import type {CourseCoach} from '../../coach/course';
import {isAgendaScheduleMissed, orderTodayAgendaItems} from './agenda-order';
import {
  type AgendaTab,
  type DailySubFilter,
  dateAfterKey,
  effectiveTaskScheduleDate,
  effectiveWirdScheduleDate,
  filterGoalTasksForAgenda,
  filterTasksForAgenda,
  filterWirdsForAgenda,
  formatAgendaSourceLabel,
  goalCompletionDateFor,
  sortNonTodayAgendaItems,
} from './agenda-logic';
import TodayRemindersBlock from './TodayRemindersBlock';
import TodayWirdsBlock from './TodayWirdsBlock';
import type {CoachSettings} from '../../coach/types';
import type {WirdWithCoach} from '../../coach/habit';
import type {AchievementEntry} from '../../achievement/log';
import type {DayPlan} from '../../DayPlanner';
import type {DayRecords} from '../../day-tracking';
import type {MemorizationPassage} from '../../quran/types';
import {toLatinDigits} from '../../lib/ui-numbers';
import {periodKey} from '../../wird-periods';

const toAr = (n: number | string) => toLatinDigits(n);

const LEAD_OPTIONS = [
  {value: 0, label: 'عند الموعد', fullLabel: 'عند الموعد فقط (0 د)'},
  {value: 5, label: 'قبل 5 د', fullLabel: 'قبل 5 دقائق'},
  {value: 10, label: 'قبل 10 د', fullLabel: 'قبل 10 دقائق'},
  {value: 15, label: 'قبل 15 د', fullLabel: 'قبل 15 دقيقة'},
  {value: 30, label: 'قبل 30 د', fullLabel: 'قبل 30 دقيقة'},
  {value: 60, label: 'قبل ساعة', fullLabel: 'قبل ساعة (60 د)'},
];

const AGENDA_SUBTITLE: Record<AgendaTab, string> = {
  daily: 'مهام اليوم والأوراد والمواعيد القريبة',
  weekly: 'مهام وأوراد وخطوات هذا الأسبوع',
  monthly: 'مهام وأوراد وخطوات هذا الشهر',
};

const AGENDA_TABS: AgendaTab[] = ['daily', 'weekly', 'monthly'];
const AGENDA_TAB_IDS: Record<AgendaTab, string> = {
  daily: 'agenda-tab-daily',
  weekly: 'agenda-tab-weekly',
  monthly: 'agenda-tab-monthly',
};
const AGENDA_PANEL_ID = 'agenda-panel';

type Props = {
  tasks: Task[];
  goals: Goal[];
  taskSchedules: Record<string, TaskSchedule>;
  onTaskSchedules: (schedules: Record<string, TaskSchedule>) => void;
  onTasks: (tasks: Task[]) => void;
  onGoals: (goals: Goal[]) => void;
  onQuranTaskComplete?: (taskId: string) => void;
  onOpenHifzTask?: (hifz: NonNullable<Task['hifz']>) => void;
  onOpenPlanTask?: (task: Task) => void;
  onBack: () => void;
  notify?: (message: string) => void;
  onOpenNotificationSettings?: () => void;
  courseCoach?: CourseCoach;
  coachSettings?: CoachSettings;
  wirds?: Wird[];
  prayers?: Record<string, string>;
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  onCourseCoach?: (coach: CourseCoach) => void;
  onCoachSettings?: (settings: CoachSettings) => void;
  onCompleteWird?: (wirdId: string) => void;
  onCompletePlanDay?: (task: Task) => Promise<'advanced' | 'stale' | 'failed'>;
  onUpdateWird?: (wird: WirdWithCoach) => void;
  onOpenQuran?: () => void;
  onOpenWirds?: () => void;
};

export default function TodayTasksView({
  tasks,
  wirds,
  onCompleteWird,
  goals,
  taskSchedules,
  onTaskSchedules,
  onTasks,
  onGoals,
  onQuranTaskComplete,
  onOpenHifzTask,
  onOpenPlanTask,
  onBack,
  onOpenNotificationSettings,
  onCompletePlanDay,
  onOpenWirds,
}: Props) {
  const [agendaTab, setAgendaTab] = useState<AgendaTab>('daily');
  const [dailyFilter, setDailyFilter] = useState<DailySubFilter>('today');
  const [timeByTask, setTimeByTask] = useState<Record<string, string>>({});
  const [dateByTask, setDateByTask] = useState<Record<string, string>>({});
  const [notifyDraftByTask, setNotifyDraftByTask] = useState<Record<string, boolean>>({});
  const [leadDraftByTask, setLeadDraftByTask] = useState<Record<string, number | undefined>>({});
  const [alarmDraftByTask, setAlarmDraftByTask] = useState<Record<string, boolean>>({});
  const [openScheduleId, setOpenScheduleId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [undo, setUndo] = useState<{label: string; before?: Task[]; beforeGoals?: Goal[]} | null>(null);
  const [confirmDone, setConfirmDone] = useState<Task | null>(null);

  const [prefs, setPrefs] = useState<NotificationPreference>(DEFAULT_NOTIFICATION_PREFERENCE);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void loadPrefs().then(({prefs: loaded}) => {
        if (active) setPrefs(loaded);
      });
    };
    sync();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    };
  }, []);

  const taskSettings = getTaskNotificationSettings(prefs);

  // الساعة الحية تُحدّث كل 20 ثانية ويُشتق منها اليوم والغد لتجاوز منتصف الليل تلقائيًا
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 20000);
    return () => window.clearInterval(id);
  }, []);

  const nowDate = useMemo(() => new Date(clock), [clock]);
  const now = localDateKey(nowDate);
  const tomorrow = useMemo(() => dateAfterKey(now, 1), [now]);

  const currentTime = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const timeOfTask = (schedule?: {initialTime?: string; confirmedTime?: string}) =>
    schedule?.confirmedTime ?? schedule?.initialTime ?? '';

  const safeWirds = useMemo(() => wirds ?? [], [wirds]);

  const items = useMemo(
    () => filterTasksForAgenda(tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate),
    [tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate],
  );

  const goalTasks = useMemo(
    () => filterGoalTasksForAgenda(goals, taskSchedules, agendaTab, dailyFilter, now, tomorrow),
    [goals, taskSchedules, agendaTab, dailyFilter, now, tomorrow],
  );

  const activeWirds = useMemo(
    () => filterWirdsForAgenda(safeWirds, tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate),
    [safeWirds, tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate],
  );

  const tabCounts = useMemo(() => {
    const dailyCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'today', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'today', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'today', now, tomorrow, nowDate).length;
    const tomorrowCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'tomorrow', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'tomorrow', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'tomorrow', now, tomorrow, nowDate).length;
    const overdueCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'overdue', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'overdue', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'overdue', now, tomorrow, nowDate).length;
    const upcomingCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'upcoming', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'upcoming', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'upcoming', now, tomorrow, nowDate).length;
    const weeklyCount =
      filterTasksForAgenda(tasks, taskSchedules, 'weekly', 'today', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'weekly', 'today', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'weekly', 'today', now, tomorrow, nowDate).length;
    const monthlyCount =
      filterTasksForAgenda(tasks, taskSchedules, 'monthly', 'today', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'monthly', 'today', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'monthly', 'today', now, tomorrow, nowDate).length;
    return {
      daily: dailyCount,
      tomorrow: tomorrowCount,
      overdue: overdueCount,
      upcoming: upcomingCount,
      weekly: weeklyCount,
      monthly: monthlyCount,
    };
  }, [tasks, goals, safeWirds, taskSchedules, now, tomorrow, nowDate]);

  const baseItems = useMemo(() => [...items, ...goalTasks], [items, goalTasks]);
  const isTodayView = agendaTab === 'daily' && dailyFilter === 'today';

  const orderedToday = useMemo(() => {
    if (!isTodayView) return null;
    return orderTodayAgendaItems(
      baseItems.map(item => {
        const sch = taskSchedules[item.id];
        return {id: item.id, time: sch?.confirmedTime ?? sch?.initialTime ?? ''};
      }),
      nowDate,
      4,
    );
  }, [isTodayView, baseItems, taskSchedules, nowDate]);

  const itemById = useMemo(() => new Map(baseItems.map(item => [item.id, item])), [baseItems]);
  const nextUpItems = orderedToday ? orderedToday.nextUp.map(r => itemById.get(r.id)!).filter(Boolean) : [];
  const laterTodayItems = orderedToday ? orderedToday.laterToday.map(r => itemById.get(r.id)!).filter(Boolean) : [];
  const untimedItems = orderedToday ? orderedToday.untimedIds.map(id => itemById.get(id)!).filter(Boolean) : [];
  const missedItems = orderedToday ? orderedToday.missed.map(r => itemById.get(r.id)!).filter(Boolean) : [];

  const allItems = useMemo(
    () => (isTodayView ? [...nextUpItems, ...laterTodayItems, ...untimedItems, ...missedItems] : sortNonTodayAgendaItems(baseItems, taskSchedules)),
    [isTodayView, nextUpItems, laterTodayItems, untimedItems, missedItems, baseItems, taskSchedules],
  );

  const laterHeadingAt = nextUpItems.length;
  const untimedHeadingAt = nextUpItems.length + laterTodayItems.length;
  const missedHeadingAt = nextUpItems.length + laterTodayItems.length + untimedItems.length;

  const source = (task: Task & {sourceLabel?: string}) =>
    task.sourceLabel ?? formatAgendaSourceLabel(task);

  const needsConfirm = (task: Task) => task.plan?.kind === 'day' || Boolean(task.hifz);
  const confirmTriggerRef = useRef<HTMLElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const confirmBoxRef = useRef<HTMLDivElement | null>(null);

  const requestComplete = (task: Task) => {
    if (needsConfirm(task)) {
      confirmTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setUndo(null);
      setConfirmDone(task);
      setNotice('');
      return;
    }
    complete(task);
  };

  const closeConfirm = () => {
    setConfirmDone(null);
    const trigger = confirmTriggerRef.current;
    confirmTriggerRef.current = null;
    if (trigger && trigger.isConnected) trigger.focus();
  };

  useEffect(() => {
    if (!confirmDone) return;
    confirmBoxRef.current?.scrollIntoView({block: 'center'});
    confirmButtonRef.current?.focus();
  }, [confirmDone]);

  const confirmComplete = async (task: Task) => {
    setConfirmDone(null);
    setUndo(null);
    confirmTriggerRef.current = null;
    if (task.plan?.kind === 'day') {
      const result = onCompletePlanDay ? await onCompletePlanDay(task) : 'failed';
      if (result === 'stale') {
        setNotice(`لم يتغيّر شيء: «${task.title}» لم يعد مقرر اليوم الحالي في الخطة.`);
        return;
      }
      if (result === 'failed') {
        setNotice('تعذّر تقديم الخطة، فلم يتغيّر شيء. حاول مرة أخرى.');
        return;
      }
    }
    if (task.plan?.kind !== 'day') onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, true, nowDate) : item)));
    notifyNativePrefsChanged();
    setNotice(task.plan?.kind === 'day'
      ? `تم تسجيل إنجاز «${task.title}» وتقدّمت الخطة.`
      : `تم تسجيل إنجاز «${task.title}» في سجل الإنجاز.`);
  };

  const complete = (task: Task) => {
    setUndo({label: task.title, before: tasks});
    onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, true, nowDate) : item)));
    if (task.id.startsWith('quran:')) onQuranTaskComplete?.(task.id);
    if (openScheduleId === task.id) closeSchedule(task.id);
    notifyNativePrefsChanged();
  };

  const completeGoal = (goalId: string, stepId: string, stepTitle: string, scheduledDate?: string) => {
    const completionDate = goalCompletionDateFor(scheduledDate, nowDate);
    setUndo({label: stepTitle, beforeGoals: goals});
    onGoals(
      goals.map(goal =>
        goal.id === goalId
          ? {
              ...goal,
              steps: goalSteps(goal).map(step =>
                step.id === stepId
                  ? {...step, done: {...step.done, [goalStepCompletionKey(step, completionDate)]: true}}
                  : step,
              ),
            }
          : goal,
      ),
    );
    if (openScheduleId === `goal:${goalId}:${stepId}`) closeSchedule(`goal:${goalId}:${stepId}`);
    notifyNativePrefsChanged();
  };

  const handleCompleteWird = (wirdId: string, title: string) => {
    onCompleteWird?.(wirdId);
    notifyNativePrefsChanged();
    setNotice(`تم تسجيل إنجاز «${title}» في سجل الإنجاز.`);
  };

  const handleScheduleWird = (
    wirdId: string,
    title: string,
    period: Period,
    payload: {date: string; time: string; notifyEnabled: boolean},
  ) => {
    const id = `wird-task-${wirdId}`;
    const existing = taskSchedules[id];
    const periodLabel = period === 'daily' ? 'ورد يومي' : period === 'weekly' ? 'ورد أسبوعي' : 'ورد شهري';
    onTaskSchedules({
      ...taskSchedules,
      [id]: {
        ...existing,
        title,
        sourceLabel: periodLabel,
        initialDate: payload.date,
        initialTime: payload.time,
        confirmedDate: payload.date,
        confirmedTime: payload.time,
        initialSlot: undefined,
        confirmedSlot: undefined,
        notifyEnabled: payload.notifyEnabled,
      },
    });
    notifyNativePrefsChanged();
    setNotice(`تمت جدولة «${title}» بتاريخ ${dateLabel(payload.date)} الساعة ${timeLabel(payload.time)}.`);
  };

  // إغلاق لوحة الجدولة يمسح جميع المسودات، فتبدأ إعادة الفتح من الحالة المحفوظة بدقة
  const closeSchedule = (id: string) => {
    setOpenScheduleId(null);
    setDateByTask(current => { const next = {...current}; delete next[id]; return next; });
    setTimeByTask(current => { const next = {...current}; delete next[id]; return next; });
    setNotifyDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
    setLeadDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
    setAlarmDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
  };

  const confirmSchedule = (id: string, title: string, sourceLabel: string, fallbackDate?: string) => {
    const existing = taskSchedules[id];
    const existingDate = fallbackDate ?? existing?.confirmedDate ?? existing?.initialDate;
    const missed = isAgendaScheduleMissed(
      existingDate,
      existing?.confirmedTime ?? existing?.initialTime,
      now,
      nowDate,
    );
    const date =
      dateByTask[id] ??
      (missed ? now : existingDate) ??
      (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now);
    const time = timeByTask[id] ?? ((missed ? '' : timeOfTask(existing)) || currentTime());
    const notifyEnabled = notifyDraftByTask[id] ?? existing?.notifyEnabled ?? true;
    const remindBeforeMinutes = id in leadDraftByTask ? leadDraftByTask[id] : existing?.remindBeforeMinutes;
    const alarmMode = alarmDraftByTask[id] ?? existing?.alarmMode === true;
    onTaskSchedules({
      ...taskSchedules,
      [id]: {
        ...existing,
        title,
        sourceLabel,
        initialDate: date,
        initialTime: time,
        confirmedDate: date,
        confirmedTime: time,
        initialSlot: undefined,
        confirmedSlot: undefined,
        notifyEnabled,
        remindBeforeMinutes,
        alarmMode: alarmMode ? true : undefined,
      },
    });
    notifyNativePrefsChanged();
    closeSchedule(id);
    setNotice(`تم تأكيد جدولة «${title}» بتاريخ ${dateLabel(date)} الساعة ${timeLabel(time)}.`);
  };

  const toggleItemNotify = (id: string, title: string) => {
    const existing = taskSchedules[id];
    const current = notifyDraftByTask[id] ?? existing?.notifyEnabled ?? true;
    const next = !current;
    setNotifyDraftByTask(prev => ({...prev, [id]: next}));
    if (existing) {
      onTaskSchedules({
        ...taskSchedules,
        [id]: {...existing, notifyEnabled: next},
      });
      notifyNativePrefsChanged();
      setNotice(next ? `تم تفعيل تنبيه «${title}».` : `تم إيقاف تنبيه «${title}».`);
    } else {
      setNotice(next ? `سيُفعَّل تنبيه «${title}» عند حفظ موعده.` : `سيُوقف تنبيه «${title}» عند حفظ موعده.`);
    }
  };

  const toggleItemAlarm = (id: string, title: string) => {
    const existing = taskSchedules[id];
    const next = !(alarmDraftByTask[id] ?? existing?.alarmMode === true);
    setAlarmDraftByTask(prev => ({...prev, [id]: next}));
    if (existing) {
      onTaskSchedules({...taskSchedules, [id]: {...existing, alarmMode: next ? true : undefined}});
      notifyNativePrefsChanged();
      setNotice(next ? `سيرنّ تنبيه «${title}» بنمط منبه.` : `عاد تنبيه «${title}» إلى الإشعار العادي.`);
    } else {
      setNotice(next ? `سيرنّ تنبيه «${title}» بنمط منبه عند حفظ موعده.` : `سيعود تنبيه «${title}» إلى الإشعار العادي عند حفظ موعده.`);
    }
  };

  const changeItemLeadMinutes = (id: string, title: string, rawValue: string) => {
    const parsed = rawValue === '' ? undefined : Number(rawValue);
    setLeadDraftByTask(prev => ({...prev, [id]: parsed}));
    const existing = taskSchedules[id];
    if (existing) {
      onTaskSchedules({
        ...taskSchedules,
        [id]: {...existing, remindBeforeMinutes: parsed},
      });
      notifyNativePrefsChanged();
      setNotice(
        parsed === undefined
          ? `استعاد «${title}» توقيت التنبيه الافتراضي.`
          : parsed === 0
            ? `سيُنبّه لـ «${title}» عند الموعد.`
            : `سيُنبّه لـ «${title}» قبل الموعد بـ ${toAr(parsed)} دقيقة.`,
      );
    } else {
      setNotice(
        parsed === undefined
          ? `سيُطبَّق توقيت التنبيه الافتراضي لـ «${title}» عند حفظ موعده.`
          : `سيُطبَّق توقيت التنبيه لـ «${title}» عند حفظ موعده.`,
      );
    }
  };

  const globalPaused = !prefs.global_enabled || prefs.dnd_enabled || prefs.categories?.task === false;
  const activeSummary =
    globalPaused || !taskSettings.enabled
      ? 'تذكير الأجندة موقوف حاليًا'
      : taskSettings.remind_before_minutes > 0
        ? `تذكير قبل الموعد بـ ${toAr(taskSettings.remind_before_minutes)} دقيقة`
        : 'تذكير عند حلول الموعد';

  const doneInActivePeriod = useMemo(
    () =>
      tasks.filter(
        task => task.period === agendaTab && isTaskDone(task, nowDate) && !task.plan && !task.hifz && !task.id.startsWith('quran:'),
      ),
    [tasks, agendaTab, nowDate],
  );

  const doneWirdsInView = useMemo(() => {
    const withTask = new Set(tasks.map(task => task.id));
    return safeWirds.filter(wird => {
      if (wird.period !== agendaTab || wird.target < 1 || withTask.has(`wird-task-${wird.id}`)) return false;
      if (wird.periodKey !== periodKey(wird.period, nowDate) || wird.count < wird.target) return false;
      if (agendaTab !== 'daily') return true;
      const effDate = effectiveWirdScheduleDate(wird, taskSchedules[`wird-task-${wird.id}`], now);
      return !effDate || effDate === now;
    });
  }, [safeWirds, tasks, agendaTab, nowDate, taskSchedules, now]);

  const remainingInView = allItems.length + activeWirds.length;
  const showProgressStrip = agendaTab !== 'daily' || dailyFilter === 'today';
  const progressDone = doneInActivePeriod.length + doneWirdsInView.length;
  const progressTotal = remainingInView + progressDone;
  const progressRatio = progressTotal > 0 ? Math.min(1, progressDone / progressTotal) : 0;

  const selectAgendaTab = (next: AgendaTab) => {
    setAgendaTab(next);
    setOpenScheduleId(null);
    setNotice('');
  };

  const onAgendaTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = AGENDA_TABS.indexOf(agendaTab);
    let nextIndex = index;
    if (event.key === 'ArrowLeft') nextIndex = (index + 1) % AGENDA_TABS.length;
    else if (event.key === 'ArrowRight') nextIndex = (index - 1 + AGENDA_TABS.length) % AGENDA_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = AGENDA_TABS.length - 1;
    else return;
    event.preventDefault();
    selectAgendaTab(AGENDA_TABS[nextIndex]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };

  return (
    <div className="today-tasks-view agenda-view">
      <header className="page-intro agenda-header">
        <span className="eyebrow">تنظيم اليوم والعبادة</span>
        <h1>الأجندة</h1>
        <p>{AGENDA_SUBTITLE[agendaTab]}</p>
      </header>

      <div
        className="agenda-period-tabs"
        role="tablist"
        aria-label="نطاق الأجندة"
        aria-orientation="horizontal"
        onKeyDown={onAgendaTabKeyDown}
      >
        <button
          type="button"
          role="tab"
          id={AGENDA_TAB_IDS.daily}
          aria-controls={AGENDA_PANEL_ID}
          aria-selected={agendaTab === 'daily'}
          tabIndex={agendaTab === 'daily' ? 0 : -1}
          className={agendaTab === 'daily' ? 'selected' : ''}
          onClick={() => selectAgendaTab('daily')}
        >
          <span>يومي</span>
          {tabCounts.daily > 0 && <span className="agenda-tab-badge">{toAr(tabCounts.daily)}</span>}
        </button>
        <button
          type="button"
          role="tab"
          id={AGENDA_TAB_IDS.weekly}
          aria-controls={AGENDA_PANEL_ID}
          aria-selected={agendaTab === 'weekly'}
          tabIndex={agendaTab === 'weekly' ? 0 : -1}
          className={agendaTab === 'weekly' ? 'selected' : ''}
          onClick={() => selectAgendaTab('weekly')}
        >
          <span>أسبوعي</span>
          {tabCounts.weekly > 0 && <span className="agenda-tab-badge">{toAr(tabCounts.weekly)}</span>}
        </button>
        <button
          type="button"
          role="tab"
          id={AGENDA_TAB_IDS.monthly}
          aria-controls={AGENDA_PANEL_ID}
          aria-selected={agendaTab === 'monthly'}
          tabIndex={agendaTab === 'monthly' ? 0 : -1}
          className={agendaTab === 'monthly' ? 'selected' : ''}
          onClick={() => selectAgendaTab('monthly')}
        >
          <span>شهري</span>
          {tabCounts.monthly > 0 && <span className="agenda-tab-badge">{toAr(tabCounts.monthly)}</span>}
        </button>
      </div>

      <section
        className="agenda-panel"
        id={AGENDA_PANEL_ID}
        role="tabpanel"
        aria-labelledby={AGENDA_TAB_IDS[agendaTab]}
      >
        {agendaTab === 'daily' && (
          <div className="today-task-filters agenda-subfilters" role="group" aria-label="عرض أجندة اليوم">
            <button
              type="button"
              aria-pressed={dailyFilter === 'today'}
              className={dailyFilter === 'today' ? 'active' : ''}
              onClick={() => {setDailyFilter('today'); setOpenScheduleId(null); setNotice('');}}
            >
              <span>مهام اليوم</span>
              {tabCounts.daily > 0 && <span className="agenda-sub-count">{toAr(tabCounts.daily)}</span>}
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'tomorrow'}
              className={dailyFilter === 'tomorrow' ? 'active' : ''}
              onClick={() => {setDailyFilter('tomorrow'); setOpenScheduleId(null); setNotice('');}}
            >
              <span>غدًا</span>
              {tabCounts.tomorrow > 0 && <span className="agenda-sub-count">{toAr(tabCounts.tomorrow)}</span>}
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'overdue'}
              className={`${dailyFilter === 'overdue' ? 'active' : ''}${tabCounts.overdue > 0 ? ' has-alert' : ''}`.trim()}
              onClick={() => {setDailyFilter('overdue'); setOpenScheduleId(null); setNotice('');}}
            >
              <span>متأخرة</span>
              {tabCounts.overdue > 0 && <span className="agenda-sub-count">{toAr(tabCounts.overdue)}</span>}
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'upcoming'}
              className={dailyFilter === 'upcoming' ? 'active' : ''}
              onClick={() => {setDailyFilter('upcoming'); setOpenScheduleId(null); setNotice('');}}
            >
              <span>قادمة</span>
              {tabCounts.upcoming > 0 && <span className="agenda-sub-count">{toAr(tabCounts.upcoming)}</span>}
            </button>
          </div>
        )}

        {showProgressStrip && progressTotal > 0 && (
          <div className="agenda-summary-strip" aria-label="ملخص إنجاز الفترة">
            <div className="agenda-summary-row">
              <div className="agenda-summary-copy">
                <strong className="agenda-nums">
                  {remainingInView === 0
                    ? 'أتممت كل مهام هذه الفترة'
                    : `متبقّي ${toAr(remainingInView)} ${remainingInView === 1 ? 'مهمة' : 'مهام'}`}
                </strong>
                <span className="agenda-summary-meta agenda-nums">
                  <span>أُنجز {toAr(progressDone)} من {toAr(progressTotal)}</span>
                  {isTodayView && missedItems.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="agenda-summary-warn">فات وقت {toAr(missedItems.length)} اليوم</span>
                    </>
                  )}
                </span>
              </div>
              {isTodayView && tabCounts.overdue > 0 && (
                <button
                  type="button"
                  className="agenda-overdue-jump"
                  onClick={() => {setDailyFilter('overdue'); setOpenScheduleId(null); setNotice('');}}
                >
                  <AlertCircle size={14} aria-hidden="true"/>
                  <span>متأخرة ({toAr(tabCounts.overdue)})</span>
                </button>
              )}
            </div>
            <div className="progress-track agenda-progress-track" aria-hidden="true">
              <div style={{width: `${Math.round(progressRatio * 100)}%`}} />
            </div>
          </div>
        )}

        {undo && (
          <div className="agenda-banner agenda-undo-notice" role="status">
            <span>تم تسجيل إنجاز «{undo.label}» في سجل الإنجاز.</span>
            <div className="agenda-banner-actions">
              <button
                type="button"
                className="soft-btn"
                onClick={() => {
                  if (undo.before) onTasks(undo.before);
                  if (undo.beforeGoals) onGoals(undo.beforeGoals);
                  setUndo(null);
                  notifyNativePrefsChanged();
                }}
              >
                <RotateCcw size={14} aria-hidden="true"/>
                <span>تراجع</span>
              </button>
              <button type="button" className="soft-btn agenda-dismiss-btn" aria-label="إغلاق" onClick={() => setUndo(null)}>✕</button>
            </div>
          </div>
        )}

        {confirmDone && (
          <div
            ref={confirmBoxRef}
            className="notif-confirm agenda-confirm-box"
            role="alertdialog"
            aria-modal="true"
            aria-label="تأكيد إنجاز المقرر"
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeConfirm(); } }}
          >
            <p className="small">
              {confirmDone.plan?.kind === 'day'
                ? 'تأكيد الإنجاز دون تسميع؟ لن تُجدول مراجعة، ولا يمكن التراجع.'
                : 'تأكيد الإنجاز؟ لن تُسجَّل جلسة تسميع ولن تُجدول مراجعة.'}
            </p>
            <div className="notif-confirm-actions">
              <button type="button" ref={confirmButtonRef} className="primary" onClick={() => { void confirmComplete(confirmDone); }}>نعم، اعتبره منجزًا</button>
              <button type="button" className="soft-btn" onClick={closeConfirm}>إلغاء</button>
            </div>
          </div>
        )}

        {notice && <p className="agenda-banner agenda-notice" role="status">{notice}</p>}

        {isTodayView && <TodayRemindersBlock/>}

        {activeWirds.length > 0 && (
          <TodayWirdsBlock
            wirds={safeWirds}
            filteredWirds={activeWirds}
            tasks={tasks}
            period={agendaTab}
            todayDate={now}
            nowMs={clock}
            taskSchedules={taskSchedules}
            onScheduleWird={handleScheduleWird}
            onComplete={handleCompleteWird}
            onOpenWirds={onOpenWirds}
          />
        )}

        {allItems.length === 0 ? (
          activeWirds.length === 0 && (
            <div className="agenda-empty">
              <CheckCircle2 size={26} aria-hidden="true"/>
              <strong>
                {agendaTab === 'daily'
                  ? dailyFilter === 'today'
                    ? 'يومك منجز ومرتب'
                    : dailyFilter === 'tomorrow'
                      ? 'غدًا خالٍ من المهام'
                      : dailyFilter === 'upcoming'
                        ? 'لا مواعيد قادمة بعد غدٍ'
                        : 'لا توجد مهام متأخرة'
                  : agendaTab === 'weekly'
                    ? 'أسبوعك منجز ومرتب'
                    : 'شهرك منجز ومرتب'}
              </strong>
              <p className="muted">
                {agendaTab === 'daily'
                  ? dailyFilter === 'today'
                    ? 'أحسنت! لا توجد مهام متبقية لليوم.'
                    : dailyFilter === 'tomorrow'
                      ? 'لا توجد مهام مجدولة لغدٍ بعد.'
                      : dailyFilter === 'upcoming'
                        ? 'لا توجد مهام مجدولة بعد غدٍ.'
                        : 'كل مواعيدك السابقة في مسارها الصحيح.'
                  : agendaTab === 'weekly'
                    ? 'أحسنت! لا توجد مهام متبقية لهذا الأسبوع.'
                    : 'أحسنت! لا توجد مهام متبقية لهذا الشهر.'}
              </p>
            </div>
          )
        ) : (
          <>
          {isTodayView && allItems.length > 0 && (() => {
            const next = (nextUpItems[0] ?? untimedItems[0] ?? laterTodayItems[0] ?? missedItems[0]) as Task & {goalId?: string; stepId?: string};
            if (!next) return null;
            const nextSchedule = taskSchedules[next.id];
            const nextTime = nextSchedule?.confirmedTime ?? nextSchedule?.initialTime ?? '';
            return (
              <div className="agenda-nextup-strip">
                <div className="agenda-nextup-copy">
                  <span className="agenda-nextup-eyebrow">التالي</span>
                  <strong className="agenda-nextup-title">{next.title}</strong>
                  <span className="agenda-nextup-meta agenda-nums">{nextTime ? timeLabel(nextTime) : 'بلا وقت محدد'}</span>
                </div>
                <button
                  type="button"
                  className="agenda-nextup-done"
                  aria-label={`إنجاز ${next.title}`}
                  onClick={() => (next.goalId && next.stepId
                    ? completeGoal(next.goalId, next.stepId, next.title, next.scheduledDate)
                    : requestComplete(next as Task))}
                >
                  <CheckCircle2 size={16} aria-hidden="true"/>
                  <span>إنجاز</span>
                </button>
              </div>
            );
          })()}
          <ul className="today-task-list">
            {allItems.map((item, index) => {
              const isGoal = 'goalId' in item;
              const itemSource = source(item as Task & {sourceLabel?: string});
              const schedule = taskSchedules[item.id];
              const itemNotifyEnabled = notifyDraftByTask[item.id] ?? schedule?.notifyEnabled ?? true;
              const itemLeadMinutes = item.id in leadDraftByTask ? leadDraftByTask[item.id] : schedule?.remindBeforeMinutes;
              const itemAlarmMode = alarmDraftByTask[item.id] ?? schedule?.alarmMode === true;
              const effectiveLead = itemLeadMinutes ?? taskSettings.remind_before_minutes;
              const scheduledDate = isGoal
                ? (schedule?.confirmedDate ?? schedule?.initialDate ?? item.scheduledDate)
                : (effectiveTaskScheduleDate(item as Task, schedule, now) ?? (item as Task).scheduledDate);
              const scheduledTime = schedule?.confirmedTime ?? schedule?.initialTime;
              const hasSchedule = Boolean(schedule?.confirmedDate ?? schedule?.initialDate ?? item.scheduledDate);
              const isOpen = openScheduleId === item.id;
              const menuOpen = openMenuId === item.id;

              const agendaMeta = isTodayView ? orderedToday?.metaById.get(item.id) : undefined;
              const isMissed =
                agendaMeta?.state === 'missed' ||
                (agendaTab === 'daily' && dailyFilter === 'overdue') ||
                (!isTodayView && isAgendaScheduleMissed(scheduledDate, scheduledTime, now, nowDate));

              return (
                <Fragment key={item.id}>
                  {isTodayView && nextUpItems.length > 0 && index === 0 && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>الأقرب الآن</span></li>
                  )}
                  {isTodayView && laterTodayItems.length > 0 && index === laterHeadingAt && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>مجدول لاحقًا اليوم</span></li>
                  )}
                  {isTodayView && untimedItems.length > 0 && index === untimedHeadingAt && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>مهام اليوم</span></li>
                  )}
                  {isTodayView && missedItems.length > 0 && index === missedHeadingAt && (
                    <li className="today-task-heading is-missed-heading"><span role="heading" aria-level={3}>فات وقتها اليوم</span></li>
                  )}
                  <li className={`today-task-card${isMissed ? ' is-missed' : ''}${isOpen ? ' is-schedule-open' : ''}${menuOpen ? ' is-menu-open' : ''}`}>
                    <div className="today-task-head">
                      <div className="today-task-info">
                        <strong className="today-task-title">{item.title}</strong>
                        <span className="today-task-source">
                          <span>{itemSource}</span>
                        </span>
                        {agendaMeta ? (
                          <span className={`today-task-nextup is-${agendaMeta.state}`} data-nextup={agendaMeta.state}>
                            <Clock3 size={12} aria-hidden="true"/>{' '}
                            {agendaMeta.state === 'missed' ? `فات وقتها · ${agendaMeta.label}` : agendaMeta.label}
                          </span>
                        ) : isMissed ? (
                          <span className="today-task-nextup is-missed" data-nextup="missed">
                            <Clock3 size={12} aria-hidden="true"/> فات وقتها
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className={`today-task-menu-btn${menuOpen ? ' is-open' : ''}`}
                        aria-label={`خيارات ${item.title}`}
                        aria-expanded={menuOpen}
                        aria-controls={`task-menu-${item.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? null : item.id)}
                      >
                        <MoreHorizontal size={18} aria-hidden="true"/>
                      </button>
                    </div>

                    {hasSchedule && scheduledDate && (
                      <div className="today-task-meta">
                        <span className="today-task-meta-item is-confirmed">
                          <CalendarClock size={13} aria-hidden="true"/>
                          <span>مجدول: <span className="agenda-nums">{dateLabel(scheduledDate)}{scheduledTime ? ` · ${timeLabel(scheduledTime)}` : ''}</span></span>
                        </span>
                        {schedule && (
                          <span className={`today-task-meta-item task-notify-meta ${itemNotifyEnabled ? 'active' : 'muted'}`}>
                            {itemNotifyEnabled ? <Bell size={13} aria-hidden="true"/> : <BellOff size={13} aria-hidden="true"/>}
                            <span>
                              {!itemNotifyEnabled
                                ? 'التنبيه موقوف'
                                : effectiveLead > 0
                                  ? `تنبيه قبل ${toAr(effectiveLead)} د`
                                  : 'تنبيه عند الموعد'}{itemNotifyEnabled && itemAlarmMode ? ' · منبه' : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="today-task-actions">
                      <button
                        type="button"
                        className="today-task-complete-btn"
                        aria-label={`إنجاز ${item.title}`}
                        onClick={() => (isGoal ? completeGoal(item.goalId, item.stepId, item.title, item.scheduledDate) : requestComplete(item as Task))}
                      >
                        <CheckCircle2 size={16} aria-hidden="true"/>
                        <span className="today-task-btn-label">إنجاز</span>
                      </button>

                      {menuOpen && (<div className="today-task-menu" id={`task-menu-${item.id}`} role="group" aria-label={`خيارات ${item.title}`}>
                      <button
                        type="button"
                        className={`soft-btn agenda-schedule-btn${isOpen ? ' is-open' : ''}`}
                        aria-label={isMissed ? 'إعادة جدولة' : hasSchedule ? 'تعديل الموعد' : 'جدولة'}
                        aria-expanded={isOpen}
                        aria-controls={`task-schedule-${item.id}`}
                        onClick={() => (openScheduleId === item.id ? closeSchedule(item.id) : setOpenScheduleId(item.id))}
                      >
                        <CalendarClock size={15} aria-hidden="true"/>
                        <span className="today-task-btn-label">{isMissed ? 'إعادة جدولة' : hasSchedule ? 'تعديل الموعد' : 'جدولة'}</span>
                      </button>

                      {(item as Task).plan && onOpenPlanTask && (
                        <button type="button" className="soft-btn agenda-extra-btn" onClick={() => onOpenPlanTask(item as Task)}>
                          {(item as Task).plan!.kind === 'day' ? 'ابدأ المقرر' : 'ابدأ المراجعة'}
                        </button>
                      )}
                      {(item as Task).hifz && onOpenHifzTask && (
                        <button type="button" className="soft-btn agenda-extra-btn" onClick={() => onOpenHifzTask((item as Task).hifz!)}>
                          ابدأ التسميع
                        </button>
                      )}
                      </div>)}
                    </div>

                    {isOpen && (
                      <div className="today-task-schedule" id={`task-schedule-${item.id}`}>
                        <div className="today-task-fields">
                          <label className="today-task-field today-task-field-date">
                            <span>التاريخ</span>
                            <input
                              type="date"
                              aria-label={`تاريخ جدولة ${item.title}`}
                              min={now}
                              value={dateByTask[item.id] ?? (isMissed ? now : scheduledDate) ?? (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now)}
                              onChange={event => setDateByTask(current => ({...current, [item.id]: event.target.value}))}
                            />
                          </label>

                          <label className="today-task-field today-task-field-time">
                            <span>الوقت</span>
                            <TaskTimeSelect
                              value={timeByTask[item.id] ?? ((isMissed ? '' : timeOfTask(taskSchedules[item.id])) || currentTime())}
                              label={`وقت جدولة ${item.title}`}
                              onChange={value => setTimeByTask(current => ({...current, [item.id]: value}))}
                            />
                          </label>

                          <div className="today-task-alert-row">
                            <label className="today-task-field today-task-field-lead">
                              <span>التنبيه</span>
                              <select
                                aria-label={`تنبيه قبل الموعد لـ ${item.title}`}
                                value={itemLeadMinutes === undefined ? '' : String(itemLeadMinutes)}
                                onChange={event => changeItemLeadMinutes(item.id, item.title, event.target.value)}
                              >
                                <option value="">الافتراضي ({toAr(taskSettings.remind_before_minutes)} د)</option>
                                {LEAD_OPTIONS.map(opt => (
                                  <option key={opt.value} value={String(opt.value)}>{opt.fullLabel}</option>
                                ))}
                              </select>
                            </label>

                            <button
                              type="button"
                              className={`today-task-notify-btn${itemNotifyEnabled ? ' is-on' : ''}`}
                              aria-pressed={itemNotifyEnabled}
                              aria-label={itemNotifyEnabled ? `إيقاف التنبيه لـ ${item.title}` : `تفعيل التنبيه لـ ${item.title}`}
                              onClick={() => toggleItemNotify(item.id, item.title)}
                            >
                              {itemNotifyEnabled ? <Bell size={15} aria-hidden="true"/> : <BellOff size={15} aria-hidden="true"/>}
                              <span>{itemNotifyEnabled ? 'مفعّل' : 'موقوف'}</span>
                            </button>
                          </div>
                        </div>

                        <label className="today-task-alarm-mode">
                          <input
                            type="checkbox"
                            checked={itemAlarmMode}
                            aria-label={`نمط منبه لـ ${item.title}`}
                            onChange={() => toggleItemAlarm(item.id, item.title)}
                          />
                          <span>نمط منبه (رنين متكرر)</span>
                        </label>

                        <div className="today-task-footer">
                          <button
                            type="button"
                            className="today-task-draft-btn"
                            onClick={() => closeSchedule(item.id)}
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            className="primary today-task-confirm-btn"
                            onClick={() => confirmSchedule(item.id, item.title, itemSource, scheduledDate)}
                          >
                            تأكيد الجدولة
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ul>
          </>
        )}

        {doneInActivePeriod.length > 0 && (
          <details className="today-tasks-done">
            <summary>
              <CheckCircle2 size={16} aria-hidden="true"/>
              <span>المنجزة ({toAr(doneInActivePeriod.length)})</span>
            </summary>
            <ul>
              {doneInActivePeriod.map(task => (
                <li key={task.id}>
                  <span className="agenda-done-title">{task.title}</span>
                  <button
                    type="button"
                    className="soft-btn agenda-undo-item-btn"
                    aria-label={`إلغاء إنجاز ${task.title}`}
                    onClick={() => {
                      onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, false, nowDate) : item)));
                      notifyNativePrefsChanged();
                    }}
                  >
                    إلغاء الإنجاز
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        <button
          type="button"
          className="soft-btn task-notif-link agenda-notif-footer"
          onClick={() => onOpenNotificationSettings?.()}
          aria-label="ضبط تذكيرات الأجندة من التنبيهات"
        >
          <BellRing size={15} aria-hidden="true"/>
          <span>{activeSummary} · إعدادات التذكير</span>
        </button>

        <div className="today-tasks-back">
          <button type="button" className="soft-btn" onClick={onBack}>العودة إلى يومي مع الله</button>
        </div>
      </section>
    </div>
  );
}
