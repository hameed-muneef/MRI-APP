import {Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {Bell, BellOff, BellRing, CalendarClock, CheckCircle2, Clock3} from 'lucide-react';
import {type Period, type Task, type TaskSchedule, type Wird, today} from '../../app-state';
import type {Goal} from '../../goal-plan';
import {goalStepCompletionKey, goalStepDueDate, goalStepOccurrence, goalSteps, isGoalDateInRange} from '../../goal-plan';
import {TaskTimeSelect} from '../../TaskTimeSelect';
import {dateLabel, timeLabel} from '../../day-timing';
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
import TodayRemindersBlock from './TodayRemindersBlock';
import TodayWirdsBlock, {wirdsForAgendaPeriod} from './TodayWirdsBlock';
import type {CoachSettings} from '../../coach/types';
import type {WirdWithCoach} from '../../coach/habit';
import type {AchievementEntry} from '../../achievement/log';
import type {DayPlan} from '../../DayPlanner';
import type {DayRecords} from '../../day-tracking';
import type {MemorizationPassage} from '../../quran/types';

type AgendaTab = Period; // 'daily' | 'weekly' | 'monthly'
type DailySubFilter = 'today' | 'tomorrow' | 'overdue' | 'upcoming';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const toAr = (n: number | string) => String(n).replace(/\d/g, d => ARABIC_DIGITS[Number(d)]);

const LEAD_OPTIONS = [
  {value: 0, label: 'عند الموعد', fullLabel: 'عند الموعد فقط (٠ د)'},
  {value: 5, label: 'قبل ٥ د', fullLabel: 'قبل ٥ دقائق'},
  {value: 10, label: 'قبل ١٠ د', fullLabel: 'قبل ١٠ دقائق'},
  {value: 15, label: 'قبل ١٥ د', fullLabel: 'قبل ١٥ دقيقة'},
  {value: 30, label: 'قبل ٣٠ د', fullLabel: 'قبل ٣٠ دقيقة'},
  {value: 60, label: 'قبل ساعة', fullLabel: 'قبل ساعة (٦٠ د)'},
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

const dateAfter = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return new Intl.DateTimeFormat('en-CA').format(value);
};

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

type AgendaGoalItem = {
  id: string;
  title: string;
  period: 'goal';
  scheduledDate: string;
  sourceLabel: string;
  goalId: string;
  stepId: string;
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

  const now = today();
  const tomorrow = dateAfter(now, 1);
  const currentTime = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const timeOfTask = (schedule?: {initialTime?: string; confirmedTime?: string}) =>
    schedule?.confirmedTime ?? schedule?.initialTime ?? '';

  const formatSourceLabel = (task: Task) =>
    task.plan && task.sourceLabel
      ? task.sourceLabel
      : task.sourceLabel
        ? task.sourceLabel
        : task.period === 'daily'
          ? 'يومي مع الله'
          : task.period === 'weekly'
            ? 'أسبوعي مع الله'
            : 'شهري مع الله';

  const matchesDailySubFilter = (date: string, sub: DailySubFilter) =>
    sub === 'today'
      ? date === now
      : sub === 'tomorrow'
        ? date === tomorrow
        : sub === 'upcoming'
          ? date > tomorrow
          : date < now;

  // Build tasks for any period tab (also used for tab count badges)
  const buildTasksForTab = (tab: AgendaTab, sub: DailySubFilter) =>
    tasks
      .filter(task => {
        if (isTaskDone(task)) return false;
        const savedDate = taskSchedules[task.id]?.confirmedDate ?? taskSchedules[task.id]?.initialDate;
        if (tab === 'weekly') return task.period === 'weekly';
        if (tab === 'monthly') return task.period === 'monthly';
        // Daily tab
        if (savedDate) return matchesDailySubFilter(savedDate, sub);
        if (sub === 'today') return task.period === 'daily' || task.scheduledDate === now;
        if (sub === 'tomorrow') return task.scheduledDate === tomorrow;
        if (sub === 'upcoming') return Boolean(task.scheduledDate && task.scheduledDate > tomorrow);
        return Boolean(task.scheduledDate && task.scheduledDate < now);
      })
      .map(task => ({
        ...task,
        sourceLabel: formatSourceLabel(task),
      }));

  // Build goal steps for any period tab
  const buildGoalTasksForTab = (tab: AgendaTab, sub: DailySubFilter): AgendaGoalItem[] =>
    goals.flatMap(goal =>
      goalSteps(goal).flatMap(step => {
        if (tab === 'weekly' || tab === 'monthly') {
          if (step.period !== tab) return [];
          if (!isGoalDateInRange(goal, now)) return [];
          const key = goalStepCompletionKey(step, new Date(`${now}T12:00:00`));
          if (step.done[key]) return [];
          const dueDate = goalStepDueDate(step, new Date(`${now}T12:00:00`));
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

        // Daily tab (today / tomorrow / overdue / upcoming)
        let dueDate = sub === 'today' ? now : tomorrow;
        if (sub === 'upcoming') {
          // A goal step lands after tomorrow only when it carries its own date.
          if (step.period !== 'custom' || !step.customDate || step.customDate <= tomorrow) return [];
          dueDate = step.customDate;
        }
        if (sub === 'overdue') {
          if (!isGoalDateInRange(goal, now)) return [];
          if (step.period === 'daily') {
            if (!goal.createdAt || goal.createdAt >= now) return [];
            dueDate = goal.createdAt;
          } else if (step.period === 'custom') {
            if (!step.customDate || step.customDate >= now) return [];
            dueDate = step.customDate;
          } else {
            const upcoming = goalStepDueDate(step, new Date(`${now}T12:00:00`));
            const previous = new Date(`${upcoming}T12:00:00`);
            if (step.period === 'weekly') previous.setDate(previous.getDate() - 7);
            else if (step.period === 'monthly') previous.setDate(0);
            else previous.setFullYear(previous.getFullYear() - 1);
            dueDate = new Intl.DateTimeFormat('en-CA').format(previous);
            if (dueDate >= now) return [];
          }
        }
        if (!dueDate || !goalStepOccurrence(goal, step, dueDate)) return [];
        const id = `goal:${goal.id}:${step.id}`;
        if (step.period !== 'custom' && step.period !== 'daily') {
          const saved = taskSchedules[id]?.confirmedDate ?? taskSchedules[id]?.initialDate;
          if (saved && saved !== dueDate) return [];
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

  const items = useMemo(
    () => buildTasksForTab(agendaTab, dailyFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, agendaTab, dailyFilter, now, tomorrow, taskSchedules],
  );

  const goalTasks = useMemo(
    () => buildGoalTasksForTab(agendaTab, dailyFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [goals, agendaTab, dailyFilter, now, tomorrow, taskSchedules],
  );

  const safeWirds = wirds ?? [];
  const tabCounts = useMemo(() => {
    const dailyCount =
      buildTasksForTab('daily', 'today').length +
      buildGoalTasksForTab('daily', 'today').length +
      wirdsForAgendaPeriod(safeWirds, tasks, 'daily').length;
    const weeklyCount =
      buildTasksForTab('weekly', 'today').length +
      buildGoalTasksForTab('weekly', 'today').length +
      wirdsForAgendaPeriod(safeWirds, tasks, 'weekly').length;
    const monthlyCount =
      buildTasksForTab('monthly', 'today').length +
      buildGoalTasksForTab('monthly', 'today').length +
      wirdsForAgendaPeriod(safeWirds, tasks, 'monthly').length;
    const overdueCount =
      buildTasksForTab('daily', 'overdue').length +
      buildGoalTasksForTab('daily', 'overdue').length;
    const upcomingCount =
      buildTasksForTab('daily', 'upcoming').length +
      buildGoalTasksForTab('daily', 'upcoming').length;
    return {daily: dailyCount, weekly: weeklyCount, monthly: monthlyCount, overdue: overdueCount, upcoming: upcomingCount};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, goals, safeWirds, taskSchedules, now, tomorrow]);

  const activeWirdsCount = useMemo(
    () => (agendaTab === 'daily' && dailyFilter !== 'today' ? 0 : wirdsForAgendaPeriod(safeWirds, tasks, agendaTab).length),
    [safeWirds, tasks, agendaTab, dailyFilter],
  );

  const baseItems = [...items, ...goalTasks];

  // «الأقرب الآن»: أقرب 4 مهام قادمة إلى الساعة الحالية، والمهام التي فات وقتها تُنقل تلقائيًا للأسفل
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 20000);
    return () => window.clearInterval(id);
  }, []);

  const isTodayView = agendaTab === 'daily' && dailyFilter === 'today';

  const orderedToday = useMemo(() => {
    if (!isTodayView) return null;
    return orderTodayAgendaItems(
      baseItems.map(item => {
        const sch = taskSchedules[item.id];
        return {id: item.id, time: sch?.confirmedTime ?? sch?.initialTime ?? ''};
      }),
      new Date(clock),
      4,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTodayView, baseItems.map(i => i.id).join('|'), taskSchedules, clock]);

  const itemById = new Map(baseItems.map(item => [item.id, item]));
  const nextUpItems = orderedToday ? orderedToday.nextUp.map(r => itemById.get(r.id)!).filter(Boolean) : [];
  const laterTodayItems = orderedToday ? orderedToday.laterToday.map(r => itemById.get(r.id)!).filter(Boolean) : [];
  const untimedItems = orderedToday ? orderedToday.untimedIds.map(id => itemById.get(id)!).filter(Boolean) : [];
  const missedItems = orderedToday ? orderedToday.missed.map(r => itemById.get(r.id)!).filter(Boolean) : [];

  const allItems = isTodayView
    ? [...nextUpItems, ...laterTodayItems, ...untimedItems, ...missedItems]
    : baseItems;

  const laterHeadingAt = nextUpItems.length;
  const untimedHeadingAt = nextUpItems.length + laterTodayItems.length;
  const missedHeadingAt = nextUpItems.length + laterTodayItems.length + untimedItems.length;

  const source = (task: Task & {sourceLabel?: string}) =>
    task.sourceLabel ?? formatSourceLabel(task);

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
    if (task.plan?.kind !== 'day') onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, true) : item)));
    notifyNativePrefsChanged();
    setNotice(task.plan?.kind === 'day'
      ? `تم تسجيل إنجاز «${task.title}» وتقدّمت الخطة.`
      : `تم تسجيل إنجاز «${task.title}» في سجل الإنجاز.`);
  };

  const complete = (task: Task) => {
    setUndo({label: task.title, before: tasks});
    onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, true) : item)));
    if (task.id.startsWith('quran:')) onQuranTaskComplete?.(task.id);
    if (openScheduleId === task.id) setOpenScheduleId(null);
    notifyNativePrefsChanged();
  };

  const completeGoal = (goalId: string, stepId: string, stepTitle: string) => {
    setUndo({label: stepTitle, beforeGoals: goals});
    onGoals(
      goals.map(goal =>
        goal.id === goalId
          ? {
              ...goal,
              steps: goalSteps(goal).map(step =>
                step.id === stepId ? {...step, done: {...step.done, [goalStepCompletionKey(step)]: true}} : step,
              ),
            }
          : goal,
      ),
    );
    if (openScheduleId === `goal:${goalId}:${stepId}`) setOpenScheduleId(null);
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

  // إغلاق لوحة الجدولة يمسح المسودة، عشان إعادة الفتح تبدأ من الحالة الحالية
  const closeSchedule = (id: string) => {
    setOpenScheduleId(null);
    setDateByTask(current => {
      const next = {...current};
      delete next[id];
      return next;
    });
    setTimeByTask(current => {
      const next = {...current};
      delete next[id];
      return next;
    });
  };

  const confirmSchedule = (id: string, title: string, sourceLabel: string) => {
    const existing = taskSchedules[id];
    // مهمة فات موعدها: المسودة تبدأ من الآن، مش من التاريخ القديم
    const missed = isAgendaScheduleMissed(
      existing?.confirmedDate ?? existing?.initialDate,
      existing?.confirmedTime ?? existing?.initialTime,
      now,
      new Date(clock),
    );
    const date = dateByTask[id]
      ?? (missed ? now : existing?.initialDate ?? existing?.confirmedDate)
      ?? (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now);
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
      // مهمة من غير جدولة: الاختيار بيتحفظ مع الموعد لما يتحدد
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

  const doneInActivePeriod = tasks.filter(
    task => task.period === agendaTab && isTaskDone(task) && !task.plan && !task.hifz && !task.id.startsWith('quran:'),
  );

  const showWirdsBlock = agendaTab !== 'daily' || dailyFilter === 'today';

  const selectAgendaTab = (next: AgendaTab) => {
    setAgendaTab(next);
    setOpenScheduleId(null);
    setNotice('');
  };

  // تبويبات بنمط ARIA: الأسهم تنقل التركيز والاختيار. الواجهة عربية (RTL) فالسهم الأيسر ينتقل للتبويب التالي بصريًا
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
        className="panel agenda-panel"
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
              onClick={() => {setDailyFilter('today'); setNotice('');}}
            >
              مهام اليوم
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'tomorrow'}
              className={dailyFilter === 'tomorrow' ? 'active' : ''}
              onClick={() => {setDailyFilter('tomorrow'); setNotice('');}}
            >
              غدًا
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'overdue'}
              className={dailyFilter === 'overdue' ? 'active' : ''}
              onClick={() => {setDailyFilter('overdue'); setNotice('');}}
            >
              متأخرة{tabCounts.overdue > 0 ? ` (${toAr(tabCounts.overdue)})` : ''}
            </button>
            <button
              type="button"
              aria-pressed={dailyFilter === 'upcoming'}
              className={dailyFilter === 'upcoming' ? 'active' : ''}
              onClick={() => {setDailyFilter('upcoming'); setNotice('');}}
            >
              قادمة{tabCounts.upcoming > 0 ? ` (${toAr(tabCounts.upcoming)})` : ''}
            </button>
          </div>
        )}

        {undo && (
          <p className="hint" role="status">
            تم تسجيل إنجاز «{undo.label}» في سجل الإنجاز.{' '}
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
              تراجع
            </button>{' '}
            <button type="button" className="soft-btn" aria-label="إغلاق" onClick={() => setUndo(null)}>✕</button>
          </p>
        )}

        {confirmDone && (
          <div
            ref={confirmBoxRef}
            className="notif-confirm"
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

        {notice && <p className="hint" role="status">{notice}</p>}

        {isTodayView && <TodayRemindersBlock/>}

        {showWirdsBlock && (
          <TodayWirdsBlock
            wirds={safeWirds}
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
          activeWirdsCount === 0 && (
            <div className="agenda-empty">
              <CheckCircle2 size={24} aria-hidden="true"/>
              <p className="muted">
                {agendaTab === 'daily'
                  ? dailyFilter === 'today'
                    ? 'أحسنت! لا توجد مهام متبقية لليوم.'
                    : dailyFilter === 'tomorrow'
                      ? 'لا توجد مهام مجدولة لغدٍ بعد.'
                      : dailyFilter === 'upcoming'
                        ? 'لا توجد مهام مجدولة بعد غدٍ.'
                        : 'لا توجد مهام متأخرة.'
                  : agendaTab === 'weekly'
                    ? 'أحسنت! لا توجد مهام متبقية لهذا الأسبوع.'
                    : 'أحسنت! لا توجد مهام متبقية لهذا الشهر.'}
              </p>
            </div>
          )
        ) : (
          <ul className="today-task-list">
            {allItems.map((item, index) => {
              const isGoal = 'goalId' in item;
              const itemSource = source(item as Task & {sourceLabel?: string});
              const schedule = taskSchedules[item.id];
              const itemNotifyEnabled = notifyDraftByTask[item.id] ?? schedule?.notifyEnabled ?? true;
              const itemLeadMinutes = item.id in leadDraftByTask ? leadDraftByTask[item.id] : schedule?.remindBeforeMinutes;
              const itemAlarmMode = alarmDraftByTask[item.id] ?? schedule?.alarmMode === true;
              const effectiveLead = itemLeadMinutes ?? taskSettings.remind_before_minutes;
              const scheduledDate = schedule?.confirmedDate ?? schedule?.initialDate;
              const scheduledTime = schedule?.confirmedTime ?? schedule?.initialTime;
              const hasSchedule = Boolean(scheduledDate);
              const isOpen = openScheduleId === item.id;

              const agendaMeta = isTodayView ? orderedToday?.metaById.get(item.id) : undefined;
              const isMissed =
                agendaMeta?.state === 'missed' ||
                (agendaTab === 'daily' && dailyFilter === 'overdue') ||
                (!isTodayView && isAgendaScheduleMissed(scheduledDate, scheduledTime, now, new Date(clock)));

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
                  <li className={`today-task-card${isMissed ? ' is-missed' : ''}${isOpen ? ' is-schedule-open' : ''}`}>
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
                    </div>

                    {hasSchedule && (
                      <div className="today-task-meta">
                        <span className="today-task-meta-item is-confirmed">
                          <CalendarClock size={13} aria-hidden="true"/>
                          <span>مجدول: <span>{dateLabel(scheduledDate)}{scheduledTime ? ` · ${timeLabel(scheduledTime)}` : ''}</span></span>
                        </span>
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
                      </div>
                    )}

                    <div className="today-task-actions">
                      <button
                        type="button"
                        className="today-task-complete-btn"
                        aria-label="إنجاز"
                        onClick={() => (isGoal ? completeGoal(item.goalId, item.stepId, item.title) : requestComplete(item as Task))}
                      >
                        <CheckCircle2 size={16} aria-hidden="true"/>
                        <span className="today-task-btn-label">إنجاز</span>
                      </button>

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
                        <button type="button" className="soft-btn" onClick={() => onOpenPlanTask(item as Task)}>
                          {(item as Task).plan!.kind === 'day' ? 'ابدأ المقرر' : 'ابدأ المراجعة'}
                        </button>
                      )}
                      {(item as Task).hifz && onOpenHifzTask && (
                        <button type="button" className="soft-btn" onClick={() => onOpenHifzTask((item as Task).hifz!)}>
                          ابدأ التسميع
                        </button>
                      )}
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
                              value={dateByTask[item.id] ?? (isMissed ? now : schedule?.initialDate ?? schedule?.confirmedDate) ?? (dailyFilter === 'tomorrow' && agendaTab === 'daily' ? tomorrow : now)}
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
                            onClick={() => confirmSchedule(item.id, item.title, itemSource)}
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
        )}

        {doneInActivePeriod.length > 0 && (
          <details className="today-tasks-done">
            <summary>المنجزة ({toAr(doneInActivePeriod.length)})</summary>
            <ul>
              {doneInActivePeriod.map(task => (
                <li key={task.id}>
                  <span>{task.title}</span>{' '}
                  <button
                    type="button"
                    className="soft-btn"
                    aria-label={`إلغاء إنجاز ${task.title}`}
                    onClick={() => {
                      onTasks(tasks.map(item => (item.id === task.id ? markTaskDone(item, false) : item)));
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
          <BellRing size={15}/> {activeSummary} · إعدادات التذكير
        </button>

        <div className="today-tasks-back">
          <button type="button" className="soft-btn" onClick={onBack}>العودة إلى يومي مع الله</button>
        </div>
      </section>
    </div>
  );
}
