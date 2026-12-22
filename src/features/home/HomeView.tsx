import {
  Trophy,
  BookOpen,
  BookMarked,
  CalendarDays,
  CalendarRange,
  Heart,
  Shield,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  MonitorPlay,
  Check,
  Sparkles,
  Volume2,
  VolumeX,
  Sun,
  Plus,
} from 'lucide-react';
import {type Task, type TaskSchedule, type View, type Wird} from '../../app-state';
import type {AchievementEntry} from '../../achievement/log';
import {goalStepCompletionKey, goalSteps, type Goal} from '../../goal-plan';
import type {CourseCoach} from '../../coach/course';
import type {WirdWithCoach} from '../../coach/habit';
import type {NeglectedGoalAlert, OverdueTaskAlert, ReflectionNote, SeasonalPrompt} from '../../coach/motivator';
import {resolveHijriOffset, type CoachSettings} from '../../coach/types';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import type {MemorizationPassage} from '../../quran/types';
import {everyAyahUrl} from '../../quran/ayah-audio';
import {type PrayerLocation} from '../../prayer-location';
import {hijriDate} from '../../hijri';
import HomeDashboard from './HomeDashboard.tsx';
import {goalStepsForHome, nearestTasks, planStepsToday, wirdsForHome, type HomeTask} from '../../home-tasks';
import {orderTodayAgendaItems} from '../tasks/agenda-order';
import {resolveTaskSourceKind} from '../tasks/task-source-style';
import '../tasks/task-source-accents.css';
import {lazy, Suspense, useEffect, useRef, useState} from 'react';
const SmartCoachCard = lazy(() => import('../../coach/SmartCoachCard'));
import type {DayPlan} from '../../DayPlanner';
import {localDateKey, type DayRecords} from '../../day-tracking';
import {type SectionId} from '../../section-theme';
import {isTaskDone, markTaskDone} from '../../task-periods';
import {dailyAyah} from './daily-ayah';
import {useLocale, type Locale} from '../../i18n/locale';
import {surahNameEn} from '../../i18n/surah-names-en';
import {builtinTitle} from '../../i18n/builtin-labels';
import ActiveTracksBridgeCard from '../reflection/ActiveTracksBridgeCard';
import './home-calm.css';

const agendaTimeFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'});
const agendaTimeFmtEn = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
const dayFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});
const dayFmtEn = new Intl.DateTimeFormat('en-US', {day: 'numeric', month: 'short'});

function homeTaskWhen(date: string, overdue: boolean, todayKey: string, tomorrowKey: string, locale: Locale): string {
  const isEn = locale === 'en';
  const day = date === todayKey
    ? (isEn ? 'Today' : 'اليوم')
    : date === tomorrowKey
      ? (isEn ? 'Tomorrow' : 'غدًا')
      : (isEn ? dayFmtEn : dayFmtAr).format(new Date(`${date}T12:00:00`));
  return `${overdue ? (isEn ? 'Overdue · ' : 'متأخرة · ') : ''}${day}`;
}

const pathways: Array<{
  id: 'day' | 'week' | 'goals' | 'coach';
  title: string;
  titleEn: string;
  section: SectionId;
  tone: 'day' | 'week' | 'goals' | 'coach';
}> = [
  {id: 'day', title: 'يومي مع الله', titleEn: 'Daily', section: 'daily', tone: 'day'},
  {id: 'week', title: 'أسبوعي مع الله', titleEn: 'Weekly', section: 'planning', tone: 'week'},
  {id: 'goals', title: 'المؤمن القوي', titleEn: 'Goals', section: 'strong', tone: 'goals'},
  {id: 'coach', title: 'المدرّب الذكي', titleEn: 'Coach', section: 'daily', tone: 'coach'},
];

const MINI_RING_R = 9;
const MINI_RING_C = 2 * Math.PI * MINI_RING_R;

export default function HomeView({
  navigate,
  admin = false,
  prayers = {},
  prayerLocation,
  onPrayerLocation,
  currentDate,
  tasks = [],
  taskSchedules = {},
  onTaskSchedules,
  onTasks,
  onCompleteDayPlanStep,
  onCompleteWird,
  dayPlan,
  dayRecords,
  goals = [],
  wirds = [],
  reflections = [],
  courseCoach,
  coachSettings,
  onCoachSettings,
  achievementLog = [],
  quranPassages = [],
  notify,
  onOpenQuran,
  onUpdateGoal,
  onUpdateWird,
}: {
  goals?: Goal[];
  wirds?: Wird[];
  reflections?: ReflectionNote[];
  courseCoach?: CourseCoach;
  coachSettings?: CoachSettings;
  onCoachSettings?: (settings: CoachSettings) => void;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  navigate: (view: View) => void;
  admin?: boolean;
  prayers?: Record<string, string>;
  prayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
  currentDate?: string;
  tasks?: Task[];
  taskSchedules?: Record<string, TaskSchedule>;
  onTaskSchedules?: (schedules: Record<string, TaskSchedule>) => void;
  onTasks?: (tasks: Task[]) => void;
  onCompleteDayPlanStep?: (slot: string, itemId: string, title: string, dateKey: string) => void;
  onCompleteWird?: (wirdId: string) => void;
  notify?: (message: string) => void;
  onOpenQuran?: (surah?: number) => void;
  onUpdateGoal?: (goal: Goal) => void;
  onUpdateWird?: (wird: WirdWithCoach) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const DirArrow = isEn ? ArrowRight : ArrowLeft;
  const agendaTimeFmt = isEn ? agendaTimeFmtEn : agendaTimeFmtAr;

  const dateObj = currentDate ? new Date(`${currentDate}T12:00:00`) : new Date();
  const ayah = dailyAyah(dateObj);
  const hijri = hijriDate(dateObj, locale, resolveHijriOffset(coachSettings));
  const gregorian = new Intl.DateTimeFormat(isEn ? 'en-US' : 'ar-EG-u-nu-latn', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dateObj);

  const [ayahExpanded, setAyahExpanded] = useState(false);
  const [ayahPlaying, setAyahPlaying] = useState(false);
  const ayahAudioRef = useRef<HTMLAudioElement | null>(null);
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (ayahAudioRef.current) {
        ayahAudioRef.current.pause();
        ayahAudioRef.current = null;
      }
    };
  }, []);

  const toggleAyahAudio = () => {
    if (ayahPlaying && ayahAudioRef.current) {
      ayahAudioRef.current.pause();
      setAyahPlaying(false);
      return;
    }
    try {
      const url = everyAyahUrl('Alafasy_128kbps', ayah.s, ayah.a);
      if (!ayahAudioRef.current || ayahAudioRef.current.src !== url) {
        if (ayahAudioRef.current) ayahAudioRef.current.pause();
        const audio = new Audio(url);
        audio.onended = () => setAyahPlaying(false);
        audio.onerror = () => {
          setAyahPlaying(false);
          notify?.(isEn ? 'Could not play recitation right now' : 'تعذّر تشغيل التلاوة الآن');
        };
        ayahAudioRef.current = audio;
      }
      ayahAudioRef.current.currentTime = 0;
      void ayahAudioRef.current.play().then(
        () => setAyahPlaying(true),
        () => {
          setAyahPlaying(false);
          notify?.(isEn ? 'Could not play recitation right now' : 'تعذّر تشغيل التلاوة الآن');
        },
      );
    } catch {
      setAyahPlaying(false);
    }
  };

  const now = new Date(clock);
  const todayKey = localDateKey(now);
  const tomorrowKey = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const doneStepIds = new Set(
    (dayRecords?.[todayKey]?.items ?? []).filter(item => item.status === 'done').map(item => item.id),
  );
  const todayTasks = tasks.filter(t => t.period === 'daily' && (!t.scheduledDate || t.scheduledDate === todayKey));
  const todayTasksCount = todayTasks.length;
  const todayDoneTasksCount = todayTasks.filter(t => isTaskDone(t, now)).length;
  const dayPlanActs = Object.values(dayPlan?.activities ?? {})
    .flat()
    .filter(act => !act.id.startsWith('confirmed:'));
  const dayPlanDoneCount = dayPlanActs.filter(
    act => dayPlan?.completed?.[act.id] === todayKey || doneStepIds.has(act.id),
  ).length;
  const todayTotalCount = todayTasksCount + dayPlanActs.length;
  const todayDoneTotalCount = todayDoneTasksCount + dayPlanDoneCount;
  const hasTodayItems = todayTotalCount > 0;
  const allTodayDone = hasTodayItems && todayDoneTotalCount >= todayTotalCount;
  const progressRatio = hasTodayItems ? Math.min(1, Math.max(0, todayDoneTotalCount / todayTotalCount)) : 0;
  const progressRingOffset = MINI_RING_C * (1 - progressRatio);
  const progressBadgeText = hasTodayItems
    ? (isEn ? `${todayDoneTotalCount}/${todayTotalCount} done` : `${todayDoneTotalCount}/${todayTotalCount} تم الإنجاز`)
    : (isEn ? 'Overview' : 'الإنجاز');

  const candidates = nearestTasks(tasks, taskSchedules, prayers, now, 60, [
    ...planStepsToday(dayPlan, prayers, now, doneStepIds, taskSchedules),
    ...goalStepsForHome(goals, taskSchedules, prayers, now),
    ...wirdsForHome(wirds, tasks, taskSchedules, prayers, now),
  ]);
  const todayCands = candidates.filter(t => t.date === todayKey && !t.overdue);
  const todayById = new Map(todayCands.map(t => [t.id, t]));
  const ordered = orderTodayAgendaItems(todayCands.map(t => ({id: t.id, time: t.time})), now, 4);
  const futureCands = candidates.filter(t => t.date > todayKey);
  const pastDayCands = candidates.filter(t => t.overdue);
  const allUpcomingTasks: (HomeTask & {live?: string; liveState?: string; missedToday?: boolean})[] = [
    ...ordered.nextUp.map(r => ({...todayById.get(r.id)!, live: r.label, liveState: r.state})),
    ...ordered.laterToday.map(r => ({...todayById.get(r.id)!, live: r.label, liveState: r.state})),
    ...ordered.untimedIds.map(id => todayById.get(id)!),
    ...futureCands,
    ...ordered.missed.map(r => ({
      ...todayById.get(r.id)!,
      live: isEn ? `Missed · ${r.label}` : `فات وقتها · ${r.label}`,
      liveState: 'missed',
      missedToday: true,
    })),
    ...pastDayCands,
  ];
  const upcomingTasks = allUpcomingTasks.slice(0, 4);
  const remainingAgendaCount = Math.max(0, allUpcomingTasks.length - upcomingTasks.length);

  const handleAddSeasonalTask = (prompt: SeasonalPrompt) => {
    if (!onTasks) return;
    const title = isEn ? prompt.actionTaskTitleEn : prompt.actionTaskTitleAr;
    if (tasks.some(t => t.title.trim() === prompt.actionTaskTitleAr || t.title.trim() === prompt.actionTaskTitleEn)) return;
    const newTask: Task = {
      id: `season:${prompt.id}:${todayKey}`,
      title,
      period: 'daily',
      done: false,
      optional: false,
      scheduledDate: todayKey,
      sourceLabel: isEn ? 'Blessed Season' : 'موسم طاعة',
    };
    onTasks([...tasks, newTask]);
    notify?.(isEn ? `Added "${title}" to today’s tasks` : `أُضيفت «${title}» إلى مهام اليوم`);
  };

  const handleScheduleOverdueToday = (alert: OverdueTaskAlert) => {
    if (!onTaskSchedules) return;
    const existing = taskSchedules[alert.taskId];
    onTaskSchedules({
      ...taskSchedules,
      [alert.taskId]: {
        ...existing,
        title: alert.title,
        sourceLabel: alert.sourceLabel ?? existing?.sourceLabel ?? (isEn ? 'Daily Task' : 'مهمة يومية'),
        initialDate: todayKey,
        initialTime: alert.suggestedTime,
        confirmedDate: todayKey,
        confirmedTime: alert.suggestedTime,
        notifyEnabled: true,
      },
    });
    if (onTasks) {
      onTasks(tasks.map(t => (t.id === alert.taskId ? {...t, scheduledDate: todayKey} : t)));
    }
    notifyNativePrefsChanged();
    notify?.(
      isEn
        ? `Scheduled "${alert.title}" for today at ${alert.suggestedTime}`
        : `تم تثبيت «${alert.title}» اليوم الساعة ${alert.suggestedTime}`,
    );
  };

  const handlePullGoalStepToToday = (alert: NeglectedGoalAlert) => {
    if (!onTasks) return;
    if (tasks.some(t => t.title.trim() === alert.nextStepTitle.trim() && (!t.scheduledDate || t.scheduledDate === todayKey))) return;
    const newTask: Task = {
      id: `goal-pull:${alert.goalId}:${alert.nextStepId ?? 'step'}:${todayKey}`,
      title: alert.nextStepTitle,
      period: 'daily',
      done: false,
      optional: false,
      scheduledDate: todayKey,
      sourceLabel: alert.goalTitle,
    };
    onTasks([...tasks, newTask]);
    notify?.(
      isEn
        ? `Added "${alert.nextStepTitle}" from "${alert.goalTitle}" to today`
        : `أُضيفت «${alert.nextStepTitle}» من هدف «${alert.goalTitle}» إلى مهام اليوم`,
    );
  };

  const handleCarryRemainingToTomorrow = (taskIds: string[], nextDateKey: string) => {
    if (!onTasks || taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    onTasks(tasks.map(t => (idSet.has(t.id) ? {...t, scheduledDate: nextDateKey} : t)));
    if (onTaskSchedules) {
      const nextSchedules = {...taskSchedules};
      let touched = false;
      for (const id of taskIds) {
        const existing = nextSchedules[id];
        if (existing) {
          nextSchedules[id] = {...existing, initialDate: nextDateKey, confirmedDate: nextDateKey};
          touched = true;
        }
      }
      if (touched) {
        onTaskSchedules(nextSchedules);
        notifyNativePrefsChanged();
      }
    }
    notify?.(
      isEn
        ? `Carried ${taskIds.length} remaining tasks to tomorrow`
        : `تم ترحيل ${taskIds.length} مهام متبقية إلى الغد`,
    );
  };

  return <>
    {/* Date pill below header */}
    <div className="home-date-bar home-date-compact" aria-label={isEn ? 'Today’s date' : 'تاريخ اليوم'}>
      <CalendarDays size={15} aria-hidden="true"/>
      <div className="home-date-text">
        {hijri && <span className="home-hijri-date">{hijri}</span>}
        <span className="home-greg-date">{gregorian}</span>
      </div>
    </div>

    {/* SECTION 1 — Compact Featured Card (Ayah of the Day) */}
    <section className="hero home-hero-compact">
      <div className="hero-pattern"/>
      <div className="hero-content">
        <span className="hero-ayah-label">{isEn ? 'Ayah of the Day' : 'آية اليوم'}</span>
        <p
          className={`hero-copy hero-ayah${ayahExpanded ? ' is-expanded' : ''}`}
          onClick={() => setAyahExpanded(v => !v)}
        >
          <span className="hero-ayah-text" lang="ar" data-no-translate="true">{ayah.text}</span>
        </p>
        <div className="home-hero-footer">
          <span className="hero-ayah-ref" data-no-translate={isEn ? undefined : 'true'}>
            {isEn ? `${surahNameEn(ayah.s) ?? ayah.surah} ${ayah.a}` : ayah.ref}
          </span>
          <div className="home-hero-actions">
            <button
              type="button"
              className={`hero-audio-btn${ayahPlaying ? ' is-playing' : ''}`}
              onClick={toggleAyahAudio}
              aria-label={ayahPlaying ? (isEn ? 'Stop verse recitation' : 'إيقاف تلاوة الآية') : (isEn ? 'Listen to verse' : 'استمع إلى الآية')}
              title={ayahPlaying ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Listen' : 'استماع')}
            >
              {ayahPlaying ? <VolumeX size={17} aria-hidden="true"/> : <Volume2 size={17} aria-hidden="true"/>}
            </button>
            <button className="hero-btn" onClick={() => navigate('day')}>
              {isEn ? 'Start Your Day' : 'ابدأ يومك'} <DirArrow size={15} aria-hidden="true"/>
            </button>
          </div>
        </div>
      </div>
      <div className="hero-art"><div className="arch"><BookOpen size={64} strokeWidth={1.1}/><span lang="ar" data-no-translate="true">وَكُونُوا رَبَّانِيِّينَ</span></div></div>
    </section>

    {/* SECTION 2 — Visual Prayer Time Card (Circular ring + 5-prayer timeline) */}
    <HomeDashboard
      prayers={prayers}
      prayerLocation={prayerLocation}
      onPrayerLocation={onPrayerLocation}
      notify={notify}
      navigate={navigate}
    />

    {/* SECTION 3 — Unified Today's Progress & Agenda (All-in-One) */}
    <section className="home-today-entry home-today-list home-unified-agenda" onClick={() => navigate('tasks')}>
      <div className="hua-head">
        <button
          type="button"
          className="home-tasks-head hua-title-btn"
          onClick={e => {
            e.stopPropagation();
            navigate('tasks');
          }}
        >
          <span className="home-today-icon hua-trophy-chip" aria-hidden="true">
            <Trophy size={17}/>
          </span>
          <strong>{isEn ? 'Today’s Agenda' : 'أجندة اليوم'}</strong>
        </button>

        <button
          type="button"
          className={`home-achievement-entry hua-progress-btn${hasTodayItems ? '' : ' is-quiet'}`}
          data-section="journey"
          data-view="achievement"
          onClick={e => {
            e.stopPropagation();
            navigate('achievement');
          }}
        >
          {hasTodayItems && (
            <span className="hua-mini-ring" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <defs>
                  <linearGradient id="huaRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--rb-ring-start, #1B4965)" />
                    <stop offset="100%" stopColor="var(--rb-ring-end, #4B5EAA)" />
                  </linearGradient>
                </defs>
                <circle className="hua-mini-track" cx="12" cy="12" r={MINI_RING_R} />
                {progressRatio > 0 && (
                  <circle
                    className="hua-mini-arc"
                    cx="12"
                    cy="12"
                    r={MINI_RING_R}
                    stroke="url(#huaRingGrad)"
                    strokeDasharray={MINI_RING_C}
                    strokeDashoffset={progressRingOffset}
                  />
                )}
              </svg>
            </span>
          )}
          <small className="hua-progress-label">{progressBadgeText}</small>
          <DirChevron size={14} className="hua-progress-chevron" aria-hidden="true"/>
        </button>
      </div>

      {upcomingTasks.length === 0 ? (
        allTodayDone ? (
          <div className="hua-empty-row">
            <small className="home-tasks-empty">
              {isEn ? 'All today’s tasks completed' : 'أتممت مهام اليوم بحمد الله'}
            </small>
          </div>
        ) : (
          <div className="hua-empty-state">
            <p className="hua-empty-copy">
              {isEn ? 'No tasks added for today yet' : 'لم تسجّل مهام اليوم بعد'}
            </p>
            <button
              type="button"
              className="hua-empty-cta"
              onClick={e => {
                e.stopPropagation();
                navigate('day');
              }}
            >
              <Plus size={15} aria-hidden="true"/>
              <span>{isEn ? 'Add Task' : 'إضافة مهمة'}</span>
            </button>
          </div>
        )
      ) : (
        <ul className="home-tasks-rows hua-pill-list">
          {upcomingTasks.map(task => {
            const late = task.overdue;
            const missed = Boolean(task.missedToday);
            const sourceKind = task.sourceKind ?? resolveTaskSourceKind({id: task.id});
            const isPlanStep = task.id.startsWith('plan:');
            const isGoalStep = task.id.startsWith('goal:');
            const isWirdStep = task.id.startsWith('wird:');
            const canComplete = isPlanStep
              ? Boolean(onCompleteDayPlanStep)
              : isGoalStep
                ? Boolean(onUpdateGoal)
                : isWirdStep
                  ? Boolean(onCompleteWird)
                  : Boolean(onTasks);
            const handleComplete = () => {
              if (isPlanStep) {
                const rest = task.id.slice('plan:'.length);
                const sep = rest.indexOf(':');
                if (sep > 0) onCompleteDayPlanStep?.(rest.slice(0, sep), rest.slice(sep + 1), task.title, todayKey);
              } else if (isGoalStep) {
                const [, goalId, stepId] = task.id.split(':');
                const goal = goals.find(g => g.id === goalId);
                if (goal && onUpdateGoal) {
                  const compDate = /^\d{4}-\d{2}-\d{2}$/.test(task.date) ? new Date(`${task.date}T12:00:00`) : now;
                  onUpdateGoal({
                    ...goal,
                    steps: goalSteps(goal).map(s =>
                      s.id === stepId ? {...s, done: {...s.done, [goalStepCompletionKey(s, compDate)]: true}} : s,
                    ),
                  });
                  notify?.(isEn ? `Completed "${task.title}"` : `تم إنجاز «${task.title}»`);
                }
              } else if (isWirdStep) {
                const wirdId = task.id.slice('wird:'.length);
                onCompleteWird?.(wirdId);
                notify?.(isEn ? `Completed "${task.title}"` : `تم إتمام «${task.title}»`);
              } else {
                onTasks?.(tasks.map(item => (item.id === task.id ? markTaskDone(item, true) : item)));
              }
            };

            const timeHint = task.live
              ? task.live
              : task.time
                ? agendaTimeFmt.format(new Date(`${task.date}T${task.time}:00`))
                : task.date !== todayKey
                  ? homeTaskWhen(task.date, false, todayKey, tomorrowKey, locale)
                  : '';

            return (
              <li
                key={task.id}
                data-source-kind={sourceKind}
                className={`home-tasks-row hua-pill${late ? ' home-tasks-row-overdue' : missed ? ' home-tasks-row-missed' : ''}`}
              >
                {canComplete ? (
                  <button
                    type="button"
                    className="home-task-check hua-pill-check"
                    aria-label={isEn ? `Complete ${task.title}` : `إتمام ${task.title}`}
                    onClick={e => {
                      e.stopPropagation();
                      handleComplete();
                    }}
                  >
                    <Check size={13} aria-hidden="true"/>
                  </button>
                ) : (
                  <span className="hua-pill-check-static" aria-hidden="true">
                    <Check size={13}/>
                  </span>
                )}
                <span className="home-task-name hua-pill-title" data-no-translate="true">
                  {builtinTitle(isWirdStep ? task.id.slice('wird:'.length) : task.id, task.title, isEn)}
                </span>
                {timeHint && (
                  <span className={`home-task-meta hua-pill-meta${late ? ' home-task-overdue' : ''}`}>
                    {timeHint}
                  </span>
                )}
              </li>
            );
          })}
          {remainingAgendaCount > 0 && (
            <li className="hua-pill-more-wrap">
              <button
                type="button"
                className="home-tasks-all hua-more-pill"
                onClick={e => {
                  e.stopPropagation();
                  navigate('tasks');
                }}
              >
                <span>{isEn ? `+${remainingAgendaCount} more` : `+${remainingAgendaCount} أخرى`}</span>
                <DirChevron size={13} aria-hidden="true"/>
              </button>
            </li>
          )}
        </ul>
      )}

      {/* Subtle embedded Smart Coach / Overdue Task strip inside Section 3 (hidden when already showing the clean empty-day CTA) */}
      {(upcomingTasks.length > 0 || hasTodayItems) && (
        <Suspense fallback={null}>
          <SmartCoachCard
            mode="home"
            homeSlot="embedded"
            goals={goals}
            tasks={tasks}
            wirds={wirds}
            reflections={reflections}
            courseCoach={courseCoach}
            coachSettings={coachSettings}
            onCoachSettings={onCoachSettings}
            prayers={prayers}
            dayPlan={dayPlan}
            dayRecords={dayRecords}
            taskSchedules={taskSchedules}
            achievementLog={achievementLog}
            quranPassages={quranPassages}
            now={now}
            onOpenCoach={() => navigate('coach')}
            onOpenAgenda={() => navigate('tasks')}
            onOpenDayPlanner={() => navigate('day')}
            onOpenReflection={() => navigate('reflect')}
            onOpenGoals={() => navigate('goals')}
            onOpenWirds={() => navigate('wird')}
            onOpenQuran={onOpenQuran ?? (() => navigate('quran'))}
            onAddSeasonalTask={onTasks ? handleAddSeasonalTask : undefined}
            onScheduleOverdueToday={onTaskSchedules ? handleScheduleOverdueToday : undefined}
            onPullGoalStepToToday={onTasks ? handlePullGoalStepToToday : undefined}
            onCarryRemainingToTomorrow={onTasks ? handleCarryRemainingToTomorrow : undefined}
            onUpdateGoal={onUpdateGoal}
            onUpdateWird={onUpdateWird}
          />
        </Suspense>
      )}
    </section>

    {/* Conditional Muhasabah active tracks card (invisible when empty) */}
    <ActiveTracksBridgeCard
      todayKey={todayKey}
      variant="home"
      onOpenReflection={() => navigate('reflect')}
      notify={notify}
    />

    {admin && (
      <a className="home-admin-entry" href="/admin">
        <span className="home-admin-icon"><ShieldCheck size={20}/></span>
        <span><strong>{isEn ? 'Admin Panel' : 'لوحة الإدارة'}</strong></span>
        <DirChevron size={18}/>
      </a>
    )}

    {/* SECTION 4 — Quick Access Horizontal Cards (Daily Pathways) */}
    <div className="section-title home-section-compact">
      <h2>{isEn ? 'Daily Pathways' : 'مساراتك اليومية'}</h2>
    </div>
    <div className="feature-grid home-pathways-grid">
      {pathways.map(p => (
        <button
          key={p.id}
          type="button"
          data-section={p.section}
          data-view={p.id}
          data-pathway={p.tone}
          className="feature-card home-pathway-card"
          onClick={() => navigate(p.id)}
        >
          <span className="feature-icon home-pathway-icon" aria-hidden="true">
            {p.tone === 'day' && <Sun size={20}/>}
            {p.tone === 'week' && <CalendarDays size={20}/>}
            {p.tone === 'goals' && <Shield size={20}/>}
            {p.tone === 'coach' && <Sparkles size={20}/>}
          </span>
          <span className="feature-copy home-pathway-copy">
            <strong>{isEn ? p.titleEn : p.title}</strong>
          </span>
        </button>
      ))}
    </div>

    {/* Whisper-quiet secondary quick links (Monthly, Reflection, Quran & Sunnah, Haramain) */}
    <div className="home-more-strip" aria-label={isEn ? 'More sections' : 'أقسام إضافية'}>
      <button type="button" data-section="planning" data-view="month" className="feature-card home-more-chip" onClick={() => navigate('month')}>
        <CalendarRange size={14} aria-hidden="true"/>
        <span>{isEn ? 'Monthly' : 'شهري مع الله'}</span>
      </button>
      <button type="button" data-section="accountability" className="wide-card home-more-chip" onClick={() => navigate('reflect')}>
        <Heart size={14} aria-hidden="true"/>
        <span>{isEn ? 'Reflect' : 'حاسب نفسك'}</span>
      </button>
      <button type="button" data-section="quran" className="wide-card home-more-chip" onClick={() => navigate('quran')}>
        <BookMarked size={14} aria-hidden="true"/>
        <span>{isEn ? 'Quran & Sunnah' : 'القرآن والسنة'}</span>
      </button>
      <button type="button" data-section="haramain" className="wide-card home-more-chip" onClick={() => navigate('haramain')}>
        <MonitorPlay size={14} aria-hidden="true"/>
        <span>{isEn ? 'Haramain' : 'الحرمين'}</span>
      </button>
    </div>
  </>;
}
