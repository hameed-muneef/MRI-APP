import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CalendarClock,
  CalendarHeart,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  Heart,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import type {AchievementEntry} from '../achievement/log';
import type {Task, TaskSchedule, Wird} from '../app-state';
import type {DayPlan} from '../DayPlanner';
import type {DayRecords} from '../day-tracking';
import type {Goal} from '../goal-plan';
import {useLocale} from '../i18n/locale';
import {translateUiPhrase} from '../i18n/phrase-map';
import type {MemorizationPassage} from '../quran/types';
import type {CourseCoach} from './course';
import {applyStepPeriod, dismissSuggestion} from './engine';
import {applyHabitTarget, dismissHabit, type WirdWithCoach} from './habit';
import {
  buildSmartMotivation,
  type LevelUpOffer,
  type NeglectedGoalAlert,
  type OverdueTaskAlert,
  type ReflectionNote,
  type SeasonalPrompt,
  type TopFocusAction,
} from './motivator';
import {
  deferCoachSuggestion,
  dismissCoachSuggestion,
  recordWisdomHistory,
  setSeasonalResponse,
  toggleFavoriteWisdom,
  type CoachSettings,
  type SeasonalResponseStatus,
} from './types';
import {getAppLaunchSeed, getWisdomById, type WisdomEntry} from './wisdom';
import './coach-hub.css';

type HubTab = 'today' | 'weekly' | 'seasons';

export interface SmartCoachCardProps {
  mode: 'home' | 'agenda';
  /** In home mode, 'urgent' renders only on urgent life signals (unplanned day, overdue, midday zero progress, slacking, evening streak); 'calm' renders otherwise. */
  homeSlot?: 'urgent' | 'calm';
  goals: Goal[];
  tasks: Task[];
  wirds?: Wird[];
  reflections?: ReflectionNote[];
  courseCoach?: CourseCoach;
  coachSettings?: CoachSettings;
  onCoachSettings?: (settings: CoachSettings) => void;
  prayers?: Record<string, string>;
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  taskSchedules?: Record<string, TaskSchedule>;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  now?: Date;
  /** Show all coach insights expanded by default (used on the dedicated Smart Coach page). */
  expandedByDefault?: boolean;
  /** Hide the inner Smart Coach title bar when rendered inside the dedicated Smart Coach page. */
  hideHeader?: boolean;
  onStartFocus?: (focus: TopFocusAction) => void;
  onOpenCoach?: () => void;
  onOpenAgenda?: () => void;
  onOpenDayPlanner?: () => void;
  onOpenReflection?: () => void;
  onOpenGoals?: () => void;
  onOpenWirds?: () => void;
  onOpenQuran?: (surah?: number) => void;
  onAddSeasonalTask?: (prompt: SeasonalPrompt) => void;
  onScheduleOverdueToday?: (alert: OverdueTaskAlert) => void;
  onPullGoalStepToToday?: (alert: NeglectedGoalAlert) => void;
  onCarryRemainingToTomorrow?: (taskIds: string[], tomorrowDateKey: string) => void;
  onUpdateGoal?: (goal: Goal) => void;
  onUpdateWird?: (wird: WirdWithCoach) => void;
}

function WisdomBlock({
  wisdom,
  isEn,
  visible = true,
  saved = false,
  onToggleSave,
  onNextWisdom,
}: {
  wisdom: WisdomEntry;
  isEn: boolean;
  visible?: boolean;
  saved?: boolean;
  onToggleSave?: (id: string) => void;
  onNextWisdom?: (currentId: string) => void;
}) {
  if (!visible) return null;
  return (
    <figure className="sc-wisdom">
      <blockquote className="sc-wisdom-text" lang={isEn ? 'en' : 'ar'}>
        {isEn ? `“${wisdom.textEn}”` : `«${wisdom.textAr}»`}
      </blockquote>
      <figcaption className="sc-wisdom-foot">
        <span className="sc-wisdom-cite">
          — {isEn ? `${wisdom.authorEn} · ${wisdom.bookEn}` : `${wisdom.authorAr} · ${wisdom.bookAr}`}
        </span>
        {(onNextWisdom || onToggleSave) && (
          <div className="sc-wisdom-actions">
            {onNextWisdom && (
              <button
                type="button"
                className="sc-wisdom-save"
                onClick={() => onNextWisdom(wisdom.id)}
                aria-label={isEn ? 'Show another fitting wisdom' : 'عرض حكمة مناسبة أخرى'}
                title={isEn ? 'Another fitting wisdom' : 'حكمة مناسبة أخرى'}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>{isEn ? 'Another' : 'أخرى'}</span>
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                className={`sc-wisdom-save${saved ? ' is-saved' : ''}`}
                onClick={() => onToggleSave(wisdom.id)}
                aria-pressed={saved}
                aria-label={saved ? (isEn ? 'Remove saved wisdom' : 'إزالة الحكمة من المحفوظات') : (isEn ? 'Save wisdom' : 'حفظ الحكمة')}
              >
                {saved ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                <span>{saved ? (isEn ? 'Saved' : 'محفوظة') : (isEn ? 'Save' : 'حفظ')}</span>
              </button>
            )}
          </div>
        )}
      </figcaption>
    </figure>
  );
}

export default function SmartCoachCard({
  mode,
  homeSlot,
  goals,
  tasks,
  wirds,
  reflections,
  courseCoach,
  coachSettings,
  onCoachSettings,
  prayers,
  dayPlan,
  dayRecords,
  taskSchedules,
  achievementLog,
  quranPassages,
  now,
  expandedByDefault = false,
  hideHeader = false,
  onStartFocus,
  onOpenCoach,
  onOpenAgenda,
  onOpenDayPlanner,
  onOpenReflection,
  onOpenGoals,
  onOpenWirds,
  onOpenQuran,
  onAddSeasonalTask,
  onScheduleOverdueToday,
  onPullGoalStepToToday,
  onCarryRemainingToTomorrow,
  onUpdateGoal,
  onUpdateWird,
}: SmartCoachCardProps) {
  const isEn = useLocale() === 'en';
  const numLoc = isEn ? 'en-US' : 'ar-EG-u-nu-latn';
  const fmt = (value: number) => value.toLocaleString(numLoc);

  const [launchSeed] = useState(() => getAppLaunchSeed());
  const [wisdomCycle, setWisdomCycle] = useState(0);
  // Freeze the exclude list per app launch (and append only when the user explicitly cycles),
  // so recording the shown wisdom into persisted history never flickers or loops mid-session.
  const [sessionExcludeIds, setSessionExcludeIds] = useState<readonly string[]>(
    () => coachSettings?.wisdomHistory ?? [],
  );
  const activeSessionSeed = wisdomCycle > 0 ? `${launchSeed}:c${wisdomCycle}` : launchSeed;

  const snapshot = useMemo(
    () =>
      buildSmartMotivation({
        goals,
        tasks,
        wirds: wirds as WirdWithCoach[] | undefined,
        reflections,
        courseCoach,
        coachSettings,
        prayers,
        dayPlan,
        dayRecords,
        taskSchedules,
        achievementLog,
        quranPassages,
        now,
        sessionSeed: activeSessionSeed,
        wisdomExcludeIds: sessionExcludeIds,
      }),
    [
      goals,
      tasks,
      wirds,
      reflections,
      courseCoach,
      coachSettings,
      prayers,
      dayPlan,
      dayRecords,
      taskSchedules,
      achievementLog,
      quranPassages,
      now,
      activeSessionSeed,
      sessionExcludeIds,
    ],
  );

  const [tab, setTab] = useState<HubTab>('today');
  const [dismissedOffers, setDismissedOffers] = useState<Record<string, boolean>>({});
  const [carriedToday, setCarriedToday] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showMoreInsights, setShowMoreInsights] = useState(expandedByDefault);

  const topOverdue = snapshot.overdueTasks[0];
  const topNeglectedGoal = snapshot.neglectedGoals[0];
  const hasMultiDayGap = snapshot.slacking.active && snapshot.slacking.gapDays >= 2;
  const isHomeUrgent =
    snapshot.planningGuard.unplannedToday ||
    Boolean(topOverdue && topOverdue.daysOverdue >= 2) ||
    hasMultiDayGap ||
    snapshot.dayPhase.middayZeroProgress ||
    snapshot.streak.eveningUrgent;

  const hiddenBySlot =
    !snapshot.enabled ||
    (mode === 'home' && homeSlot === 'urgent' && !isHomeUrgent) ||
    (mode === 'home' && homeSlot === 'calm' && isHomeUrgent);

  const primarySeasonForHistory = snapshot.seasons[0];
  const displayedWisdomId =
    mode === 'home'
      ? (snapshot.planningGuard.unplannedToday
          ? snapshot.planningGuard.wisdom.id
          : topOverdue && topOverdue.daysOverdue >= 2
            ? topOverdue.wisdom.id
            : hasMultiDayGap || snapshot.dayPhase.middayZeroProgress
              ? snapshot.slacking.wisdom.id
              : snapshot.streak.eveningUrgent
                ? snapshot.streak.wisdom.id
                : snapshot.planningGuard.eveningTomorrowPrep
                  ? snapshot.planningGuard.wisdom.id
                  : snapshot.reflectionGuard.active
                    ? snapshot.reflectionGuard.wisdom.id
                    : topNeglectedGoal
                      ? topNeglectedGoal.wisdom.id
                      : primarySeasonForHistory
                        ? primarySeasonForHistory.wisdom.id
                        : snapshot.slacking.active
                          ? snapshot.slacking.wisdom.id
                          : snapshot.dailyWisdom.id)
      : snapshot.dailyWisdom.id;

  const coachSettingsRef = useRef(coachSettings);
  coachSettingsRef.current = coachSettings;
  const recordedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (hiddenBySlot || !snapshot.showDailyWisdom || !onCoachSettings || !displayedWisdomId) return;
    if (recordedIdsRef.current.has(displayedWisdomId)) return;
    recordedIdsRef.current.add(displayedWisdomId);
    const existing = coachSettingsRef.current?.wisdomHistory ?? [];
    if (existing[existing.length - 1] === displayedWisdomId) return;
    onCoachSettings(recordWisdomHistory(coachSettingsRef.current, displayedWisdomId, 250));
  }, [hiddenBySlot, snapshot.showDailyWisdom, displayedWisdomId, onCoachSettings]);

  const handleNextWisdom = (currentId: string) => {
    setSessionExcludeIds((prev) =>
      prev.includes(currentId) ? prev : [...prev.slice(-249), currentId],
    );
    setWisdomCycle((c) => c + 1);
  };

  if (hiddenBySlot) return null;

  const favoriteIds = new Set(coachSettings?.favoriteWisdomIds ?? []);
  const savedWisdomList = (coachSettings?.favoriteWisdomIds ?? [])
    .map((id) => getWisdomById(id))
    .filter((entry): entry is WisdomEntry => Boolean(entry));

  const handleToggleWisdomSave = onCoachSettings
    ? (wisdomId: string) => onCoachSettings(toggleFavoriteWisdom(coachSettings, wisdomId))
    : undefined;

  const handleDismissCue = (suggestionId: string) => {
    if (!onCoachSettings) return;
    onCoachSettings(dismissCoachSuggestion(coachSettings, suggestionId, snapshot.dateKey));
  };

  const handleDeferCue = (suggestionId: string, hours = 3) => {
    if (!onCoachSettings) return;
    const baseTime = (now ?? new Date()).getTime();
    const untilIso = new Date(baseTime + hours * 60 * 60 * 1000).toISOString();
    onCoachSettings(deferCoachSuggestion(coachSettings, suggestionId, untilIso));
  };

  const handleSeasonalStatus = (prompt: SeasonalPrompt, status: SeasonalResponseStatus) => {
    if (!onCoachSettings) return;
    onCoachSettings(setSeasonalResponse(coachSettings, prompt.responseKey, status));
  };

  const visibleLevelUps = snapshot.levelUps.filter((offer) => !dismissedOffers[offer.id]);
  const existingTaskTitles = new Set(tasks.map((t) => t.title.trim()));

  const handleAcceptLevelUp = (offer: LevelUpOffer) => {
    if (offer.kind === 'goal-upgrade' && offer.goal && offer.stepId && offer.nextPeriod && onUpdateGoal) {
      const upgraded = applyStepPeriod(offer.goal, offer.stepId, offer.nextPeriod);
      onUpdateGoal(dismissSuggestion(upgraded, offer.suggestionId));
      setDismissedOffers((prev) => ({...prev, [offer.id]: true}));
    } else if (offer.kind === 'wird-upgrade' && offer.wird && offer.nextTarget !== undefined && onUpdateWird) {
      const upgraded = applyHabitTarget(offer.wird, offer.nextTarget);
      onUpdateWird(dismissHabit(upgraded, offer.suggestionId));
      setDismissedOffers((prev) => ({...prev, [offer.id]: true}));
    }
  };

  const handleDismissLevelUp = (offer: LevelUpOffer) => {
    if (offer.kind === 'goal-upgrade' && offer.goal && onUpdateGoal) {
      onUpdateGoal(dismissSuggestion(offer.goal, offer.suggestionId));
    } else if (offer.kind === 'wird-upgrade' && offer.wird && onUpdateWird) {
      onUpdateWird(dismissHabit(offer.wird, offer.suggestionId));
    }
    setDismissedOffers((prev) => ({...prev, [offer.id]: true}));
  };

  const handlePrimaryAction = (focus: TopFocusAction | null) => {
    if (focus && onStartFocus) {
      onStartFocus(focus);
      return;
    }
    if (focus?.kind === 'quran' && onOpenQuran) {
      onOpenQuran();
      return;
    }
    if (focus?.kind === 'wird' && onOpenWirds) {
      onOpenWirds();
      return;
    }
    if (focus?.kind === 'goal' && onOpenGoals) {
      onOpenGoals();
      return;
    }
    onOpenAgenda?.();
  };

  const metaParts: string[] = [isEn ? snapshot.dayPhase.labelEn : snapshot.dayPhase.labelAr];
  if (snapshot.streak.currentStreak > 0) {
    metaParts.push(
      isEn
        ? `${fmt(snapshot.streak.currentStreak)}-day streak`
        : `سلسلة ${fmt(snapshot.streak.currentStreak)} ${snapshot.streak.currentStreak === 1 ? 'يوم' : 'أيام'}`,
    );
  }
  if (snapshot.peak.bestFreeSlotLabelAr) {
    metaParts.push(
      isEn
        ? `Next free slot: ${snapshot.peak.bestFreeSlotStart ?? ''}`
        : `أقرب فراغ: ${snapshot.peak.bestFreeSlotLabelAr}`,
    );
  } else if (snapshot.peak.peakWindowLabelAr) {
    metaParts.push(
      isEn
        ? `Peak: ${snapshot.peak.peakWindowLabelEn}`
        : `ذروتك: ${snapshot.peak.peakWindowLabelAr}`,
    );
  }

  /* ========================================================================
     Home Mode: Focused, calm, single-cue real-life strip (no tabs)
     ======================================================================== */
  if (mode === 'home') {
    const primarySeason = snapshot.seasons[0];
    const seasonAdded = primarySeason
      ? existingTaskTitles.has(primarySeason.actionTaskTitleAr) ||
        existingTaskTitles.has(primarySeason.actionTaskTitleEn)
      : false;

    type HomeCueKind =
      | 'unplanned'
      | 'overdue'
      | 'midday-zero'
      | 'slacking'
      | 'streak'
      | 'tomorrow-prep'
      | 'reflection'
      | 'neglected-goal'
      | 'season'
      | 'focus'
      | 'wisdom';

    const cueKind: HomeCueKind = snapshot.planningGuard.unplannedToday
      ? 'unplanned'
      : topOverdue && topOverdue.daysOverdue >= 2
        ? 'overdue'
        : hasMultiDayGap
          ? 'slacking'
          : snapshot.dayPhase.middayZeroProgress
            ? 'midday-zero'
            : snapshot.streak.eveningUrgent
              ? 'streak'
              : snapshot.planningGuard.eveningTomorrowPrep
                ? 'tomorrow-prep'
                : snapshot.reflectionGuard.active
                  ? 'reflection'
                  : topNeglectedGoal
                    ? 'neglected-goal'
                    : primarySeason
                      ? 'season'
                      : snapshot.slacking.active
                        ? 'slacking'
                        : snapshot.topFocus
                          ? 'focus'
                          : 'wisdom';

    const cueEyebrow =
      cueKind === 'unplanned'
        ? (isEn ? 'Plan Today First' : 'لم تسجّل مهام اليوم بعد')
        : cueKind === 'overdue'
          ? (isEn ? 'Overdue Task Waiting' : 'مهمة مؤجّلة تنتظر الحسم')
          : cueKind === 'midday-zero'
            ? (isEn ? 'Midday Check-in' : 'فحص منتصف اليوم')
            : cueKind === 'slacking'
              ? (isEn ? 'Renew Your Resolve' : 'استنهاض الهمّة')
              : cueKind === 'streak'
                ? (isEn ? 'Protect Your Streak Tonight' : 'حافظ على سلسلتك اليوم')
                : cueKind === 'tomorrow-prep'
                  ? (isEn ? 'Prepare Tomorrow in 1 Minute' : 'جهّز خطة الغد في دقيقة')
                  : cueKind === 'reflection'
                    ? (isEn ? 'Evening Self-Reflection' : 'وقفة محاسبة وإغلاق اليوم')
                    : cueKind === 'neglected-goal'
                      ? (isEn ? 'Neglected Goal' : 'هدفٌ لم يتحرّك منذ أيام')
                      : cueKind === 'season'
                        ? (isEn ? 'Blessed Season Today' : 'موسم طاعة اليوم')
                        : cueKind === 'focus'
                          ? (isEn ? 'Top Focus Right Now' : 'أهم خطوة الآن')
                          : (isEn ? 'Daily Wisdom' : 'وقفة تحفيزية');

    const cueHeadline =
      cueKind === 'unplanned'
        ? (isEn
            ? 'Your day has no logged tasks yet — take 2 minutes to lock in your top 3 priorities'
            : 'يومك بلا خطة مسجّلة بعد — خصّص دقيقتين لتسجيل أهم ٣ مهام قبل أن تأخذك المشاغل')
        : cueKind === 'overdue' && topOverdue
          ? (isEn
              ? `"${topOverdue.title}" is overdue by ${fmt(topOverdue.daysOverdue)} days — finish it or lock a slot today`
              : `مهمة «${topOverdue.title}» مؤجّلة منذ ${fmt(topOverdue.daysOverdue)} أيام — احسمها الآن أو ثبّت لها وقتًا اليوم`)
          : cueKind === 'midday-zero'
            ? (isEn ? snapshot.dayPhase.cueEn : snapshot.dayPhase.cueAr)
            : cueKind === 'slacking'
              ? (snapshot.slacking.gapDays >= 2
                  ? (isEn
                      ? `${fmt(snapshot.slacking.gapDays)} days without a logged step — rise back now`
                      : `مرّ ${fmt(snapshot.slacking.gapDays)} أيام بلا إنجاز — انهض الآن دون تراجع`)
                  : snapshot.slacking.targetTitle
                    ? (isEn ? `Resume "${snapshot.slacking.targetTitle}" today` : `استأنف «${snapshot.slacking.targetTitle}» اليوم`)
                    : (isEn ? 'Break the pause with one firm step now' : 'اكسر الفتور بخطوة صادقة الآن'))
              : cueKind === 'streak'
                ? (isEn
                    ? `Keep your ${fmt(snapshot.streak.currentStreak)}-day streak unbroken before nightfall`
                    : `أتمّ خطوة واحدة لتحفظ سلسلة ${fmt(snapshot.streak.currentStreak)} أيام متصلة`)
                : cueKind === 'tomorrow-prep'
                  ? (snapshot.planningGuard.tomorrowPlannedCount > 0
                      ? (isEn
                          ? `${fmt(snapshot.planningGuard.tomorrowPlannedCount)} tasks lined up for tomorrow — review or carry over remaining items`
                          : `لديك ${fmt(snapshot.planningGuard.tomorrowPlannedCount)} مهام جاهزة للغد — راجعها أو رحّل ما بقي من اليوم`)
                      : (isEn
                          ? 'Set your top 3 tasks for tomorrow tonight so you wake up with clarity'
                          : 'حدّد الآن أهم مهام الغد قبل النوم لتبدأ صباحك بوضوح وبركة'))
                  : cueKind === 'reflection'
                    ? (snapshot.reflectionGuard.daysSinceLast === null
                        ? (isEn
                            ? 'End today with a brief 30-second self-reflection in Muhasabah'
                            : 'اختم يومك بسطر محاسبة صادق في «حاسب نفسك» — ٣٠ ثانية تحيي القلب')
                        : (isEn
                            ? `${fmt(snapshot.reflectionGuard.daysSinceLast)} days since your last reflection — close today mindfully`
                            : `مرّ ${fmt(snapshot.reflectionGuard.daysSinceLast)} أيام منذ آخر وقفة محاسبة — اختم يومك بمراجعة هادئة`))
                    : cueKind === 'neglected-goal' && topNeglectedGoal
                      ? (isEn
                          ? `"${topNeglectedGoal.goalTitle}" has had no activity for ${fmt(topNeglectedGoal.daysIdle)} days`
                          : `هدف «${topNeglectedGoal.goalTitle}» لم يتحرّك منذ ${fmt(topNeglectedGoal.daysIdle)} أيام — أدرج خطوة منه لليوم`)
                      : cueKind === 'season' && primarySeason
                        ? (isEn ? primarySeason.titleEn : primarySeason.titleAr)
                        : cueKind === 'focus' && snapshot.topFocus
                          ? snapshot.topFocus.title
                          : (isEn ? 'Stay steadfast on your rhythm today' : 'اثبت على وردك وخطواتك اليوم');

    const cueWisdom =
      cueKind === 'unplanned' || cueKind === 'tomorrow-prep'
        ? snapshot.planningGuard.wisdom
        : cueKind === 'overdue' && topOverdue
          ? topOverdue.wisdom
          : cueKind === 'slacking' || cueKind === 'midday-zero'
            ? snapshot.slacking.wisdom
            : cueKind === 'streak'
              ? snapshot.streak.wisdom
              : cueKind === 'reflection'
                ? snapshot.reflectionGuard.wisdom
                : cueKind === 'neglected-goal' && topNeglectedGoal
                  ? topNeglectedGoal.wisdom
                  : cueKind === 'season' && primarySeason
                    ? primarySeason.wisdom
                    : snapshot.dailyWisdom;

    const HomeIcon =
      cueKind === 'unplanned'
        ? ClipboardList
        : cueKind === 'overdue'
          ? AlertCircle
          : cueKind === 'tomorrow-prep'
            ? Moon
            : cueKind === 'reflection'
              ? Heart
              : cueKind === 'season'
                ? CalendarHeart
                : isHomeUrgent
                  ? Flame
                  : Sparkles;

    const homeDismissId =
      cueKind === 'unplanned'
        ? 'planning:today'
        : cueKind === 'overdue' && topOverdue
          ? `overdue:${topOverdue.taskId}`
          : cueKind === 'midday-zero'
            ? 'midday:zero'
            : cueKind === 'slacking'
              ? 'slacking:today'
              : cueKind === 'streak'
                ? 'streak:evening'
                : cueKind === 'tomorrow-prep'
                  ? 'planning:tomorrow'
                  : cueKind === 'reflection'
                    ? 'reflection:evening'
                    : cueKind === 'neglected-goal' && topNeglectedGoal
                      ? `neglected:${topNeglectedGoal.goalId}`
                      : null;

    return (
      <section
        className={`sc-hub is-home-compact${isHomeUrgent ? ' is-home-urgent' : ''}`}
        aria-label={isEn ? 'Smart Motivational Coach' : 'المدرّب الذكي'}
      >
        <header className="sc-head">
          <div className="sc-brand">
            <span className="sc-icon-tile" aria-hidden="true">
              <HomeIcon size={19} />
            </span>
            <div className="sc-title-wrap">
              <div className="sc-title-row">
                <h2 className="sc-title">{isEn ? 'Smart Coach' : 'المدرّب الذكي'}</h2>
                <span className="sc-home-cue-tag">· {cueEyebrow}</span>
              </div>
              <p className="sc-meta-line">{metaParts.join(' · ')}</p>
            </div>
          </div>
          {onCoachSettings && homeDismissId && (
            <button
              type="button"
              className="sc-dismiss-icon"
              onClick={() => handleDismissCue(homeDismissId)}
              aria-label={isEn ? 'Dismiss for today' : 'إخفاء هذا التنبيه اليوم'}
              title={isEn ? 'Dismiss for today' : 'إخفاء اليوم'}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </header>

        <p className="sc-home-headline">{cueHeadline}</p>
        <WisdomBlock
          wisdom={cueWisdom}
          isEn={isEn}
          visible={snapshot.showDailyWisdom}
          saved={favoriteIds.has(cueWisdom.id)}
          onToggleSave={handleToggleWisdomSave}
          onNextWisdom={handleNextWisdom}
        />

        <div className="sc-actions">
          {cueKind === 'unplanned' && (
            <>
              {onOpenDayPlanner && (
                <button type="button" className="primary sc-btn-primary" onClick={onOpenDayPlanner}>
                  <ClipboardList size={15} aria-hidden="true" />
                  <span>{isEn ? 'Plan My Day Now' : 'سجّل مهام يومك الآن'}</span>
                </button>
              )}
              {topNeglectedGoal && onPullGoalStepToToday && !topNeglectedGoal.alreadyInTodayTasks && (
                <button
                  type="button"
                  className="sc-btn-secondary"
                  onClick={() => onPullGoalStepToToday(topNeglectedGoal)}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{isEn ? `Add step from "${topNeglectedGoal.goalTitle}"` : `أدرج خطوة من «${topNeglectedGoal.goalTitle}»`}</span>
                </button>
              )}
            </>
          )}

          {cueKind === 'overdue' && topOverdue && (
            <>
              {onScheduleOverdueToday && (
                <button
                  type="button"
                  className="primary sc-btn-primary"
                  onClick={() => onScheduleOverdueToday(topOverdue)}
                >
                  <CalendarClock size={15} aria-hidden="true" />
                  <span>
                    {topOverdue.suggestedSlotLabelAr
                      ? (isEn
                          ? `Schedule Today (${topOverdue.suggestedSlotLabelEn})`
                          : `ثبّتها اليوم (${topOverdue.suggestedSlotLabelAr})`)
                      : (isEn ? `Schedule Today (${topOverdue.suggestedTime})` : `ثبّتها اليوم (${topOverdue.suggestedTime})`)}
                  </span>
                </button>
              )}
              {onOpenAgenda && (
                <button type="button" className="sc-btn-secondary" onClick={onOpenAgenda}>
                  <span>{isEn ? 'Open in Agenda' : 'ابدأ بها في الأجندة'}</span>
                </button>
              )}
            </>
          )}

          {cueKind === 'tomorrow-prep' && (
            <>
              {snapshot.planningGuard.remainingTodayTaskIds.length > 0 && onCarryRemainingToTomorrow && !carriedToday && (
                <button
                  type="button"
                  className="primary sc-btn-primary"
                  onClick={() => {
                    onCarryRemainingToTomorrow(
                      snapshot.planningGuard.remainingTodayTaskIds,
                      snapshot.planningGuard.tomorrowDateKey,
                    );
                    setCarriedToday(true);
                  }}
                >
                  <Moon size={15} aria-hidden="true" />
                  <span>
                    {isEn
                      ? `Carry ${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)} remaining to tomorrow`
                      : `رحّل المتبقي للغد (${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)})`}
                  </span>
                </button>
              )}
              {onOpenDayPlanner && (
                <button
                  type="button"
                  className={snapshot.planningGuard.remainingTodayTaskIds.length > 0 && !carriedToday ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
                  onClick={onOpenDayPlanner}
                >
                  <ClipboardList size={15} aria-hidden="true" />
                  <span>{isEn ? 'Plan Tomorrow' : 'رتّب خطة الغد'}</span>
                </button>
              )}
            </>
          )}

          {cueKind === 'reflection' && onOpenReflection && (
            <button type="button" className="primary sc-btn-primary" onClick={onOpenReflection}>
              <Heart size={15} aria-hidden="true" />
              <span>{isEn ? 'Write Today’s Reflection' : 'اكتب وقفة محاسبة الآن'}</span>
            </button>
          )}

          {cueKind === 'neglected-goal' && topNeglectedGoal && onPullGoalStepToToday && (
            <button
              type="button"
              className={topNeglectedGoal.alreadyInTodayTasks ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
              disabled={topNeglectedGoal.alreadyInTodayTasks}
              onClick={() => onPullGoalStepToToday(topNeglectedGoal)}
            >
              {topNeglectedGoal.alreadyInTodayTasks ? (
                <>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{isEn ? 'Step Added Today' : 'أُضيفت الخطوة لليوم'}</span>
                </>
              ) : (
                <>
                  <Plus size={15} aria-hidden="true" />
                  <span>{isEn ? 'Add Step to Today’s Tasks' : 'أضف خطوة منها لمهام اليوم'}</span>
                </>
              )}
            </button>
          )}

          {cueKind === 'season' && primarySeason && onAddSeasonalTask && (
            <>
              <button
                type="button"
                className={seasonAdded ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
                disabled={seasonAdded}
                onClick={() => onAddSeasonalTask(primarySeason)}
              >
                {seasonAdded ? (
                  <>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>{isEn ? 'Added to Today' : 'أُضيفت لليوم'}</span>
                  </>
                ) : (
                  <>
                    <Plus size={15} aria-hidden="true" />
                    <span>{isEn ? 'Add to Today’s Tasks' : 'أضفها لمهام اليوم'}</span>
                  </>
                )}
              </button>
              {primarySeason.openQuranSurah && onOpenQuran && (
                <button
                  type="button"
                  className="sc-btn-secondary"
                  onClick={() => onOpenQuran(primarySeason.openQuranSurah)}
                >
                  <BookOpen size={15} aria-hidden="true" />
                  <span>{isEn ? 'Surah Al-Kahf' : 'سورة الكهف'}</span>
                </button>
              )}
            </>
          )}

          {(cueKind === 'midday-zero' || cueKind === 'slacking' || cueKind === 'streak' || cueKind === 'focus') && (
            <button
              type="button"
              className="primary sc-btn-primary"
              onClick={() => handlePrimaryAction(snapshot.topFocus)}
            >
              <span>{isEn ? 'Start Now' : 'ابدأ الآن'}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          )}

          {(onOpenCoach || onOpenAgenda) && cueKind !== 'overdue' && (
            <button type="button" className="sc-btn-secondary" onClick={onOpenCoach ?? onOpenAgenda}>
              <span>
                {onOpenCoach
                  ? (isEn ? 'Smart Coach Page' : 'صفحة المدرّب الذكي')
                  : (isEn ? 'Full Coach in Agenda' : 'لوحة المدرّب في الأجندة')}
              </span>
            </button>
          )}
        </div>
      </section>
    );
  }

  /* ========================================================================
     Agenda Mode: Full 3-tab Smart Motivational Coach Hub
     Focused by default (1 primary cue + Top Focus) so Today's Tasks stay in reach.
     ======================================================================== */
  const PhaseIcon = snapshot.dayPhase.phase === 'night' || snapshot.dayPhase.phase === 'evening' ? Moon : Sun;

  type AgendaPrimaryKind =
    | 'unplanned'
    | 'overdue'
    | 'slacking'
    | 'streak'
    | 'reflection'
    | 'tomorrow'
    | 'neglected'
    | 'deadlines'
    | 'levelups'
    | 'none';

  const agendaPrimary: AgendaPrimaryKind = snapshot.planningGuard.unplannedToday
    ? 'unplanned'
    : snapshot.overdueTasks.length > 0
      ? 'overdue'
      : snapshot.slacking.active
        ? 'slacking'
        : snapshot.streak.eveningUrgent
          ? 'streak'
          : snapshot.reflectionGuard.active
            ? 'reflection'
            : snapshot.planningGuard.eveningTomorrowPrep
              ? 'tomorrow'
              : snapshot.neglectedGoals.length > 0
                ? 'neglected'
                : snapshot.deadlines.length > 0
                  ? 'deadlines'
                  : visibleLevelUps.length > 0
                    ? 'levelups'
                    : 'none';

  const extraInsightCount =
    1 + // Day phase + peak window summary
    (snapshot.overdueTasks.length > 0 && agendaPrimary !== 'overdue' ? 1 : 0) +
    (snapshot.slacking.active && agendaPrimary !== 'slacking' ? 1 : 0) +
    (snapshot.neglectedGoals.length > 0 && agendaPrimary !== 'neglected' ? 1 : 0) +
    (snapshot.streak.currentStreak >= 2 && agendaPrimary !== 'streak' ? 1 : 0) +
    (snapshot.deadlines.length > 0 && agendaPrimary !== 'deadlines' ? 1 : 0) +
    (snapshot.reflectionGuard.active && agendaPrimary !== 'reflection' ? 1 : 0) +
    (snapshot.planningGuard.eveningTomorrowPrep && agendaPrimary !== 'tomorrow' ? 1 : 0) +
    (visibleLevelUps.length > 0 && agendaPrimary !== 'levelups' ? 1 : 0);

  return (
    <section
      className={`sc-hub is-agenda${hideHeader ? ' is-embedded' : ''}`}
      aria-label={isEn ? 'Smart Motivational Coach' : 'المدرّب الذكي'}
    >
      {hideHeader ? (
        metaParts.length > 0 && <p className="sc-meta-line sc-meta-standalone">{metaParts.join(' · ')}</p>
      ) : (
        <header className="sc-head">
          <div className="sc-brand">
            <span className="sc-icon-tile" aria-hidden="true">
              <Sparkles size={20} />
            </span>
            <div className="sc-title-wrap">
              <div className="sc-title-row">
                <h2 className="sc-title">{isEn ? 'Smart Coach' : 'المدرّب الذكي'}</h2>
              </div>
              <p className="sc-meta-line">{metaParts.join(' · ')}</p>
            </div>
          </div>
        </header>
      )}

      <div className="sc-tabs" role="tablist" aria-label={isEn ? 'Smart Coach Sections' : 'أقسام المدرّب الذكي'}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'today'}
          className={`sc-tab${tab === 'today' ? ' is-active' : ''}`}
          onClick={() => setTab('today')}
        >
          <span>{isEn ? 'Today' : 'اليوم'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'weekly'}
          className={`sc-tab${tab === 'weekly' ? ' is-active' : ''}`}
          onClick={() => setTab('weekly')}
        >
          <span>{isEn ? 'Weekly' : 'الأسبوع'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'seasons'}
          className={`sc-tab${tab === 'seasons' ? ' is-active' : ''}`}
          onClick={() => setTab('seasons')}
        >
          <span>{isEn ? 'Seasons' : 'المواسم'}</span>
          {snapshot.seasons.length > 0 && (
            <span className="sc-tab-count">{fmt(snapshot.seasons.length)}</span>
          )}
        </button>
      </div>

      {tab === 'today' && (
        <div className="sc-body" role="tabpanel">
          {/* 0. Daily Planning Guard — reminds user when today has no logged tasks yet */}
          {snapshot.planningGuard.unplannedToday && (showMoreInsights || agendaPrimary === 'unplanned') && (
            <div className="sc-block sc-block-warm">
              <div className="sc-block-title-wrap">
                <ClipboardList size={18} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">
                    {isEn ? 'Daily Planning Guard' : 'حارس إعداد اليوم'}
                  </span>
                  <h3 className="sc-block-title">
                    {isEn
                      ? 'You have not logged your tasks for today yet'
                      : 'لم تسجّل مهامك أو خطة يومك بعد'}
                  </h3>
                </div>
              </div>
              <p className="sc-block-desc">
                {isEn
                  ? 'Days without a written plan slip away quickly. Spend two minutes setting your top 3 tasks or pulling a step from your goals.'
                  : 'اليوم الذي يبدأ بلا خطة واضحة تأكله المشاغل؛ خصّص دقيقتين لكتابة أهم ٣ مهام اليوم أو أدرج خطوة من أهدافك.'}
              </p>
              <WisdomBlock
                wisdom={snapshot.planningGuard.wisdom}
                isEn={isEn}
                visible={snapshot.showDailyWisdom}
                saved={favoriteIds.has(snapshot.planningGuard.wisdom.id)}
                onToggleSave={handleToggleWisdomSave}
              />
              <div className="sc-actions">
                {onOpenDayPlanner && (
                  <button type="button" className="primary sc-btn-primary" onClick={onOpenDayPlanner}>
                    <ClipboardList size={15} aria-hidden="true" />
                    <span>{isEn ? 'Open Daily Planner' : 'خطّط يومي مع الله الآن'}</span>
                  </button>
                )}
                {topNeglectedGoal && onPullGoalStepToToday && !topNeglectedGoal.alreadyInTodayTasks && (
                  <button
                    type="button"
                    className="sc-btn-secondary"
                    onClick={() => onPullGoalStepToToday(topNeglectedGoal)}
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>{isEn ? `Pull step: ${topNeglectedGoal.nextStepTitle}` : `أدرج: ${topNeglectedGoal.nextStepTitle}`}</span>
                  </button>
                )}
                {onCoachSettings && (
                  <button
                    type="button"
                    className="sc-btn-ghost"
                    onClick={() => handleDeferCue('planning:today', 3)}
                  >
                    <span>{isEn ? 'Later' : 'تأجيل'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 0b. Chronic Procrastination / Overdue Tasks Detector */}
          {snapshot.overdueTasks.length > 0 && (showMoreInsights || agendaPrimary === 'overdue') && (
            <div className="sc-block sc-block-urgent">
              <div className="sc-block-title-wrap">
                <AlertCircle size={18} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">
                    {isEn ? 'Overdue & Postponed Tasks' : 'كاشف المهام المؤجّلة'}
                  </span>
                  <h3 className="sc-block-title">
                    {isEn
                      ? `${fmt(snapshot.overdueTasks.length)} postponed ${snapshot.overdueTasks.length === 1 ? 'task needs' : 'tasks need'} resolution today`
                      : `${fmt(snapshot.overdueTasks.length)} ${snapshot.overdueTasks.length === 1 ? 'مهمة مؤجّلة تحتاج' : 'مهام مؤجّلة تحتاج'} الحسم اليوم`}
                  </h3>
                </div>
              </div>
              <div className="sc-list">
                {snapshot.overdueTasks.map((alert) => (
                  <div className="sc-row-item" key={alert.taskId}>
                    <div className="sc-row-copy">
                      <span className="sc-row-title">{alert.title}</span>
                      <span className="sc-row-sub">
                        {alert.daysOverdue === 1
                          ? (isEn ? 'Overdue since yesterday' : 'مؤجّلة منذ الأمس')
                          : (isEn ? `Overdue by ${fmt(alert.daysOverdue)} days` : `مؤجّلة منذ ${fmt(alert.daysOverdue)} أيام`)}
                        {alert.sourceLabel ? ` · ${alert.sourceLabel}` : ''}
                      </span>
                    </div>
                    <div className="sc-actions">
                      {onScheduleOverdueToday && (
                        <button
                          type="button"
                          className="primary sc-btn-primary"
                          onClick={() => onScheduleOverdueToday(alert)}
                        >
                          <CalendarClock size={14} aria-hidden="true" />
                          <span>
                            {alert.suggestedSlotLabelAr
                              ? (isEn ? `Schedule (${alert.suggestedSlotLabelEn})` : `جدوِلها (${alert.suggestedSlotLabelAr})`)
                              : (isEn ? `Today ${alert.suggestedTime}` : `اليوم ${alert.suggestedTime}`)}
                          </span>
                        </button>
                      )}
                      {onStartFocus && (
                        <button
                          type="button"
                          className="sc-btn-secondary"
                          onClick={() =>
                            onStartFocus({
                              title: alert.title,
                              sourceLabelAr: alert.sourceLabel ?? 'مهمة متأخرة',
                              sourceLabelEn: alert.sourceLabel ?? 'Overdue Task',
                              reasonAr: 'حسم مهمة مؤجّلة',
                              reasonEn: 'Resolve overdue task',
                              kind: 'course',
                              taskId: alert.taskId,
                            })
                          }
                        >
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>{isEn ? 'Finish Now' : 'أتمّها الآن'}</span>
                        </button>
                      )}
                      {onCoachSettings && (
                        <button
                          type="button"
                          className="sc-btn-ghost"
                          onClick={() => handleDismissCue(`overdue:${alert.taskId}`)}
                        >
                          <span>{isEn ? 'Hide Today' : 'تأجيل الاقتراح'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 0c. Prayer-Anchored Daily Rhythm Checkpoint (shown inside More Insights to keep Agenda compact) */}
          {showMoreInsights && (
          <div className={`sc-block${snapshot.dayPhase.middayZeroProgress ? ' sc-block-warm' : ''}`}>
            <div className="sc-block-title-wrap">
              <PhaseIcon size={17} className="sc-block-icon" aria-hidden="true" />
              <div>
                <span className="sc-block-eyebrow">
                  {isEn ? 'Prayer-Anchored Rhythm' : 'نبض المحطة الحالية'}
                </span>
                <h3 className="sc-block-title">
                  {isEn ? snapshot.dayPhase.labelEn : snapshot.dayPhase.labelAr}
                </h3>
              </div>
            </div>
            <p className="sc-block-desc">
              {isEn ? snapshot.dayPhase.cueEn : snapshot.dayPhase.cueAr}
            </p>
          </div>
          )}

          {/* 1. Slacking Motivation (NEVER lowers pace — pure classical encouragement) */}
          {snapshot.slacking.active && (showMoreInsights || agendaPrimary === 'slacking') && (
            <div className="sc-block sc-block-warm">
              <div className="sc-block-title-wrap">
                <Flame size={18} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">
                    {isEn ? 'Renew Your Resolve' : 'استنهاض الهمّة عند الفتور'}
                  </span>
                  <h3 className="sc-block-title">
                    {snapshot.slacking.gapDays >= 2
                      ? (isEn
                          ? `${fmt(snapshot.slacking.gapDays)} days without a logged step — rise back now`
                          : `مرّ ${fmt(snapshot.slacking.gapDays)} أيام بلا إنجاز مسجّل — انهض الآن`)
                      : snapshot.slacking.targetTitle
                        ? (isEn
                            ? `"${snapshot.slacking.targetTitle}" needs your resolve today`
                            : `«${snapshot.slacking.targetTitle}» تنتظر عزيمتك اليوم`)
                        : (isEn
                            ? 'Break the pause with one firm step today'
                            : 'اكسر الفتور بخطوة حازمة اليوم دون تراجع عن هدفك')}
                  </h3>
                </div>
              </div>
              <p className="sc-block-desc">
                {isEn
                  ? 'Keep your target high and start immediately — consistency returns the moment you take the first step.'
                  : 'لا تتراجع عن هدفك ولا ترضَ بالدون؛ ابدأ الآن مباشرةً وستعود لك الحلاوة والنشاط من أول خطوة.'}
              </p>
              <WisdomBlock
                wisdom={snapshot.slacking.wisdom}
                isEn={isEn}
                visible={snapshot.showDailyWisdom}
                saved={favoriteIds.has(snapshot.slacking.wisdom.id)}
                onToggleSave={handleToggleWisdomSave}
              />
              <div className="sc-actions">
                <button
                  type="button"
                  className="primary sc-btn-primary"
                  onClick={() => handlePrimaryAction(snapshot.topFocus)}
                >
                  <span>{isEn ? 'Start Right Now' : 'ابدأ الآن'}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </button>
                {onCoachSettings && (
                  <button
                    type="button"
                    className="sc-btn-ghost"
                    onClick={() => handleDismissCue('slacking:today')}
                  >
                    <span>{isEn ? 'Dismiss Today' : 'إخفاء اليوم'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. Neglected Goals Detector (Bridge between Big Goals and Today) */}
          {snapshot.neglectedGoals.length > 0 && (showMoreInsights || agendaPrimary === 'neglected') && (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <Target size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">
                    {isEn ? 'Neglected Goals Bridge' : 'أهدافٌ لم تتحرّك منذ أيام'}
                  </span>
                  <h3 className="sc-block-title">
                    {isEn ? 'Bring your goals back into today’s action' : 'اربط أهدافك الكبيرة بيومك الفعلي الآن'}
                  </h3>
                </div>
              </div>
              <div className="sc-list">
                {snapshot.neglectedGoals.map((ng) => (
                  <div className="sc-row-item" key={ng.goalId}>
                    <div className="sc-row-copy">
                      <span className="sc-row-title">{ng.goalTitle}</span>
                      <span className="sc-row-sub">
                        {isEn
                          ? `Idle ${fmt(ng.daysIdle)} days · Next step: ${ng.nextStepTitle}`
                          : `متوقّف منذ ${fmt(ng.daysIdle)} أيام · الخطوة القادمة: ${ng.nextStepTitle}`}
                      </span>
                    </div>
                    {onPullGoalStepToToday && (
                      <button
                        type="button"
                        className={ng.alreadyInTodayTasks ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
                        disabled={ng.alreadyInTodayTasks}
                        onClick={() => onPullGoalStepToToday(ng)}
                      >
                        {ng.alreadyInTodayTasks ? (
                          <>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>{isEn ? 'In Today’s Tasks' : 'أُضيفت لليوم'}</span>
                          </>
                        ) : (
                          <>
                            <Plus size={14} aria-hidden="true" />
                            <span>{isEn ? 'Add to Today' : 'أضف لليوم'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Streak Protection */}
          {snapshot.streak.currentStreak >= 2 && (showMoreInsights || agendaPrimary === 'streak') && (
            <div className={`sc-block${snapshot.streak.eveningUrgent ? ' sc-block-urgent' : ''}`}>
              <div className="sc-block-title-wrap">
                <Flame size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">
                    {snapshot.streak.doneToday
                      ? (isEn ? 'Streak Secured Today' : 'سلسلة الالتزام محفوظة اليوم')
                      : snapshot.streak.eveningUrgent
                        ? (isEn ? 'Protect Your Streak Before Nightfall' : 'حافظ على سلسلتك قبل نهاية اليوم')
                        : (isEn ? 'Active Streak' : 'حماية سلسلة الالتزام')}
                  </span>
                  <h3 className="sc-block-title">
                    {isEn
                      ? `${fmt(snapshot.streak.currentStreak)} consecutive active days`
                      : `${fmt(snapshot.streak.currentStreak)} أيام متتالية من الثبات`}
                  </h3>
                </div>
              </div>
              <p className="sc-block-desc">
                {snapshot.streak.doneToday
                  ? (isEn
                      ? 'Today is recorded in your streak. Keep the momentum going for any remaining steps.'
                      : 'أنجزت اليوم وحفظت سلسلتك؛ أتمّ ما تبقّى بهمة عالية.')
                  : snapshot.streak.nextPendingTitle
                    ? (isEn
                        ? `Complete "${snapshot.streak.nextPendingTitle}" today to keep your ${fmt(snapshot.streak.currentStreak)}-day streak unbroken.`
                        : `أنجز «${snapshot.streak.nextPendingTitle}» اليوم لتحافظ على سلسلة ${fmt(snapshot.streak.currentStreak)} أيام متصلة.`)
                    : (isEn
                        ? 'Complete one step today to keep your streak unbroken.'
                        : 'خطوة واحدة اليوم تحفظ سلسلة ثباتك متصلة.')}
              </p>
              {snapshot.streak.eveningUrgent && <WisdomBlock wisdom={snapshot.streak.wisdom} isEn={isEn} />}
            </div>
          )}

          {/* 4. Single Top Focus Right Now */}
          {snapshot.topFocus && (
            <div className="sc-block">
              <div className="sc-block-head">
                <div className="sc-block-title-wrap">
                  <Target size={17} className="sc-block-icon" aria-hidden="true" />
                  <div>
                    <span className="sc-block-eyebrow">{isEn ? 'Top Focus Right Now' : 'أهم خطوة الآن'}</span>
                    <h3 className="sc-block-title">
                      {isEn ? (translateUiPhrase(snapshot.topFocus.title) ?? snapshot.topFocus.title) : snapshot.topFocus.title}
                    </h3>
                  </div>
                </div>
              </div>
              <p className="sc-block-desc">
                {isEn
                  ? `${translateUiPhrase(snapshot.topFocus.sourceLabelEn) ?? snapshot.topFocus.sourceLabelEn} · ${snapshot.topFocus.reasonEn}`
                  : `${snapshot.topFocus.sourceLabelAr} · ${snapshot.topFocus.reasonAr}`}
              </p>
              <div className="sc-actions">
                <button
                  type="button"
                  className="primary sc-btn-primary"
                  onClick={() => handlePrimaryAction(snapshot.topFocus)}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{isEn ? 'Open / Start Step' : 'تنفيذ هذه الخطوة'}</span>
                </button>
              </div>
            </div>
          )}

          {/* 5. Approaching Deadlines Momentum */}
          {snapshot.deadlines.length > 0 && (showMoreInsights || agendaPrimary === 'deadlines') && (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <Clock size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">{isEn ? 'Approaching Goal Deadlines' : 'مواعيد الأهداف القريبة'}</span>
                  <h3 className="sc-block-title">
                    {isEn ? 'Intensify your focus to finish strong' : 'شدّ الهمّة لبلوغ أهدافك في موعدها'}
                  </h3>
                </div>
              </div>
              <div className="sc-list">
                {snapshot.deadlines.slice(0, 3).map((d) => (
                  <div className="sc-row-item" key={d.goalId}>
                    <div className="sc-row-copy">
                      <span className="sc-row-title">{d.goalTitle}</span>
                      <span className="sc-row-sub">
                        {d.daysLeft === 0
                          ? (isEn ? 'Due today' : 'موعده اليوم')
                          : (isEn ? `${fmt(d.daysLeft)} days left` : `بقي ${fmt(d.daysLeft)} يوم`)}
                        {' · '}
                        {isEn ? `${fmt(d.completionPct)}% done this period` : `أُنجز ${fmt(d.completionPct)}٪ هذه الفترة`}
                      </span>
                    </div>
                    {onOpenGoals && (
                      <button type="button" className="sc-btn-secondary" onClick={onOpenGoals}>
                        <span>{isEn ? 'Open Goal' : 'افتح الهدف'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <WisdomBlock wisdom={snapshot.deadlines[0].wisdom} isEn={isEn} />
            </div>
          )}

          {/* 6. Evening Self-Reflection (Muhasabah) & After-Isha Tomorrow 1-Min Prep */}
          {snapshot.reflectionGuard.active && (showMoreInsights || agendaPrimary === 'reflection') && (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <Heart size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">{isEn ? 'Evening Muhasabah' : 'وقفة محاسبة وإغلاق اليوم'}</span>
                  <h3 className="sc-block-title">
                    {snapshot.reflectionGuard.daysSinceLast === null
                      ? (isEn ? 'Close your day with one honest reflection line' : 'اختم يومك بسطر محاسبة صادق في «حاسب نفسك»')
                      : (isEn
                          ? `${fmt(snapshot.reflectionGuard.daysSinceLast)} days since your last reflection`
                          : `مرّ ${fmt(snapshot.reflectionGuard.daysSinceLast)} أيام منذ آخر وقفة محاسبة`)}
                  </h3>
                </div>
              </div>
              <WisdomBlock
                wisdom={snapshot.reflectionGuard.wisdom}
                isEn={isEn}
                visible={snapshot.showDailyWisdom}
                saved={favoriteIds.has(snapshot.reflectionGuard.wisdom.id)}
                onToggleSave={handleToggleWisdomSave}
              />
              <div className="sc-actions">
                {onOpenReflection && (
                  <button type="button" className="primary sc-btn-primary" onClick={onOpenReflection}>
                    <Heart size={15} aria-hidden="true" />
                    <span>{isEn ? 'Open Self-Reflection' : 'افتح حاسب نفسك'}</span>
                  </button>
                )}
                {onCoachSettings && (
                  <button
                    type="button"
                    className="sc-btn-ghost"
                    onClick={() => handleDismissCue('reflection:evening')}
                  >
                    <span>{isEn ? 'Dismiss Today' : 'إخفاء اليوم'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {snapshot.planningGuard.eveningTomorrowPrep && (showMoreInsights || agendaPrimary === 'tomorrow') && (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <Moon size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">{isEn ? 'Tomorrow in 1 Minute' : 'تخطيط الغد في دقيقة'}</span>
                  <h3 className="sc-block-title">
                    {snapshot.planningGuard.tomorrowPlannedCount > 0
                      ? (isEn
                          ? `${fmt(snapshot.planningGuard.tomorrowPlannedCount)} tasks ready for tomorrow`
                          : `لديك ${fmt(snapshot.planningGuard.tomorrowPlannedCount)} مهام مجهزة للغد`)
                      : (isEn
                          ? 'Set tomorrow’s top 3 tasks before sleep'
                          : 'جهّز أهم ٣ مهام للغد قبل النوم')}
                  </h3>
                </div>
              </div>
              <p className="sc-block-desc">
                {snapshot.planningGuard.remainingTodayTaskIds.length > 0
                  ? (isEn
                      ? `You still have ${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)} unfinished tasks today — carry them cleanly to tomorrow or complete them now.`
                      : `بقي ${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)} مهام غير مكتملة اليوم — يمكنك ترحيلها للغد بضغطة واحدة لتبدأ صباحك مرتبًا.`)
                  : (isEn
                      ? 'Waking up to a clear list protects your morning barakah from distraction.'
                      : 'الاستيقاظ على خطة واضحة يحمي بركة الصباح من التشتّت.')}
              </p>
              <div className="sc-actions">
                {snapshot.planningGuard.remainingTodayTaskIds.length > 0 && onCarryRemainingToTomorrow && (
                  <button
                    type="button"
                    className={carriedToday ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
                    disabled={carriedToday}
                    onClick={() => {
                      onCarryRemainingToTomorrow(
                        snapshot.planningGuard.remainingTodayTaskIds,
                        snapshot.planningGuard.tomorrowDateKey,
                      );
                      setCarriedToday(true);
                    }}
                  >
                    {carriedToday ? (
                      <>
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>{isEn ? 'Carried to Tomorrow' : 'تم الترحيل للغد'}</span>
                      </>
                    ) : (
                      <>
                        <Moon size={15} aria-hidden="true" />
                        <span>
                          {isEn
                            ? `Carry ${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)} to Tomorrow`
                            : `رحّل المتبقي للغد (${fmt(snapshot.planningGuard.remainingTodayTaskIds.length)})`}
                        </span>
                      </>
                    )}
                  </button>
                )}
                {onOpenDayPlanner && (
                  <button type="button" className="sc-btn-secondary" onClick={onOpenDayPlanner}>
                    <ClipboardList size={15} aria-hidden="true" />
                    <span>{isEn ? 'Open Daily Planner' : 'رتّب يومي مع الله'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 7. Peak Productivity Window & Next Free Slot */}
          {showMoreInsights && (
          <div className="sc-block">
            <div className="sc-block-title-wrap">
              <Clock size={17} className="sc-block-icon" aria-hidden="true" />
              <div>
                <span className="sc-block-eyebrow">{isEn ? 'Peak Time & Free Window' : 'وقت ذروتك وأقرب فراغ'}</span>
                <h3 className="sc-block-title">
                  {snapshot.peak.hasEvidence
                    ? (isEn
                        ? `Your strongest window: ${snapshot.peak.peakWindowLabelEn}`
                        : `أكثر أوقاتك إنجازًا: ${snapshot.peak.peakWindowLabelAr}`)
                    : (isEn
                        ? 'Learning your peak hours from your completions'
                        : 'سيظهر وقت ذروتك المعتاد بعد تسجيل عدة إنجازات')}
                </h3>
              </div>
            </div>
            {snapshot.peak.bestFreeSlotLabelAr && (
              <p className="sc-block-desc">
                {isEn
                  ? `Nearest open slot between prayers: ${snapshot.peak.bestFreeSlotStart ?? ''} (${fmt(snapshot.peak.bestFreeSlotMinutes ?? 0)} min available).`
                  : `أقرب وقت فراغ متاح بين الصلوات: ${snapshot.peak.bestFreeSlotLabelAr} (${fmt(snapshot.peak.bestFreeSlotMinutes ?? 0)} دقيقة).`}
              </p>
            )}
          </div>
          )}

          {/* 8. Optional Level-Up Offers (ONLY upward upgrades — never lighten) */}
          {visibleLevelUps.length > 0 && (showMoreInsights || agendaPrimary === 'levelups') && (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <TrendingUp size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">{isEn ? 'Optional Level-Up' : 'ترقية اختيارية للهمّة'}</span>
                  <h3 className="sc-block-title">
                    {isEn ? 'Your consistency qualifies for a higher step' : 'ثباتك المميز يؤهّلك لخطوة أعلى'}
                  </h3>
                </div>
              </div>
              <div className="sc-list">
                {visibleLevelUps.slice(0, 2).map((offer) => (
                  <div className="sc-row-item" key={offer.id}>
                    <div className="sc-row-copy">
                      <span className="sc-row-title">{isEn ? offer.titleEn : offer.titleAr}</span>
                      <span className="sc-row-sub">{isEn ? offer.detailEn : offer.detailAr}</span>
                    </div>
                    <div className="sc-actions">
                      {((offer.kind === 'goal-upgrade' && onUpdateGoal) ||
                        (offer.kind === 'wird-upgrade' && onUpdateWird)) && (
                        <button
                          type="button"
                          className="primary sc-btn-primary"
                          onClick={() => handleAcceptLevelUp(offer)}
                        >
                          <span>{isEn ? 'Level Up' : 'رفع الهمّة'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="sc-btn-secondary"
                        onClick={() => handleDismissLevelUp(offer)}
                      >
                        <span>{isEn ? 'Keep as is' : 'أبقها كما هي'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <WisdomBlock
                wisdom={visibleLevelUps[0].wisdom}
                isEn={isEn}
                visible={snapshot.showDailyWisdom}
                saved={favoriteIds.has(visibleLevelUps[0].wisdom.id)}
                onToggleSave={handleToggleWisdomSave}
              />
            </div>
          )}

          {/* Daily anchor wisdom when no primary card is showing a wisdom quote */}
          {agendaPrimary === 'none' && (
            <WisdomBlock
              wisdom={snapshot.dailyWisdom}
              isEn={isEn}
              visible={snapshot.showDailyWisdom}
              saved={favoriteIds.has(snapshot.dailyWisdom.id)}
              onToggleSave={handleToggleWisdomSave}
              onNextWisdom={handleNextWisdom}
            />
          )}

          {/* Compact footer actions: More Insights toggle + Saved Wisdom drawer */}
          <div className="sc-actions">
            {extraInsightCount > 0 && (
              <button
                type="button"
                className="sc-btn-secondary"
                onClick={() => setShowMoreInsights((prev) => !prev)}
                aria-expanded={showMoreInsights}
              >
                <span>
                  {showMoreInsights
                    ? (isEn ? 'Show Less' : 'إخفاء التفاصيل الإضافية')
                    : (isEn
                        ? `More Coach Insights (${fmt(extraInsightCount)})`
                        : `تفاصيل إضافية من المدرّب (${fmt(extraInsightCount)})`)}
                </span>
              </button>
            )}
            {savedWisdomList.length > 0 && (
              <button
                type="button"
                className="sc-btn-secondary sc-favorites-toggle"
                onClick={() => setShowFavorites((prev) => !prev)}
                aria-expanded={showFavorites}
              >
                <BookmarkCheck size={15} aria-hidden="true" />
                <span>
                  {isEn
                    ? `Saved Wisdom (${fmt(savedWisdomList.length)})`
                    : `حِكَمي المحفوظة (${fmt(savedWisdomList.length)})`}
                </span>
              </button>
            )}
          </div>

          {savedWisdomList.length > 0 && showFavorites && (
            <div className="sc-favorites-wrap">
              <div className="sc-list">
                {savedWisdomList.map((entry) => (
                  <WisdomBlock
                    key={entry.id}
                    wisdom={entry}
                    isEn={isEn}
                    visible
                    saved
                    onToggleSave={handleToggleWisdomSave}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'weekly' && (
        <div className="sc-body" role="tabpanel">
          <div className="sc-metrics-grid">
            <div className="sc-metric-tile">
              <span className="sc-metric-label">{isEn ? 'Last 7 Days' : 'آخر ٧ أيام'}</span>
              <strong className="sc-metric-value">
                {fmt(snapshot.weekly.thisWeekCount)} {isEn ? 'actions' : 'إنجاز'}
              </strong>
              <span className="sc-metric-sub">
                {snapshot.weekly.deltaPct !== null
                  ? (isEn
                      ? `${snapshot.weekly.deltaPct >= 0 ? '+' : ''}${fmt(snapshot.weekly.deltaPct)}% vs prior week (${fmt(snapshot.weekly.prevWeekCount)})`
                      : `${snapshot.weekly.deltaPct >= 0 ? '+' : ''}${fmt(snapshot.weekly.deltaPct)}٪ عن الأسبوع السابق (${fmt(snapshot.weekly.prevWeekCount)})`)
                  : (isEn
                      ? `Prior week: ${fmt(snapshot.weekly.prevWeekCount)}`
                      : `الأسبوع السابق: ${fmt(snapshot.weekly.prevWeekCount)}`)}
              </span>
            </div>

            <div className="sc-metric-tile">
              <span className="sc-metric-label">{isEn ? 'Overall Consistency' : 'نسبة الثبات الكلية'}</span>
              <strong className="sc-metric-value">
                {snapshot.weekly.overallRatePct !== null
                  ? `${fmt(snapshot.weekly.overallRatePct)}%`
                  : (isEn ? 'Building' : 'قيد التكوين')}
              </strong>
              <span className="sc-metric-sub">
                {isEn
                  ? `Current streak: ${fmt(snapshot.streak.currentStreak)} days`
                  : `السلسلة الحالية: ${fmt(snapshot.streak.currentStreak)} أيام`}
              </span>
            </div>
          </div>

          {/* 4-Pillar Weekly Life Balance Meter */}
          <div className="sc-block">
            <div className="sc-block-title-wrap">
              <TrendingUp size={17} className="sc-block-icon" aria-hidden="true" />
              <div>
                <span className="sc-block-eyebrow">{isEn ? 'Weekly Life Balance' : 'ميزان التوازن الأسبوعي'}</span>
                <h3 className="sc-block-title">
                  {isEn ? 'Balance across worship, planning, goals & reflection' : 'توازن العبادة والتخطيط والأهداف والمحاسبة'}
                </h3>
              </div>
            </div>
            <div className="sc-balance-list">
              {snapshot.weekly.balance.pillars.map((pillar) => (
                <div className="sc-balance-row" key={pillar.id}>
                  <div className="sc-balance-head">
                    <span className="sc-balance-label">{isEn ? pillar.labelEn : pillar.labelAr}</span>
                    <span className="sc-balance-val">
                      {isEn
                        ? `${fmt(pillar.activeDays)}/7 days (${fmt(pillar.pct)}%)`
                        : `${fmt(pillar.activeDays)}/7 أيام (${fmt(pillar.pct)}٪)`}
                    </span>
                  </div>
                  <div className="sc-balance-track" aria-hidden="true">
                    <div className="sc-balance-fill" style={{width: `${pillar.pct}%`}} />
                  </div>
                </div>
              ))}
            </div>
            <p className="sc-block-desc">
              {isEn ? snapshot.weekly.balance.summaryEn : snapshot.weekly.balance.summaryAr}
            </p>
          </div>

          {(snapshot.weekly.strongestLabelAr || snapshot.weekly.focusNextLabelAr) && (
            <div className="sc-list">
              {snapshot.weekly.strongestLabelAr && (
                <div className="sc-row-item">
                  <div className="sc-row-copy">
                    <span className="sc-block-eyebrow">{isEn ? 'Strongest Pillar' : 'أقوى ما ثبَتّ عليه'}</span>
                    <span className="sc-row-title">
                      {isEn ? snapshot.weekly.strongestLabelEn : snapshot.weekly.strongestLabelAr}
                    </span>
                  </div>
                  {snapshot.weekly.strongestRatePct !== null && (
                    <strong className="sc-metric-value">{fmt(snapshot.weekly.strongestRatePct)}%</strong>
                  )}
                </div>
              )}

              {snapshot.weekly.focusNextLabelAr && (
                <div className="sc-row-item">
                  <div className="sc-row-copy">
                    <span className="sc-block-eyebrow">{isEn ? 'Needs Higher Resolve' : 'يحتاج همّة أعلى'}</span>
                    <span className="sc-row-title">
                      {isEn ? snapshot.weekly.focusNextLabelEn : snapshot.weekly.focusNextLabelAr}
                    </span>
                  </div>
                  {snapshot.weekly.focusNextRatePct !== null && (
                    <strong className="sc-metric-value">{fmt(snapshot.weekly.focusNextRatePct)}%</strong>
                  )}
                </div>
              )}
            </div>
          )}

          <WisdomBlock
            wisdom={snapshot.weekly.wisdom}
            isEn={isEn}
            visible={snapshot.showDailyWisdom}
            saved={favoriteIds.has(snapshot.weekly.wisdom.id)}
            onToggleSave={handleToggleWisdomSave}
          />
        </div>
      )}

      {tab === 'seasons' && (
        <div className="sc-body" role="tabpanel">
          {snapshot.seasons.length === 0 ? (
            <div className="sc-block">
              <div className="sc-block-title-wrap">
                <CalendarHeart size={17} className="sc-block-icon" aria-hidden="true" />
                <div>
                  <span className="sc-block-eyebrow">{isEn ? 'Blessed Seasons & Sunnah Days' : 'المواسم الفاضلة وأيام السنة'}</span>
                  <h3 className="sc-block-title">
                    {isEn
                      ? 'Every day of obedience is a blessed harvest'
                      : 'كل يوم في طاعة الله موسم خيرٍ وبركة'}
                  </h3>
                </div>
              </div>
              <p className="sc-block-desc">
                {isEn
                  ? 'Special reminders appear automatically for Fridays, Mondays & Thursdays, the White Days (13–15 Hijri), Ramadan, Shawwal, Dhul-Hijjah, and Ashura — never on prohibited fasting days.'
                  : 'تظهر هنا تلقائيًا تذكيرات يوم الجمعة، صيام الإثنين والخميس، الأيام البيض (13–15 هجري)، رمضان، شوال، عشر ذي الحجة، وعاشوراء — مع مراعاة الأيام التي يُحرم صيامها.'}
              </p>
              <WisdomBlock
                wisdom={snapshot.dailyWisdom}
                isEn={isEn}
                visible={snapshot.showDailyWisdom}
                saved={favoriteIds.has(snapshot.dailyWisdom.id)}
                onToggleSave={handleToggleWisdomSave}
                onNextWisdom={handleNextWisdom}
              />
            </div>
          ) : (
            snapshot.seasons.map((prompt) => {
              const taskTitle = isEn ? prompt.actionTaskTitleEn : prompt.actionTaskTitleAr;
              const alreadyAdded =
                existingTaskTitles.has(prompt.actionTaskTitleAr) ||
                existingTaskTitles.has(prompt.actionTaskTitleEn);
              return (
                <div className="sc-block" key={prompt.id}>
                  <div className="sc-block-head">
                    <div className="sc-block-title-wrap">
                      <CalendarHeart size={18} className="sc-block-icon" aria-hidden="true" />
                      <div>
                        <span className="sc-block-eyebrow">
                          {prompt.kind === 'sunnah_fasting'
                            ? (isEn ? 'Sunnah Fasting Opportunity' : 'فرصة صيام سنّة')
                            : (isEn ? 'Blessed Season Today' : 'موسم طاعة اليوم')}
                        </span>
                        <h3 className="sc-block-title">{isEn ? prompt.titleEn : prompt.titleAr}</h3>
                      </div>
                    </div>
                    {prompt.response && (
                      <span className={`sc-season-status is-${prompt.response}`}>
                        <Check size={12} aria-hidden="true" />
                        <span>
                          {prompt.response === 'done'
                            ? (isEn ? 'Completed' : 'تم بفضل الله')
                            : (isEn ? 'Planned' : 'مخطّط له')}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="sc-block-desc">{isEn ? prompt.subtitleEn : prompt.subtitleAr}</p>
                  {(prompt.evidenceAr || prompt.evidenceEn) && (
                    <p className="sc-evidence-line">
                      {isEn ? prompt.evidenceEn : prompt.evidenceAr}
                    </p>
                  )}
                  <WisdomBlock
                    wisdom={prompt.wisdom}
                    isEn={isEn}
                    visible={snapshot.showDailyWisdom}
                    saved={favoriteIds.has(prompt.wisdom.id)}
                    onToggleSave={handleToggleWisdomSave}
                  />
                  <div className="sc-actions">
                    {onAddSeasonalTask && (
                      <button
                        type="button"
                        className={alreadyAdded ? 'sc-btn-secondary' : 'primary sc-btn-primary'}
                        disabled={alreadyAdded}
                        onClick={() => onAddSeasonalTask(prompt)}
                        aria-label={taskTitle}
                      >
                        {alreadyAdded ? (
                          <>
                            <CheckCircle2 size={15} aria-hidden="true" />
                            <span>{isEn ? 'Added to Today’s Tasks' : 'أُضيفت لمهام اليوم'}</span>
                          </>
                        ) : (
                          <>
                            <Plus size={15} aria-hidden="true" />
                            <span>{isEn ? 'Add to Today’s Tasks' : 'أضفها لمهام اليوم'}</span>
                          </>
                        )}
                      </button>
                    )}
                    {prompt.openQuranSurah && onOpenQuran && (
                      <button
                        type="button"
                        className="sc-btn-secondary"
                        onClick={() => onOpenQuran(prompt.openQuranSurah)}
                      >
                        <BookOpen size={15} aria-hidden="true" />
                        <span>{isEn ? 'Open Surah Al-Kahf' : 'افتح سورة الكهف'}</span>
                      </button>
                    )}
                  </div>
                  {onCoachSettings && (
                    <div className="sc-season-response-row" role="group" aria-label={isEn ? 'Your plan for this occasion' : 'حالة هذه المناسبة'}>
                      <button
                        type="button"
                        className={`sc-season-chip${prompt.response === 'planned' ? ' is-selected' : ''}`}
                        onClick={() => handleSeasonalStatus(prompt, 'planned')}
                      >
                        <span>{isEn ? 'Planned' : 'أنوي القيام به'}</span>
                      </button>
                      <button
                        type="button"
                        className={`sc-season-chip${prompt.response === 'done' ? ' is-selected' : ''}`}
                        onClick={() => handleSeasonalStatus(prompt, 'done')}
                      >
                        <span>{isEn ? 'Done' : 'أتممته'}</span>
                      </button>
                      <button
                        type="button"
                        className="sc-season-chip"
                        onClick={() => handleSeasonalStatus(prompt, 'not_applicable')}
                      >
                        <span>{isEn ? 'Not applicable' : 'لا يناسبني اليوم'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {(snapshot.hijriDateAr || snapshot.hijriDateEn) && (
            <p className="sc-hijri-note">
              {isEn
                ? `Hijri date (${snapshot.hijriDateEn}${snapshot.hijriOffsetDays !== 0 ? `, offset ${snapshot.hijriOffsetDays > 0 ? `+${snapshot.hijriOffsetDays}` : snapshot.hijriOffsetDays}d` : ''}) uses Umm al-Qura and may vary by moon sighting — adjust anytime in Settings.`
                : `التاريخ الهجري (${snapshot.hijriDateAr}${snapshot.hijriOffsetDays !== 0 ? `، تعديل ${snapshot.hijriOffsetDays > 0 ? `+${snapshot.hijriOffsetDays}` : snapshot.hijriOffsetDays} يوم` : ''}) وفق تقويم أم القرى وقد يختلف يومًا باختلاف رؤية الهلال — يمكنك تعديله من الإعدادات.`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
