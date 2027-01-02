import {Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {Bell, BellOff, CalendarClock, CheckCircle2, Clock3, MoreHorizontal, Plus, RotateCcw} from 'lucide-react';
import type {Period, Task, TaskSchedule, Wird} from '../../app-state';
import type {Goal} from '../../goal-plan';
import {goalSteps, setGoalStepDone} from '../../goal-plan';
import {TaskTimeSelect} from '../../TaskTimeSelect';
import {TaskToneSelectField, taskToneLabel} from '../../components/TaskAlertControls';
import {dateLabel, timeLabel} from '../../day-timing';
import {localDateKey} from '../../day-tracking';
import {translateUiPhrase} from '../../i18n/phrase-map';
import '../../weekly-planning.css';
import './task-source-accents.css';
import {resolveTaskSourceKind, TASK_SOURCE_ICON} from './task-source-style';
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
  type AgendaDayPlanItem,
  type AgendaTab,
  type DailySubFilter,
  dateAfterKey,
  doneDayPlanForAgenda,
  doneGoalStepsForAgenda,
  effectiveTaskScheduleDate,
  filterDayPlanForAgenda,
  filterGoalTasksForAgenda,
  filterTasksForAgenda,
  filterWirdsForAgenda,
  formatAgendaSourceLabel,
  goalCompletionDateFor,
  sortNonTodayAgendaItems,
} from './agenda-logic';
import TodayRemindersBlock from './TodayRemindersBlock';
import TodayWirdsBlock from './TodayWirdsBlock';
import ActiveTracksBridgeCard from '../reflection/ActiveTracksBridgeCard';
import type {CoachSettings} from '../../coach/types';
import type {WirdWithCoach} from '../../coach/habit';
import type {AchievementEntry} from '../../achievement/log';
import type {DayPlan} from '../../DayPlanner';
import type {DayRecords} from '../../day-tracking';
import type {MemorizationPassage} from '../../quran/types';
import type {ReflectionNote} from '../../coach/motivator';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {builtinTitle} from '../../i18n/builtin-labels';

const toAr = (n: number | string) => toLatinDigits(n);

const LEAD_OPTIONS_AR = [
  {value: 0, label: 'عند الموعد', fullLabel: 'عند الموعد فقط (0 د)'},
  {value: 5, label: 'قبل 5 د', fullLabel: 'قبل 5 دقائق'},
  {value: 10, label: 'قبل 10 د', fullLabel: 'قبل 10 دقائق'},
  {value: 15, label: 'قبل 15 د', fullLabel: 'قبل 15 دقيقة'},
  {value: 30, label: 'قبل 30 د', fullLabel: 'قبل 30 دقيقة'},
  {value: 60, label: 'قبل ساعة', fullLabel: 'قبل ساعة (60 د)'},
];

const LEAD_OPTIONS_EN = [
  {value: 0, label: 'At time', fullLabel: 'At scheduled time (0 min)'},
  {value: 5, label: '5m before', fullLabel: '5 minutes before'},
  {value: 10, label: '10m before', fullLabel: '10 minutes before'},
  {value: 15, label: '15m before', fullLabel: '15 minutes before'},
  {value: 30, label: '30m before', fullLabel: '30 minutes before'},
  {value: 60, label: '1h before', fullLabel: '1 hour before (60 min)'},
];

function translateAgendaSourceEn(label: string): string {
  if (label === 'يومي مع الله') return 'My Day with Allah';
  if (label === 'أسبوعي مع الله') return 'My Week with Allah';
  if (label === 'شهري مع الله') return 'My Month with Allah';
  if (label === 'ورد يومي') return 'Daily Wird';
  if (label === 'ورد أسبوعي') return 'Weekly Wird';
  if (label === 'ورد شهري') return 'Monthly Wird';
  if (label.startsWith('المؤمن القوي · ')) {
    return label.replace('المؤمن القوي · ', 'The Strong Believer · ').replace(' · متأخرة', ' · Overdue');
  }
  return label;
}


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
  reflections?: ReflectionNote[];
  prayers?: Record<string, string>;
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  onCourseCoach?: (coach: CourseCoach) => void;
  onCoachSettings?: (settings: CoachSettings) => void;
  onCompleteWird?: (wirdId: string) => void;
  onCompletePlanDay?: (task: Task) => Promise<'advanced' | 'stale' | 'failed'>;
  onCompleteDayPlanStep?: (slot: string, itemId: string, title: string, dateKey: string) => void;
  onUncompleteDayPlanStep?: (slot: string, itemId: string, dateKey: string) => void;
  onUpdateDayPlanActivityTime?: (slot: string, itemId: string, time: string) => void;
  onUpdateWird?: (wird: WirdWithCoach) => void;
  onOpenQuran?: (surah?: number) => void;
  onOpenWirds?: () => void;
  onOpenDayPlanner?: () => void;
  onOpenReflection?: () => void;
  onOpenGoals?: () => void;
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
  notify,
  prayers,
  dayPlan,
  dayRecords,
  onCompletePlanDay,
  onCompleteDayPlanStep,
  onUncompleteDayPlanStep,
  onUpdateDayPlanActivityTime,
  onOpenWirds,
  onOpenDayPlanner,
  onOpenReflection,
}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const LEAD_OPTIONS = isEn ? LEAD_OPTIONS_EN : LEAD_OPTIONS_AR;
  const [agendaTab, setAgendaTab] = useState<AgendaTab>('daily');
  const [dailyFilter, setDailyFilter] = useState<DailySubFilter>('today');
  const [timeByTask, setTimeByTask] = useState<Record<string, string>>({});
  const [dateByTask, setDateByTask] = useState<Record<string, string>>({});
  const [notifyDraftByTask, setNotifyDraftByTask] = useState<Record<string, boolean>>({});
  const [leadDraftByTask, setLeadDraftByTask] = useState<Record<string, number | undefined>>({});
  const [alarmDraftByTask, setAlarmDraftByTask] = useState<Record<string, boolean>>({});
  const [soundDraftByTask, setSoundDraftByTask] = useState<Record<string, string | undefined>>({});
  const [openScheduleId, setOpenScheduleId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [undo, setUndo] = useState<{
    label: string;
    before?: Task[];
    beforeGoals?: Goal[];
    dayPlanUndo?: {slot: string; itemId: string; dateKey: string};
  } | null>(null);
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
  const safePrayers = useMemo(() => prayers ?? {}, [prayers]);

  const items = useMemo(
    () => filterTasksForAgenda(tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate),
    [tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate],
  );

  const goalTasks = useMemo(
    () => filterGoalTasksForAgenda(goals, taskSchedules, agendaTab, dailyFilter, now, tomorrow),
    [goals, taskSchedules, agendaTab, dailyFilter, now, tomorrow],
  );

  const dayPlanTasks = useMemo(
    () => filterDayPlanForAgenda(dayPlan, dayRecords, safePrayers, taskSchedules, agendaTab, dailyFilter, now, tomorrow),
    [dayPlan, dayRecords, safePrayers, taskSchedules, agendaTab, dailyFilter, now, tomorrow],
  );

  const activeWirds = useMemo(
    () => filterWirdsForAgenda(safeWirds, tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate),
    [safeWirds, tasks, taskSchedules, agendaTab, dailyFilter, now, tomorrow, nowDate],
  );

  const tabCounts = useMemo(() => {
    const dailyCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'today', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'today', now, tomorrow).length +
      filterDayPlanForAgenda(dayPlan, dayRecords, safePrayers, taskSchedules, 'daily', 'today', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'today', now, tomorrow, nowDate).length;
    const tomorrowCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'tomorrow', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'tomorrow', now, tomorrow).length +
      filterDayPlanForAgenda(dayPlan, dayRecords, safePrayers, taskSchedules, 'daily', 'tomorrow', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'tomorrow', now, tomorrow, nowDate).length;
    const overdueCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'overdue', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'overdue', now, tomorrow).length +
      filterDayPlanForAgenda(dayPlan, dayRecords, safePrayers, taskSchedules, 'daily', 'overdue', now, tomorrow).length +
      filterWirdsForAgenda(safeWirds, tasks, taskSchedules, 'daily', 'overdue', now, tomorrow, nowDate).length;
    const upcomingCount =
      filterTasksForAgenda(tasks, taskSchedules, 'daily', 'upcoming', now, tomorrow, nowDate).length +
      filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'upcoming', now, tomorrow).length +
      filterDayPlanForAgenda(dayPlan, dayRecords, safePrayers, taskSchedules, 'daily', 'upcoming', now, tomorrow).length +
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
  }, [tasks, goals, dayPlan, dayRecords, safePrayers, safeWirds, taskSchedules, now, tomorrow, nowDate]);

  const baseItems = useMemo(() => [...items, ...goalTasks, ...dayPlanTasks], [items, goalTasks, dayPlanTasks]);
  const isTodayView = agendaTab === 'daily' && dailyFilter === 'today';
  const agendaDateLine = useMemo(() => {
    if (Number.isNaN(nowDate.getTime())) return '';
    if (isEn) {
      return new Intl.DateTimeFormat('en-US', {calendar: 'gregory', weekday: 'long', day: 'numeric', month: 'long'}).format(nowDate);
    }
    return new Intl.DateTimeFormat('ar-EG', {calendar: 'gregory', weekday: 'long', day: 'numeric', month: 'long'})
      .format(nowDate)
      .replace('،', '');
  }, [nowDate, isEn]);

  const orderedToday = useMemo(() => {
    if (!isTodayView) return null;
    return orderTodayAgendaItems(
      baseItems.map(item => {
        const sch = taskSchedules[item.id];
        const fallbackTime = 'scheduledTime' in item ? item.scheduledTime : '';
        return {id: item.id, time: sch?.confirmedTime ?? sch?.initialTime ?? fallbackTime};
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

  const source = (task: Task & {sourceLabel?: string}) => {
    const raw = task.sourceLabel ?? formatAgendaSourceLabel(task);
    return isEn ? translateAgendaSourceEn(raw) : raw;
  };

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
        setNotice(isEn ? `No change: "${task.title}" is no longer today’s active plan assignment.` : `لم يتغيّر شيء: «${task.title}» لم يعد مقرر اليوم الحالي في الخطة.`);
        return;
      }
      if (result === 'failed') {
        setNotice(isEn ? 'Could not advance the plan. Please try again.' : 'تعذّر تقديم الخطة، فلم يتغيّر شيء. حاول مرة أخرى.');
        return;
      }
    }
    if (task.plan?.kind !== 'day') onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, true, nowDate) : item)));
    notifyNativePrefsChanged();
    setNotice(task.plan?.kind === 'day'
      ? (isEn ? `Marked "${task.title}" as completed and advanced your plan.` : `تم تسجيل إنجاز «${task.title}» وتقدّمت الخطة.`)
      : (isEn ? `Recorded "${task.title}" in your Achievements log.` : `تم تسجيل إنجاز «${task.title}» في سجل الإنجاز.`));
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
                step.id === stepId ? setGoalStepDone(step, true, completionDate) : step,
              ),
            }
          : goal,
      ),
    );
    if (openScheduleId === `goal:${goalId}:${stepId}`) closeSchedule(`goal:${goalId}:${stepId}`);
    notifyNativePrefsChanged();
  };

  const completeDayPlanItem = (item: AgendaDayPlanItem) => {
    onCompleteDayPlanStep?.(item.dayPlanSlot, item.dayPlanItemId, item.title, now);
    setUndo({label: item.title, dayPlanUndo: {slot: item.dayPlanSlot, itemId: item.dayPlanItemId, dateKey: now}});
    if (openScheduleId === item.id) closeSchedule(item.id);
    notifyNativePrefsChanged();
  };

  const handleCompleteWird = (wirdId: string, title: string) => {
    onCompleteWird?.(wirdId);
    notifyNativePrefsChanged();
    setNotice(isEn ? `Recorded "${title}" in your Achievements log.` : `تم تسجيل إنجاز «${title}» في سجل الإنجاز.`);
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
    setNotice(
      isEn
        ? `Scheduled "${title}" on ${dateLabel(payload.date, locale)} at ${timeLabel(payload.time, locale)}.`
        : `تمت جدولة «${title}» بتاريخ ${dateLabel(payload.date)} الساعة ${timeLabel(payload.time)}.`,
    );
  };

  // إغلاق لوحة الجدولة يمسح جميع المسودات، فتبدأ إعادة الفتح من الحالة المحفوظة بدقة
  const closeSchedule = (id: string) => {
    setOpenScheduleId(null);
    setDateByTask(current => { const next = {...current}; delete next[id]; return next; });
    setTimeByTask(current => { const next = {...current}; delete next[id]; return next; });
    setNotifyDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
    setLeadDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
    setAlarmDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
    setSoundDraftByTask(current => { const next = {...current}; delete next[id]; return next; });
  };

  const confirmSchedule = (
    id: string,
    title: string,
    sourceLabel: string,
    fallbackDate?: string,
    dayPlanRef?: {slot: string; itemId: string; fallbackTime?: string},
  ) => {
    const existing = taskSchedules[id];
    const existingDate = fallbackDate ?? existing?.confirmedDate ?? existing?.initialDate;
    const existingTime = timeOfTask(existing) || dayPlanRef?.fallbackTime || '';
    const missed = isAgendaScheduleMissed(
      existingDate,
      existingTime || undefined,
      now,
      nowDate,
    );
    const date =
      dateByTask[id] ??
      (missed ? now : existingDate) ??
      (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now);
    const time = timeByTask[id] ?? ((missed ? '' : existingTime) || currentTime());
    const notifyEnabled = notifyDraftByTask[id] ?? existing?.notifyEnabled ?? true;
    const remindBeforeMinutes = id in leadDraftByTask ? leadDraftByTask[id] : existing?.remindBeforeMinutes;
    const alarmMode = alarmDraftByTask[id] ?? existing?.alarmMode === true;
    const soundId = id in soundDraftByTask ? soundDraftByTask[id] : existing?.soundId;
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
        soundId: soundId || undefined,
      },
    });
    if (dayPlanRef && date === now && time) {
      onUpdateDayPlanActivityTime?.(dayPlanRef.slot, dayPlanRef.itemId, time);
    }
    notifyNativePrefsChanged();
    closeSchedule(id);
    setNotice(
      isEn
        ? `Confirmed schedule for "${title}" on ${dateLabel(date, locale)} at ${timeLabel(time, locale)}.`
        : `تم تأكيد جدولة «${title}» بتاريخ ${dateLabel(date)} الساعة ${timeLabel(time)}.`,
    );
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
      setNotice(
        isEn
          ? (next ? `Reminder enabled for "${title}".` : `Reminder muted for "${title}".`)
          : (next ? `تم تفعيل تنبيه «${title}».` : `تم إيقاف تنبيه «${title}».`),
      );
    } else {
      setNotice(
        isEn
          ? (next ? `Reminder for "${title}" will turn on when saved.` : `Reminder for "${title}" will stay off when saved.`)
          : (next ? `سيُفعَّل تنبيه «${title}» عند حفظ موعده.` : `سيُوقف تنبيه «${title}» عند حفظ موعده.`),
      );
    }
  };

  const toggleItemAlarm = (id: string, title: string) => {
    const existing = taskSchedules[id];
    const next = !(alarmDraftByTask[id] ?? existing?.alarmMode === true);
    setAlarmDraftByTask(prev => ({...prev, [id]: next}));
    if (existing) {
      onTaskSchedules({...taskSchedules, [id]: {...existing, alarmMode: next ? true : undefined}});
      notifyNativePrefsChanged();
      setNotice(
        isEn
          ? (next ? `"${title}" will ring in alarm mode.` : `"${title}" switched back to standard notification.`)
          : (next ? `سيرنّ تنبيه «${title}» بنمط منبه.` : `عاد تنبيه «${title}» إلى الإشعار العادي.`),
      );
    } else {
      setNotice(
        isEn
          ? (next ? `"${title}" will use alarm mode when saved.` : `"${title}" will use standard notification when saved.`)
          : (next ? `سيرنّ تنبيه «${title}» بنمط منبه عند حفظ موعده.` : `سيعود تنبيه «${title}» إلى الإشعار العادي عند حفظ موعده.`),
      );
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
        isEn
          ? (parsed === undefined
              ? `Restored default reminder lead time for "${title}".`
              : parsed === 0
                ? `"${title}" will alert right on time.`
                : `"${title}" will alert ${parsed} min before.`)
          : (parsed === undefined
              ? `استعاد «${title}» توقيت التنبيه الافتراضي.`
              : parsed === 0
                ? `سيُنبّه لـ «${title}» عند الموعد.`
                : `سيُنبّه لـ «${title}» قبل الموعد بـ ${toAr(parsed)} دقيقة.`),
      );
    } else {
      setNotice(
        isEn
          ? (parsed === undefined
              ? `Default reminder timing will apply to "${title}" when saved.`
              : `Custom reminder timing will apply to "${title}" when saved.`)
          : (parsed === undefined
              ? `سيُطبَّق توقيت التنبيه الافتراضي لـ «${title}» عند حفظ موعده.`
              : `سيُطبَّق توقيت التنبيه لـ «${title}» عند حفظ موعده.`),
      );
    }
  };

  const changeItemSound = (id: string, title: string, nextSoundId: string | undefined) => {
    setSoundDraftByTask(prev => ({...prev, [id]: nextSoundId}));
    const existing = taskSchedules[id];
    const toneName = taskToneLabel(nextSoundId, isEn);
    if (existing) {
      onTaskSchedules({
        ...taskSchedules,
        [id]: {...existing, soundId: nextSoundId},
      });
      notifyNativePrefsChanged();
      setNotice(
        isEn
          ? (toneName
              ? `Alert tone for "${title}" set to ${toneName}.`
              : `Restored default alert tone for "${title}".`)
          : (toneName
              ? `تم اختيار نغمة «${toneName}» لتنبيه «${title}».`
              : `استعاد «${title}» نغمة التنبيه الافتراضية.`),
      );
    } else {
      setNotice(
        isEn
          ? (toneName
              ? `Tone "${toneName}" will apply to "${title}" when saved.`
              : `Default alert tone will apply to "${title}" when saved.`)
          : (toneName
              ? `ستُطبَّق نغمة «${toneName}» لـ «${title}» عند حفظ موعده.`
              : `ستُطبَّق النغمة الافتراضية لـ «${title}» عند حفظ موعده.`),
      );
    }
  };

  const doneInActivePeriod = useMemo(
    () =>
      tasks.filter(
        task => task.period === agendaTab && isTaskDone(task, nowDate) && !task.plan && !task.hifz && !task.id.startsWith('quran:'),
      ),
    [tasks, agendaTab, nowDate],
  );

  const doneDayPlanInActivePeriod = useMemo(
    () => (agendaTab === 'daily' ? doneDayPlanForAgenda(dayPlan, dayRecords, now) : []),
    [agendaTab, dayPlan, dayRecords, now],
  );

  const doneGoalInActivePeriod = useMemo(
    () => doneGoalStepsForAgenda(goals, agendaTab, now),
    [goals, agendaTab, now],
  );


  const selectAgendaTab = (next: AgendaTab) => {
    setAgendaTab(next);
    setOpenScheduleId(null);
    setNotice('');
  };

  const onAgendaTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = AGENDA_TABS.indexOf(agendaTab);
    let nextIndex = index;
    if (event.key === 'ArrowLeft') nextIndex = isEn ? (index - 1 + AGENDA_TABS.length) % AGENDA_TABS.length : (index + 1) % AGENDA_TABS.length;
    else if (event.key === 'ArrowRight') nextIndex = isEn ? (index + 1) % AGENDA_TABS.length : (index - 1 + AGENDA_TABS.length) % AGENDA_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = AGENDA_TABS.length - 1;
    else return;
    event.preventDefault();
    selectAgendaTab(AGENDA_TABS[nextIndex]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };

  return (
    <div className="today-tasks-view agenda-view">
      <header className="agenda-header agenda-header-compact">
        <h1 className="agenda-header-line agenda-nums">{agendaDateLine}</h1>
      </header>

      <div
        className="agenda-period-tabs"
        role="tablist"
        aria-label={isEn ? 'Agenda scope' : 'نطاق الأجندة'}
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
          <span>{isEn ? 'Daily' : 'يومي'}</span>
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
          <span>{isEn ? 'Weekly' : 'أسبوعي'}</span>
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
          <span>{isEn ? 'Monthly' : 'شهري'}</span>
          {tabCounts.monthly > 0 && <span className="agenda-tab-badge">{toAr(tabCounts.monthly)}</span>}
        </button>
        {tabCounts.overdue > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={agendaTab === 'daily' && dailyFilter === 'overdue'}
            className={agendaTab === 'daily' && dailyFilter === 'overdue' ? 'selected' : ''}
            onClick={() => {
              setAgendaTab('daily');
              setDailyFilter(agendaTab === 'daily' && dailyFilter === 'overdue' ? 'today' : 'overdue');
              setOpenScheduleId(null);
              setNotice('');
            }}
          >
            <span>{isEn ? 'Overdue' : 'متأخرة'}</span>
            <span className="agenda-tab-badge">{toAr(tabCounts.overdue)}</span>
          </button>
        )}
        {tabCounts.upcoming > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={agendaTab === 'daily' && dailyFilter === 'upcoming'}
            className={agendaTab === 'daily' && dailyFilter === 'upcoming' ? 'selected' : ''}
            onClick={() => {
              setAgendaTab('daily');
              setDailyFilter(agendaTab === 'daily' && dailyFilter === 'upcoming' ? 'today' : 'upcoming');
              setOpenScheduleId(null);
              setNotice('');
            }}
          >
            <span>{isEn ? 'Upcoming' : 'قادمة'}</span>
            <span className="agenda-tab-badge">{toAr(tabCounts.upcoming)}</span>
          </button>
        )}
      </div>


          {isTodayView && allItems.length > 0 && (() => {
        const next = (nextUpItems[0] ?? untimedItems[0] ?? laterTodayItems[0] ?? missedItems[0]) as
          | (Task & {goalId?: string; stepId?: string})
          | AgendaDayPlanItem;
        if (!next) return null;
        const nextSchedule = taskSchedules[next.id];
        const nextFallbackTime = 'scheduledTime' in next ? next.scheduledTime : '';
        const nextTime = nextSchedule?.confirmedTime ?? nextSchedule?.initialTime ?? nextFallbackTime;
        const nextDisplayTitle = isEn ? (translateUiPhrase(next.title) ?? next.title) : next.title;
        const nextSourceKind = resolveTaskSourceKind({
          id: next.id,
          period: 'period' in next ? next.period : undefined,
          sourceLabel: 'sourceLabel' in next ? next.sourceLabel : undefined,
          goalId: 'goalId' in next ? next.goalId : undefined,
          dayPlanSlot: 'dayPlanSlot' in next ? next.dayPlanSlot : undefined,
          hifz: 'hifz' in next ? next.hifz : undefined,
          plan: 'plan' in next ? next.plan : undefined,
        });
        return (
          <div className="agenda-nextup-strip" data-source-kind={nextSourceKind}>
            <div className="agenda-nextup-copy">
              <span className="agenda-nextup-eyebrow">{isEn ? 'Next Up' : 'التالي'}</span>
              <strong className="agenda-nextup-title">{nextDisplayTitle}</strong>
              <span className="agenda-nextup-meta agenda-nums">{nextTime ? timeLabel(nextTime, locale) : (isEn ? 'Unscheduled' : 'بلا وقت محدد')}</span>
            </div>
            <button
              type="button"
              className="agenda-nextup-done"
              aria-label={isEn ? `Complete ${nextDisplayTitle}` : `إنجاز ${next.title}`}
              onClick={() => {
                if ('dayPlanSlot' in next) {
                  completeDayPlanItem(next);
                } else if (next.goalId && next.stepId) {
                  completeGoal(next.goalId, next.stepId, next.title, next.scheduledDate);
                } else {
                  requestComplete(next as Task);
                }
              }}
            >
              <CheckCircle2 size={16} aria-hidden="true"/>
              <span>{isEn ? 'Done' : 'إنجاز'}</span>
            </button>
          </div>
        );
      })()}

      <section
        className="agenda-panel"
        id={AGENDA_PANEL_ID}
        role="tabpanel"
        aria-labelledby={AGENDA_TAB_IDS[agendaTab]}
      >
        {agendaTab === 'daily' && dailyFilter !== 'today' && (
          <button
            type="button"
            className="agenda-progress-pill-back agenda-nums"
            onClick={() => {setDailyFilter('today'); setOpenScheduleId(null); setNotice('');}}
          >
            {isEn ? 'Back to today’s tasks' : 'رجوع إلى مهام اليوم'}
          </button>
        )}

        {undo && (
          <div className="agenda-banner agenda-undo-notice" role="status">
            <span>{isEn ? `Recorded "${undo.label}" in your Achievements log.` : `تم تسجيل إنجاز «${undo.label}» في سجل الإنجاز.`}</span>
            <div className="agenda-banner-actions">
              <button
                type="button"
                className="soft-btn"
                onClick={() => {
                  if (undo.before) onTasks(undo.before);
                  if (undo.beforeGoals) onGoals(undo.beforeGoals);
                  if (undo.dayPlanUndo) {
                    onUncompleteDayPlanStep?.(undo.dayPlanUndo.slot, undo.dayPlanUndo.itemId, undo.dayPlanUndo.dateKey);
                  }
                  setUndo(null);
                  notifyNativePrefsChanged();
                }}
              >
                <RotateCcw size={14} aria-hidden="true"/>
                <span>{isEn ? 'Undo' : 'تراجع'}</span>
              </button>
              <button type="button" className="soft-btn agenda-dismiss-btn" aria-label={isEn ? 'Close' : 'إغلاق'} onClick={() => setUndo(null)}>✕</button>
            </div>
          </div>
        )}

        {confirmDone && (
          <div
            ref={confirmBoxRef}
            className="notif-confirm agenda-confirm-box"
            role="alertdialog"
            aria-modal="true"
            aria-label={isEn ? 'Confirm completion' : 'تأكيد إنجاز المقرر'}
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeConfirm(); } }}
          >
            <p className="small">
              {confirmDone.plan?.kind === 'day'
                ? (isEn ? 'Mark completed without recitation check? No revision will be scheduled and this cannot be undone.' : 'تأكيد الإنجاز دون تسميع؟ لن تُجدول مراجعة، ولا يمكن التراجع.')
                : (isEn ? 'Confirm completion? No recitation session or revision will be logged.' : 'تأكيد الإنجاز؟ لن تُسجَّل جلسة تسميع ولن تُجدول مراجعة.')}
            </p>
            <div className="notif-confirm-actions">
              <button type="button" ref={confirmButtonRef} className="primary" onClick={() => { void confirmComplete(confirmDone); }}>{isEn ? 'Yes, mark done' : 'نعم، اعتبره منجزًا'}</button>
              <button type="button" className="soft-btn" onClick={closeConfirm}>{isEn ? 'Cancel' : 'إلغاء'}</button>
            </div>
          </div>
        )}

        {notice && <p className="agenda-banner agenda-notice" role="status">{notice}</p>}

        {isTodayView && <TodayRemindersBlock/>}

        {allItems.length === 0 ? (
          activeWirds.length === 0 && (() => {
            const hasCompleted = doneInActivePeriod.length > 0 || doneDayPlanInActivePeriod.length > 0 || doneGoalInActivePeriod.length > 0;
            const isFreshToday = agendaTab === 'daily' && dailyFilter === 'today' && !hasCompleted;
            const isFreshWeekly = agendaTab === 'weekly' && !hasCompleted;
            const isFreshMonthly = agendaTab === 'monthly' && !hasCompleted;
            return (
              <div className="agenda-empty">
                {hasCompleted ? <CheckCircle2 size={26} aria-hidden="true"/> : <CalendarClock size={26} aria-hidden="true"/>}
                <strong>
                  {isEn
                    ? (agendaTab === 'daily'
                        ? dailyFilter === 'today'
                          ? (hasCompleted ? 'Your day is all caught up' : 'No tasks added for today yet')
                          : dailyFilter === 'tomorrow'
                            ? 'Tomorrow is clear'
                            : dailyFilter === 'upcoming'
                              ? 'No upcoming tasks after tomorrow'
                              : 'No overdue tasks'
                        : agendaTab === 'weekly'
                          ? (hasCompleted ? 'Your week is all caught up' : 'No weekly tasks yet')
                          : (hasCompleted ? 'Your month is all caught up' : 'No monthly tasks yet'))
                    : (agendaTab === 'daily'
                        ? dailyFilter === 'today'
                          ? (hasCompleted ? 'يومك منجز ومرتب' : 'لم تسجّل مهام اليوم بعد')
                          : dailyFilter === 'tomorrow'
                            ? 'غدًا خالٍ من المهام'
                            : dailyFilter === 'upcoming'
                              ? 'لا مواعيد قادمة بعد غدٍ'
                              : 'لا توجد مهام متأخرة'
                        : agendaTab === 'weekly'
                          ? (hasCompleted ? 'أسبوعك منجز ومرتب' : 'لا توجد مهام أسبوعية بعد')
                          : (hasCompleted ? 'شهرك منجز ومرتب' : 'لا توجد مهام شهرية بعد'))}
                </strong>
                <p className="muted">
                  {isEn
                    ? (agendaTab === 'daily'
                        ? dailyFilter === 'today'
                          ? (hasCompleted ? 'Well done! No tasks remaining for today.' : 'Start planning your day and add your first task.')
                          : dailyFilter === 'tomorrow'
                            ? 'No tasks scheduled for tomorrow yet.'
                            : dailyFilter === 'upcoming'
                              ? 'No tasks scheduled after tomorrow.'
                              : 'All your earlier tasks are right on track.'
                        : agendaTab === 'weekly'
                          ? (hasCompleted ? 'Well done! No tasks remaining for this week.' : 'Add weekly milestones from My Week with Allah.')
                          : (hasCompleted ? 'Well done! No tasks remaining for this month.' : 'Add monthly milestones from My Month with Allah.'))
                    : (agendaTab === 'daily'
                        ? dailyFilter === 'today'
                          ? (hasCompleted ? 'أحسنت! لا توجد مهام متبقية لليوم.' : 'ابدأ بتخطيط يومك وإضافة أول مهمة.')
                          : dailyFilter === 'tomorrow'
                            ? 'لا توجد مهام مجدولة لغدٍ بعد.'
                            : dailyFilter === 'upcoming'
                              ? 'لا توجد مهام مجدولة بعد غدٍ.'
                              : 'كل مواعيدك السابقة في مسارها الصحيح.'
                        : agendaTab === 'weekly'
                          ? (hasCompleted ? 'أحسنت! لا توجد مهام متبقية لهذا الأسبوع.' : 'أضف مهامك الأسبوعية من قسم «أسبوعي مع الله».')
                          : (hasCompleted ? 'أحسنت! لا توجد مهام متبقية لهذا الشهر.' : 'أضف أهدافك الشهرية من قسم «شهري مع الله».'))}
                </p>
                {(isFreshToday || isFreshWeekly || isFreshMonthly) && onOpenDayPlanner && isFreshToday && (
                  <button type="button" className="primary agenda-empty-cta" onClick={onOpenDayPlanner}>
                    <Plus size={16} aria-hidden="true"/> {isEn ? 'Plan Your Day' : 'خطّط ليومك'}
                  </button>
                )}
              </div>
            );
          })()
        ) : (
          <>
          <ul className="today-task-list">
            {allItems.map((item, index) => {
              const isGoal = 'goalId' in item;
              const isDayPlan = 'dayPlanSlot' in item;
              const itemSource = source(item as Task & {sourceLabel?: string});
              const schedule = taskSchedules[item.id];
              const itemNotifyEnabled = notifyDraftByTask[item.id] ?? schedule?.notifyEnabled ?? true;
              const itemLeadMinutes = item.id in leadDraftByTask ? leadDraftByTask[item.id] : schedule?.remindBeforeMinutes;
              const itemAlarmMode = alarmDraftByTask[item.id] ?? schedule?.alarmMode === true;
              const itemSoundId = item.id in soundDraftByTask ? soundDraftByTask[item.id] : schedule?.soundId;
              const itemToneText = itemNotifyEnabled && itemSoundId ? taskToneLabel(itemSoundId, isEn) : '';
              const effectiveLead = itemLeadMinutes ?? taskSettings.remind_before_minutes;
              const goalSavedDate = schedule?.confirmedDate ?? schedule?.initialDate;
              const scheduledDate = isGoal
                ? (goalSavedDate && !(item.stepPeriod === 'daily' && goalSavedDate < now) ? goalSavedDate : item.scheduledDate)
                : isDayPlan
                  ? (schedule?.confirmedDate ?? schedule?.initialDate ?? item.scheduledDate)
                  : (effectiveTaskScheduleDate(item as Task, schedule, now) ?? (item as Task).scheduledDate);
              const scheduledTime = schedule?.confirmedTime ?? schedule?.initialTime ?? (isDayPlan ? item.scheduledTime : undefined);
              const hasSchedule = Boolean(schedule?.confirmedDate ?? schedule?.initialDate ?? item.scheduledDate);
              const isOpen = openScheduleId === item.id;
              const menuOpen = openMenuId === item.id;

              const agendaMeta = isTodayView ? orderedToday?.metaById.get(item.id) : undefined;
              const isMissed =
                agendaMeta?.state === 'missed' ||
                (agendaTab === 'daily' && dailyFilter === 'overdue') ||
                (!isTodayView && isAgendaScheduleMissed(scheduledDate, scheduledTime, now, nowDate));

              const sourceKind = resolveTaskSourceKind({
                id: item.id,
                period: 'period' in item ? item.period : undefined,
                sourceLabel: itemSource,
                goalId: isGoal ? item.goalId : undefined,
                dayPlanSlot: isDayPlan ? item.dayPlanSlot : undefined,
                hifz: 'hifz' in item ? item.hifz : undefined,
                plan: 'plan' in item ? item.plan : undefined,
              });
              const SourceIcon = TASK_SOURCE_ICON[sourceKind];

              return (
                <Fragment key={item.id}>
                  {isTodayView && nextUpItems.length > 0 && index === 0 && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>{isEn ? 'Next Up' : 'الأقرب الآن'}</span></li>
                  )}
                  {isTodayView && laterTodayItems.length > 0 && index === laterHeadingAt && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>{isEn ? 'Later Today' : 'مجدول لاحقًا اليوم'}</span></li>
                  )}
                  {isTodayView && untimedItems.length > 0 && index === untimedHeadingAt && (
                    <li className="today-task-heading"><span role="heading" aria-level={3}>{isEn ? 'Today’s Tasks' : 'مهام اليوم'}</span></li>
                  )}
                  {isTodayView && missedItems.length > 0 && index === missedHeadingAt && (
                    <li className="today-task-heading is-missed-heading"><span role="heading" aria-level={3}>{isEn ? 'Missed Today' : 'فات وقتها اليوم'}</span></li>
                  )}
                  <li data-source-kind={sourceKind} className={`today-task-card${isMissed ? ' is-missed' : ''}${isOpen ? ' is-schedule-open' : ''}${menuOpen ? ' is-menu-open' : ''}`}>
                    <div className="today-task-head">
                      <div className="today-task-info">
                        <strong className="today-task-title" data-no-translate="true">{builtinTitle(item.id, item.title, isEn)}</strong>
                        <span className="today-task-source">
                          <span className="task-source-tag">
                            <SourceIcon size={12} aria-hidden="true"/>
                            <span className="task-source-tag-text">{itemSource}</span>
                          </span>
                        </span>
                        {agendaMeta ? (
                          <span className={`today-task-nextup is-${agendaMeta.state}`} data-nextup={agendaMeta.state}>
                            <Clock3 size={12} aria-hidden="true"/>{' '}
                            {agendaMeta.state === 'missed'
                              ? (isEn ? `Missed · ${agendaMeta.label}` : `فات وقتها · ${agendaMeta.label}`)
                              : agendaMeta.label}
                          </span>
                        ) : isMissed ? (
                          <span className="today-task-nextup is-missed" data-nextup="missed">
                            <Clock3 size={12} aria-hidden="true"/> {isEn ? 'Missed' : 'فات وقتها'}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="today-task-check"
                        aria-label={isEn ? `Complete ${item.title}` : `إنجاز ${item.title}`}
                        title={isEn ? 'Complete' : 'إنجاز'}
                        onClick={() => {
                          if (isDayPlan) {
                            completeDayPlanItem(item);
                          } else if (isGoal) {
                            completeGoal(item.goalId, item.stepId, item.title, item.scheduledDate);
                          } else {
                            requestComplete(item as Task);
                          }
                        }}
                      >
                        <CheckCircle2 size={18} aria-hidden="true"/>
                      </button>
                      <button
                        type="button"
                        className={`today-task-menu-btn${menuOpen ? ' is-open' : ''}`}
                        aria-label={isEn ? `Options for ${item.title}` : `خيارات ${item.title}`}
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
                          <span>{isEn ? 'Scheduled: ' : 'مجدول: '}<span className="agenda-nums">{dateLabel(scheduledDate, locale)}{scheduledTime ? ` · ${timeLabel(scheduledTime, locale)}` : ''}</span></span>
                        </span>
                        {schedule && (
                          <span className={`today-task-meta-item task-notify-meta ${itemNotifyEnabled ? 'active' : 'muted'}`}>
                            {itemNotifyEnabled ? <Bell size={13} aria-hidden="true"/> : <BellOff size={13} aria-hidden="true"/>}
                            <span>
                              {isEn
                                ? (!itemNotifyEnabled
                                    ? 'Reminder off'
                                    : effectiveLead > 0
                                      ? `Alert ${effectiveLead}m before`
                                      : 'Alert on time')
                                : (!itemNotifyEnabled
                                    ? 'التنبيه موقوف'
                                    : effectiveLead > 0
                                      ? `تنبيه قبل ${toAr(effectiveLead)} د`
                                      : 'تنبيه عند الموعد')}{itemNotifyEnabled && itemAlarmMode ? (isEn ? ' · Alarm' : ' · منبه') : ''}{itemToneText ? ` · ${itemToneText}` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    {menuOpen && (<div className="today-task-menu" id={`task-menu-${item.id}`} role="group" aria-label={isEn ? `Options for ${item.title}` : `خيارات ${item.title}`}>
                      <button
                        type="button"
                        className={`soft-btn agenda-schedule-btn${isOpen ? ' is-open' : ''}`}
                        aria-label={isMissed ? (isEn ? 'Reschedule' : 'إعادة جدولة') : hasSchedule ? (isEn ? 'Edit time' : 'تعديل الموعد') : (isEn ? 'Schedule' : 'جدولة')}
                        aria-expanded={isOpen}
                        aria-controls={`task-schedule-${item.id}`}
                        onClick={() => (openScheduleId === item.id ? closeSchedule(item.id) : setOpenScheduleId(item.id))}
                      >
                        <CalendarClock size={15} aria-hidden="true"/>
                        <span className="today-task-btn-label">{isMissed ? (isEn ? 'Reschedule' : 'إعادة جدولة') : hasSchedule ? (isEn ? 'Edit time' : 'تعديل الموعد') : (isEn ? 'Schedule' : 'جدولة')}</span>
                      </button>

                      {(item as Task).plan && onOpenPlanTask && (
                        <button type="button" className="soft-btn agenda-extra-btn" onClick={() => onOpenPlanTask(item as Task)}>
                          {(item as Task).plan!.kind === 'day' ? (isEn ? 'Start Assignment' : 'ابدأ المقرر') : (isEn ? 'Start Revision' : 'ابدأ المراجعة')}
                        </button>
                      )}
                      {(item as Task).hifz && onOpenHifzTask && (
                        <button type="button" className="soft-btn agenda-extra-btn" onClick={() => onOpenHifzTask((item as Task).hifz!)}>
                          {isEn ? 'Start Recitation' : 'ابدأ التسميع'}
                        </button>
                      )}
                      </div>)}

                    {isOpen && (
                      <div className="today-task-schedule" id={`task-schedule-${item.id}`}>
                        <div className="today-task-fields">
                          <label className="today-task-field today-task-field-date">
                            <span>{isEn ? 'Date' : 'التاريخ'}</span>
                            <input
                              type="date"
                              aria-label={isEn ? `Schedule date for ${item.title}` : `تاريخ جدولة ${item.title}`}
                              min={now}
                              value={dateByTask[item.id] ?? (isMissed ? now : scheduledDate) ?? (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now)}
                              onChange={event => setDateByTask(current => ({...current, [item.id]: event.target.value}))}
                            />
                          </label>

                          <label className="today-task-field today-task-field-time">
                            <span>{isEn ? 'Time' : 'الوقت'}</span>
                            <TaskTimeSelect
                              value={timeByTask[item.id] ?? ((isMissed ? '' : (timeOfTask(taskSchedules[item.id]) || (isDayPlan ? item.scheduledTime : ''))) || currentTime())}
                              label={isEn ? `Schedule time for ${item.title}` : `وقت جدولة ${item.title}`}
                              onChange={value => setTimeByTask(current => ({...current, [item.id]: value}))}
                            />
                          </label>

                          <div className="today-task-alert-row">
                            <label className="today-task-field today-task-field-lead">
                              <span>{isEn ? 'Reminder' : 'التنبيه'}</span>
                              <select
                                aria-label={isEn ? `Reminder lead time for ${item.title}` : `تنبيه قبل الموعد لـ ${item.title}`}
                                value={itemLeadMinutes === undefined ? '' : String(itemLeadMinutes)}
                                onChange={event => changeItemLeadMinutes(item.id, item.title, event.target.value)}
                              >
                                <option value="">{isEn ? `Default (${taskSettings.remind_before_minutes}m)` : `الافتراضي (${toAr(taskSettings.remind_before_minutes)} د)`}</option>
                                {LEAD_OPTIONS.map(opt => (
                                  <option key={opt.value} value={String(opt.value)}>{opt.fullLabel}</option>
                                ))}
                              </select>
                            </label>

                            <button
                              type="button"
                              className={`today-task-notify-btn${itemNotifyEnabled ? ' is-on' : ''}`}
                              aria-pressed={itemNotifyEnabled}
                              aria-label={
                                isEn
                                  ? (itemNotifyEnabled ? `Disable reminder for ${item.title}` : `Enable reminder for ${item.title}`)
                                  : (itemNotifyEnabled ? `إيقاف التنبيه لـ ${item.title}` : `تفعيل التنبيه لـ ${item.title}`)
                              }
                              onClick={() => toggleItemNotify(item.id, item.title)}
                            >
                              {itemNotifyEnabled ? <Bell size={15} aria-hidden="true"/> : <BellOff size={15} aria-hidden="true"/>}
                              <span>{itemNotifyEnabled ? (isEn ? 'On' : 'مفعّل') : (isEn ? 'Off' : 'موقوف')}</span>
                            </button>
                          </div>
                        </div>

                        <div className="today-task-field today-task-field-tone">
                          <span>{isEn ? 'Alert tone' : 'نغمة التنبيه'}</span>
                          <TaskToneSelectField
                            value={itemSoundId}
                            ariaLabel={isEn ? `Alert tone for ${item.title}` : `نغمة التنبيه لـ ${item.title}`}
                            onChange={soundId => changeItemSound(item.id, item.title, soundId)}
                            compact
                          />
                        </div>

                        <label className="today-task-alarm-mode">
                          <input
                            type="checkbox"
                            checked={itemAlarmMode}
                            aria-label={isEn ? `Alarm mode for ${item.title}` : `نمط منبه لـ ${item.title}`}
                            onChange={() => toggleItemAlarm(item.id, item.title)}
                          />
                          <span>{isEn ? 'Alarm mode (repeating ring)' : 'نمط منبه (رنين متكرر)'}</span>
                        </label>

                        <div className="today-task-footer">
                          <button
                            type="button"
                            className="today-task-draft-btn"
                            onClick={() => closeSchedule(item.id)}
                          >
                            {isEn ? 'Cancel' : 'إلغاء'}
                          </button>
                          <button
                            type="button"
                            className="primary today-task-confirm-btn"
                            onClick={() =>
                              confirmSchedule(
                                item.id,
                                item.title,
                                itemSource,
                                scheduledDate,
                                isDayPlan ? {slot: item.dayPlanSlot, itemId: item.dayPlanItemId, fallbackTime: item.scheduledTime} : undefined,
                              )
                            }
                          >
                            {isEn ? 'Confirm Schedule' : 'تأكيد الجدولة'}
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

        {agendaTab === 'daily' && dailyFilter === 'today' && (
          <ActiveTracksBridgeCard
            todayKey={now}
            variant="agenda"
            onOpenReflection={onOpenReflection}
            notify={notify}
          />
        )}

        {(doneInActivePeriod.length > 0 || doneDayPlanInActivePeriod.length > 0 || doneGoalInActivePeriod.length > 0) && (
          <details className="today-tasks-done">
            <summary>
              <CheckCircle2 size={16} aria-hidden="true"/>
              <span>
                {isEn
                  ? `Completed (${doneInActivePeriod.length + doneDayPlanInActivePeriod.length + doneGoalInActivePeriod.length})`
                  : `المنجزة (${toAr(doneInActivePeriod.length + doneDayPlanInActivePeriod.length + doneGoalInActivePeriod.length)})`}
              </span>
            </summary>
            <ul>
              {doneInActivePeriod.map(task => (
                <li key={task.id}>
                  <span className="agenda-done-title" data-no-translate="true">{builtinTitle(task.id, task.title, isEn)}</span>
                  <button
                    type="button"
                    className="soft-btn agenda-undo-item-btn"
                    aria-label={isEn ? `Undo completion for ${task.title}` : `إلغاء إنجاز ${task.title}`}
                    onClick={() => {
                      onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, false, nowDate) : item)));
                      notifyNativePrefsChanged();
                    }}
                  >
                    {isEn ? 'Undo' : 'إلغاء الإنجاز'}
                  </button>
                </li>
              ))}
              {doneDayPlanInActivePeriod.map(step => (
                <li key={step.id}>
                  <span className="agenda-done-title" data-no-translate="true">{builtinTitle(step.id, step.title, isEn)}</span>
                  {onUncompleteDayPlanStep && (
                    <button
                      type="button"
                      className="soft-btn agenda-undo-item-btn"
                      aria-label={isEn ? `Undo completion for ${step.title}` : `إلغاء إنجاز ${step.title}`}
                      onClick={() => {
                        onUncompleteDayPlanStep(step.dayPlanSlot, step.dayPlanItemId, now);
                        notifyNativePrefsChanged();
                      }}
                    >
                      {isEn ? 'Undo' : 'إلغاء الإنجاز'}
                    </button>
                  )}
                </li>
              ))}
              {doneGoalInActivePeriod.map(step => (
                <li key={step.id}>
                  <span className="agenda-done-title" data-no-translate="true">{step.title}</span>
                  <button
                    type="button"
                    className="soft-btn agenda-undo-item-btn"
                    aria-label={isEn ? `Undo completion for ${step.title}` : `إلغاء إنجاز ${step.title}`}
                    onClick={() => {
                      onGoals(
                        goals.map(goal =>
                          goal.id === step.goalId
                            ? {
                                ...goal,
                                steps: goalSteps(goal).map(item =>
                                  item.id === step.stepId ? setGoalStepDone(item, false, nowDate) : item,
                                ),
                              }
                            : goal,
                        ),
                      );
                      notifyNativePrefsChanged();
                    }}
                  >
                    {isEn ? 'Undo' : 'إلغاء الإنجاز'}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="today-tasks-back">
          <button type="button" className="soft-btn" onClick={onBack}>{isEn ? 'Back to My Day with Allah' : 'العودة إلى يومي مع الله'}</button>
        </div>
      </section>
    </div>
  );
}
