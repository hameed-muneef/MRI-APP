import {useMemo, useState} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {AchievementEntry} from '../../achievement/log';
import type {Task, TaskSchedule, View, Wird} from '../../app-state';
import type {CourseCoach} from '../../coach/course';
import CoachSettingsSection from '../../coach/CoachSettingsSection';
import type {WirdWithCoach} from '../../coach/habit';
import type {
  NeglectedGoalAlert,
  OverdueTaskAlert,
  ReflectionNote,
  SeasonalPrompt,
  TopFocusAction,
} from '../../coach/motivator';
import SmartCoachCard from '../../coach/SmartCoachCard';
import {
  setSuggestionsEnabled,
  suggestionsEnabled,
  toggleFavoriteWisdom,
  type CoachSettings,
} from '../../coach/types';
import {
  WISDOM_LIBRARY,
  getWisdomById,
  selectWisdom,
  type WisdomCategory,
  type WisdomEntry,
} from '../../coach/wisdom';
import type {DayPlan} from '../../DayPlanner';
import {localDateKey, type DayRecords} from '../../day-tracking';
import {goalStepCompletionKey, goalSteps, localGoalDate, type Goal} from '../../goal-plan';
import {useLocale} from '../../i18n/locale';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import type {MemorizationPassage} from '../../quran/types';
import {markTaskDone} from '../../task-periods';
import './smart-coach-view.css';

type CoachPageTab = 'guidance' | 'wisdom' | 'settings';
type WisdomScope = 'saved' | 'all';

const ARABIC_DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const normalizeSearch = (text: string) =>
  text
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();

const CATEGORY_LABELS: Record<WisdomCategory | 'all', {ar: string; en: string}> = {
  all: {ar: 'الكل', en: 'All'},
  planning: {ar: 'التخطيط والهمة', en: 'Planning'},
  slacking: {ar: 'علاج الفتور', en: 'Overcoming Lassitude'},
  streak: {ar: 'الثبات والسلسلة', en: 'Consistency'},
  peak: {ar: 'أوقات البركة والقرآن', en: 'Peak & Quran'},
  upgrade: {ar: 'الارتقاء والتدرّج', en: 'Growth'},
  season: {ar: 'المواسم الفاضلة', en: 'Blessed Seasons'},
  reflection: {ar: 'المحاسبة والتزكية', en: 'Reflection'},
  weekly: {ar: 'وقفة الأسبوع', en: 'Weekly Review'},
  deadline: {ar: 'استثمار الوقت', en: 'Time Value'},
};

const CATEGORY_ORDER: Array<WisdomCategory | 'all'> = [
  'all',
  'planning',
  'slacking',
  'streak',
  'peak',
  'upgrade',
  'season',
  'reflection',
  'weekly',
  'deadline',
];

const PAGE_SIZE = 24;

export interface SmartCoachViewProps {
  tasks: Task[];
  goals: Goal[];
  wirds: Wird[];
  reflections: ReflectionNote[];
  courseCoach?: CourseCoach;
  coachSettings?: CoachSettings;
  prayers: Record<string, string>;
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  taskSchedules: Record<string, TaskSchedule>;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  onTasks: (tasks: Task[]) => void;
  onGoals: (goals: Goal[]) => void;
  onTaskSchedules: (schedules: Record<string, TaskSchedule>) => void;
  onCoachSettings: (settings: CoachSettings) => void;
  onCompleteWird: (wirdId: string) => void;
  onUpdateWird: (wird: WirdWithCoach) => void;
  onOpenView: (view: View) => void;
  onOpenQuran: (surah?: number) => void;
  onOpenHifzTask?: (hifz: NonNullable<Task['hifz']>) => void;
  notify?: (message: string) => void;
}

export default function SmartCoachView({
  tasks,
  goals,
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
  onTasks,
  onGoals,
  onTaskSchedules,
  onCoachSettings,
  onCompleteWird,
  onUpdateWird,
  onOpenView,
  onOpenQuran,
  onOpenHifzTask,
  notify,
}: SmartCoachViewProps) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const numLocale = isEn ? 'en-US' : 'ar-EG-u-nu-latn';
  const fmt = (n: number) => n.toLocaleString(numLocale);

  const [tab, setTab] = useState<CoachPageTab>('guidance');
  const [wisdomScope, setWisdomScope] = useState<WisdomScope>('all');
  const [category, setCategory] = useState<WisdomCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [spotlightSalt, setSpotlightSalt] = useState(0);
  const [spotlightEntry, setSpotlightEntry] = useState<WisdomEntry | null>(null);

  const nowDate = useMemo(() => new Date(), []);
  const todayKey = localDateKey(nowDate);
  const isCoachEnabled = suggestionsEnabled(coachSettings);

  const favoriteIds = useMemo(
    () => coachSettings?.favoriteWisdomIds ?? [],
    [coachSettings?.favoriteWisdomIds],
  );
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const savedEntries = useMemo(
    () =>
      favoriteIds
        .map((id) => getWisdomById(id))
        .filter((entry): entry is WisdomEntry => Boolean(entry))
        .reverse(),
    [favoriteIds],
  );

  const filteredWisdom = useMemo(() => {
    const base = wisdomScope === 'saved' ? savedEntries : WISDOM_LIBRARY;
    const byCat = category === 'all' ? base : base.filter((entry) => entry.category === category);
    const q = normalizeSearch(query);
    if (!q) return byCat;
    return byCat.filter((entry) => {
      const haystack = normalizeSearch(
        `${entry.textAr} ${entry.authorAr} ${entry.bookAr} ${entry.textEn} ${entry.authorEn} ${entry.bookEn}`,
      );
      return haystack.includes(q);
    });
  }, [wisdomScope, savedEntries, category, query]);

  const displayedWisdom = useMemo(
    () => filteredWisdom.slice(0, visibleCount),
    [filteredWisdom, visibleCount],
  );

  const handleToggleFavorite = (id: string) => {
    const wasSaved = favoriteSet.has(id);
    onCoachSettings(toggleFavoriteWisdom(coachSettings, id));
    notify?.(
      wasSaved
        ? (isEn ? 'Removed from saved wisdom' : 'أُزيلت من المحفوظات')
        : (isEn ? 'Saved to your wisdom library' : 'حُفظت في مكتبة حِكمك'),
    );
  };

  const handleCopyWisdom = (entry: WisdomEntry) => {
    const text = isEn
      ? `“${entry.textEn}” — ${entry.authorEn} (${entry.bookEn})`
      : `«${entry.textAr}» — ${entry.authorAr} · ${entry.bookAr}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedId(entry.id);
        notify?.(isEn ? 'Wisdom copied' : 'نُسخت الحكمة');
        window.setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1800);
      }).catch(() => {
        notify?.(isEn ? 'Could not copy right now' : 'تعذّر النسخ الآن');
      });
    }
  };

  const handleDrawRandomWisdom = () => {
    const nextSalt = spotlightSalt + 1;
    setSpotlightSalt(nextSalt);
    const chosenCat: WisdomCategory = category === 'all' ? 'planning' : category;
    const pool = category === 'all' ? WISDOM_LIBRARY : WISDOM_LIBRARY.filter((e) => e.category === chosenCat);
    const picked =
      category === 'all' && pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : selectWisdom(chosenCat, todayKey, `page:${nextSalt}:${Date.now()}`, coachSettings?.wisdomHistory);
    setSpotlightEntry(picked);
  };

  // Interconnected Smart Coach actions — every button acts directly on live app state
  const handleStartFocus = (focus: TopFocusAction) => {
    if (focus.kind === 'quran') {
      const qTask = focus.taskId ? tasks.find((t) => t.id === focus.taskId) : undefined;
      if (qTask?.hifz && onOpenHifzTask) {
        onOpenHifzTask(qTask.hifz);
        return;
      }
      onOpenQuran();
      return;
    }
    if (focus.kind === 'wird') {
      if (focus.wirdId) {
        onCompleteWird(focus.wirdId);
        notify?.(isEn ? `Completed "${focus.title}"` : `تم إتمام «${focus.title}»`);
        return;
      }
      onOpenView('wird');
      return;
    }
    if (focus.kind === 'goal' && focus.goalId && focus.stepId) {
      const target = goals.find((g) => g.id === focus.goalId);
      if (target) {
        onGoals(
          goals.map((g) =>
            g.id === target.id
              ? {
                  ...g,
                  steps: goalSteps(g).map((s) =>
                    s.id === focus.stepId ? {...s, done: {...s.done, [goalStepCompletionKey(s, nowDate)]: true}} : s,
                  ),
                }
              : g,
          ),
        );
        notify?.(isEn ? `Completed "${focus.title}"` : `تم إنجاز «${focus.title}»`);
        return;
      }
    }
    const courseTask = focus.taskId ? tasks.find((t) => t.id === focus.taskId) : undefined;
    if (courseTask) {
      onTasks(tasks.map((t) => (t.id === courseTask.id ? markTaskDone(t, true) : t)));
      notify?.(isEn ? `Completed "${courseTask.title}"` : `تم إنجاز «${courseTask.title}»`);
      return;
    }
    onOpenView('tasks');
  };

  const handleScheduleOverdueToday = (alert: OverdueTaskAlert) => {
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
    onTasks(tasks.map((t) => (t.id === alert.taskId ? {...t, scheduledDate: todayKey} : t)));
    notifyNativePrefsChanged();
    notify?.(
      isEn
        ? `Scheduled "${alert.title}" for today at ${alert.suggestedTime}`
        : `تم تثبيت «${alert.title}» اليوم الساعة ${alert.suggestedTime}`,
    );
  };

  const handlePullGoalStepToToday = (alert: NeglectedGoalAlert) => {
    if (
      tasks.some(
        (t) => t.title.trim() === alert.nextStepTitle.trim() && (!t.scheduledDate || t.scheduledDate === todayKey),
      )
    ) {
      notify?.(isEn ? 'Already in today’s agenda' : 'هذه الخطوة موجودة بالفعل في أجندة اليوم');
      return;
    }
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
        : `أُضيفت «${alert.nextStepTitle}» من هدف «${alert.goalTitle}» إلى الأجندة`,
    );
  };

  const handleCarryRemainingToTomorrow = (taskIds: string[], nextDateKey: string) => {
    if (taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    onTasks(tasks.map((t) => (idSet.has(t.id) ? {...t, scheduledDate: nextDateKey} : t)));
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
    notify?.(
      isEn
        ? `Carried ${taskIds.length} remaining tasks to tomorrow`
        : `تم ترحيل ${fmt(taskIds.length)} مهام متبقية إلى الغد`,
    );
  };

  const handleAddSeasonalTask = (prompt: SeasonalPrompt) => {
    const title = isEn ? prompt.actionTaskTitleEn : prompt.actionTaskTitleAr;
    if (tasks.some((t) => t.title.trim() === prompt.actionTaskTitleAr || t.title.trim() === prompt.actionTaskTitleEn)) {
      notify?.(isEn ? 'Already added to today’s agenda' : 'أُضيفت مسبقًا إلى أجندة اليوم');
      return;
    }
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
    notify?.(isEn ? `Added "${title}" to today’s agenda` : `أُضيفت «${title}» إلى الأجندة`);
  };

  const renderWisdomCard = (entry: WisdomEntry, spotlight = false) => {
    const isSaved = favoriteSet.has(entry.id);
    const isCopied = copiedId === entry.id;
    const catLabel = CATEGORY_LABELS[entry.category];
    return (
      <article
        key={spotlight ? `spotlight-${entry.id}` : entry.id}
        className={spotlight ? 'coach-spotlight-card' : 'coach-wisdom-card'}
      >
        {spotlight && (
          <span className="coach-spotlight-kicker">
            {isEn ? 'Fresh Wisdom Pick' : 'حكمة مختارة لك الآن'}
          </span>
        )}
        <blockquote className="coach-wisdom-quote" lang={isEn ? 'en' : 'ar'}>
          {isEn ? `“${entry.textEn}”` : `«${entry.textAr}»`}
        </blockquote>
        <footer className="coach-wisdom-footer">
          <div className="coach-wisdom-cite">
            {isEn
              ? `${entry.authorEn} · ${entry.bookEn} · ${catLabel.en}`
              : `${entry.authorAr} · ${entry.bookAr} · ${catLabel.ar}`}
          </div>
          <div className="coach-wisdom-actions">
            <button
              type="button"
              className="coach-wisdom-action-btn"
              onClick={() => handleCopyWisdom(entry)}
              aria-label={isEn ? 'Copy wisdom' : 'نسخ الحكمة'}
            >
              {isCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              <span>{isCopied ? (isEn ? 'Copied' : 'نُسخت') : (isEn ? 'Copy' : 'نسخ')}</span>
            </button>
            <button
              type="button"
              className={`coach-wisdom-action-btn${isSaved ? ' is-saved' : ''}`}
              onClick={() => handleToggleFavorite(entry.id)}
              aria-pressed={isSaved}
            >
              {isSaved ? <BookmarkCheck size={15} aria-hidden="true" /> : <Bookmark size={15} aria-hidden="true" />}
              <span>{isSaved ? (isEn ? 'Saved' : 'محفوظة') : (isEn ? 'Save' : 'حفظ')}</span>
            </button>
          </div>
        </footer>
      </article>
    );
  };

  return (
    <div className="coach-page">
      <header className="coach-page-header">
        <h1>{isEn ? 'Smart Coach' : 'المدرّب الذكي'}</h1>
        <p className="coach-page-subtitle">
          {isEn
            ? 'Your calm space for daily guidance, saved wisdom, and coach settings.'
            : 'مساحتك الهادئة للتوجيه اليومي، ومكتبة الحِكم، وضبط إعدادات المدرّب.'}
        </p>
      </header>

      <div className="coach-quick-chips" role="group" aria-label={isEn ? 'Quick coach actions' : 'اختصارات سريعة'}>
        <button
          type="button"
          className={`coach-quick-chip${tab === 'guidance' ? ' is-active' : ''}`}
          onClick={() => setTab('guidance')}
        >
          {isEn ? 'Today’s Guidance' : 'التوجيه اليوم'}
        </button>
        <button
          type="button"
          className={`coach-quick-chip${tab === 'wisdom' && category === 'slacking' ? ' is-active' : ''}`}
          onClick={() => { setTab('wisdom'); setWisdomScope('all'); setCategory('slacking'); }}
        >
          {isEn ? 'Overcome Lassitude' : 'علاج الفتور'}
        </button>
        <button
          type="button"
          className={`coach-quick-chip${tab === 'wisdom' && wisdomScope === 'saved' ? ' is-active' : ''}`}
          onClick={() => { setTab('wisdom'); setWisdomScope('saved'); setCategory('all'); }}
        >
          {isEn ? 'Saved Wisdom' : 'الحِكم المحفوظة'}
        </button>
        <button
          type="button"
          className={`coach-quick-chip${tab === 'wisdom' && category === 'planning' ? ' is-active' : ''}`}
          onClick={() => { setTab('wisdom'); setWisdomScope('all'); setCategory('planning'); }}
        >
          {isEn ? 'Planning Tips' : 'التخطيط والهمة'}
        </button>
      </div>

      <nav className="coach-page-tabs" role="tablist" aria-label={isEn ? 'Smart Coach Sections' : 'أقسام المدرّب الذكي'}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guidance'}
          className={`coach-page-tab${tab === 'guidance' ? ' is-active' : ''}`}
          onClick={() => setTab('guidance')}
        >
          <Sparkles size={16} aria-hidden="true" />
          <span>{isEn ? 'Guidance' : 'التوجيه'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'wisdom'}
          className={`coach-page-tab${tab === 'wisdom' ? ' is-active' : ''}`}
          onClick={() => setTab('wisdom')}
        >
          <Bookmark size={16} aria-hidden="true" />
          <span>
            {isEn ? 'Wisdom' : 'الحِكم'}
            {savedEntries.length > 0 && (
              <span className="coach-page-tab-count"> ({fmt(savedEntries.length)})</span>
            )}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'settings'}
          className={`coach-page-tab${tab === 'settings' ? ' is-active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{isEn ? 'Settings' : 'الإعدادات'}</span>
        </button>
      </nav>

      {tab === 'guidance' && (
        <div className="coach-tab-panel" role="tabpanel">
          {!isCoachEnabled ? (
            <section className="coach-paused-panel" aria-label={isEn ? 'Smart Coach Paused' : 'المدرّب الذكي متوقف'}>
              <h2>{isEn ? 'Smart Coach is currently paused' : 'المدرّب الذكي متوقف حاليًا'}</h2>
              <p>
                {isEn
                  ? 'Resume anytime to see your next calm step, weekly review, and blessed season reminders.'
                  : 'يمكنك تفعيله في أي وقت لعرض خطوتك القادمة والتقرير الأسبوعي وتنبيهات مواسم الطاعة.'}
              </p>
              <div className="coach-paused-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    onCoachSettings(setSuggestionsEnabled(coachSettings, true, localGoalDate(nowDate)));
                    notify?.(isEn ? 'Smart Coach enabled' : 'تم تفعيل المدرّب الذكي');
                  }}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  <span>{isEn ? 'Enable Smart Coach' : 'تفعيل المدرّب الذكي'}</span>
                </button>
                <button type="button" className="soft-btn" onClick={() => setTab('wisdom')}>
                  {isEn ? 'Open Wisdom Library' : 'فتح مكتبة الحِكم'}
                </button>
              </div>
            </section>
          ) : (
            <SmartCoachCard
              mode="agenda"
              hideHeader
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
              now={nowDate}
              onStartFocus={handleStartFocus}
              onOpenAgenda={() => onOpenView('tasks')}
              onOpenDayPlanner={() => onOpenView('day')}
              onOpenReflection={() => onOpenView('reflect')}
              onOpenGoals={() => onOpenView('goals')}
              onOpenWirds={() => onOpenView('wird')}
              onOpenQuran={onOpenQuran}
              onScheduleOverdueToday={handleScheduleOverdueToday}
              onPullGoalStepToToday={handlePullGoalStepToToday}
              onCarryRemainingToTomorrow={handleCarryRemainingToTomorrow}
              onAddSeasonalTask={handleAddSeasonalTask}
              onUpdateGoal={(nextGoal) => onGoals(goals.map((g) => (g.id === nextGoal.id ? nextGoal : g)))}
              onUpdateWird={onUpdateWird}
            />
          )}
        </div>
      )}

      {tab === 'wisdom' && (
        <section className="coach-wisdom-shell" role="tabpanel" aria-label={isEn ? 'Wisdom Library' : 'مكتبة الحِكم'}>
          <div className="coach-wisdom-toolbar">
            <div className="coach-wisdom-toprow">
              <div className="coach-wisdom-mode" role="group" aria-label={isEn ? 'Filter scope' : 'نطاق العرض'}>
                <button
                  type="button"
                  className={wisdomScope === 'all' ? 'is-active' : ''}
                  onClick={() => {
                    setWisdomScope('all');
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  <span>{isEn ? `All (${fmt(WISDOM_LIBRARY.length)})` : `كل الحِكم (${fmt(WISDOM_LIBRARY.length)})`}</span>
                </button>
                <button
                  type="button"
                  className={wisdomScope === 'saved' ? 'is-active' : ''}
                  onClick={() => {
                    setWisdomScope('saved');
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  <BookmarkCheck size={15} aria-hidden="true" />
                  <span>{isEn ? `Saved (${fmt(savedEntries.length)})` : `المحفوظة (${fmt(savedEntries.length)})`}</span>
                </button>
              </div>

              <button type="button" className="coach-random-btn" onClick={handleDrawRandomWisdom}>
                <RefreshCw size={15} aria-hidden="true" />
                <span>{isEn ? 'Random' : 'حكمة عشوائية'}</span>
              </button>
            </div>

            <div className="coach-wisdom-search-wrap">
              <Search size={16} className="coach-wisdom-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="coach-wisdom-search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={
                  isEn
                    ? 'Search by text, scholar, or book…'
                    : 'ابحث في نص الحكمة أو اسم العالم أو الكتاب…'
                }
                aria-label={isEn ? 'Search wisdom library' : 'بحث في مكتبة الحِكم'}
              />
            </div>

            <div className="coach-wisdom-cats" role="group" aria-label={isEn ? 'Wisdom categories' : 'تصنيفات الحِكم'}>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`coach-wisdom-cat-btn${category === cat ? ' is-active' : ''}`}
                  onClick={() => {
                    setCategory(cat);
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  {isEn ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].ar}
                </button>
              ))}
            </div>
          </div>

          {spotlightEntry && renderWisdomCard(spotlightEntry, true)}

          {displayedWisdom.length === 0 ? (
            <div className="coach-wisdom-empty">
              <Bookmark size={24} aria-hidden="true" />
              <p>
                {wisdomScope === 'saved' && savedEntries.length === 0
                  ? (isEn
                      ? 'No saved sayings yet. Tap “Save” on any saying to keep it here.'
                      : 'لم تحفظ أي حكمة بعد. اضغط «حفظ» على أي حكمة لتجدها هنا بسهولة.')
                  : (isEn
                      ? 'No sayings match your search or category.'
                      : 'لا توجد حِكم مطابقة للبحث أو التصنيف المختار.')}
              </p>
              {wisdomScope === 'saved' && savedEntries.length === 0 && (
                <button type="button" className="primary" onClick={() => setWisdomScope('all')}>
                  {isEn ? 'Browse All Sayings' : 'تصفّح كل الحِكم'}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="coach-wisdom-list">
                {displayedWisdom.map((entry) => renderWisdomCard(entry))}
              </div>
              {visibleCount < filteredWisdom.length && (
                <div className="coach-wisdom-more">
                  <button
                    type="button"
                    className="soft-btn"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  >
                    {isEn
                      ? `Show more (${fmt(filteredWisdom.length - visibleCount)} left)`
                      : `عرض المزيد (متبقي ${fmt(filteredWisdom.length - visibleCount)})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'settings' && (
        <div className="coach-tab-panel" role="tabpanel">
          <CoachSettingsSection coachSettings={coachSettings} onCoachSettings={onCoachSettings} />
        </div>
      )}
    </div>
  );
}
