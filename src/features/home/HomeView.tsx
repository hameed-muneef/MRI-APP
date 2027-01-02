import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  MonitorPlay,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {type Task, type TaskSchedule, type View, type Wird} from '../../app-state';
import type {AchievementEntry} from '../../achievement/log';
import type {Goal} from '../../goal-plan';
import type {CourseCoach} from '../../coach/course';
import type {WirdWithCoach} from '../../coach/habit';
import type {ReflectionNote} from '../../coach/motivator';
import {resolveHijriOffset, type CoachSettings} from '../../coach/types';
import type {MemorizationPassage} from '../../quran/types';
import {everyAyahUrl} from '../../quran/ayah-audio';
import {type PrayerLocation} from '../../prayer-location';
import {hijriDate} from '../../hijri';
import HomeDashboard from './HomeDashboard.tsx';
import type {DayPlan} from '../../DayPlanner';
import {localDateKey, type DayRecords} from '../../day-tracking';
import {type SectionId} from '../../section-theme';
import {isTaskDone} from '../../task-periods';
import {periodKey} from '../../wird-periods';
import {
  dateAfterKey,
  doneDayPlanForAgenda,
  doneGoalStepsForAgenda,
  effectiveTaskScheduleDate,
  effectiveWirdScheduleDate,
  filterDayPlanForAgenda,
  filterGoalTasksForAgenda,
  filterTasksForAgenda,
  filterWirdsForAgenda,
} from '../tasks/agenda-logic';
import {dailyAyah} from './daily-ayah';
import {useLocale} from '../../i18n/locale';
import {surahNameEn} from '../../i18n/surah-names-en';
import {toLatinDigits} from '../../lib/ui-numbers';
import {
  type MuhasabahLocalData,
  getActiveTracksForDate,
  loadMuhasabahData,
  subscribeMuhasabahData,
} from '../reflection/muhasabah-store';
import {partitionBridgeTracks} from '../reflection/tracks-bridge-model';
import HomeAzkarCard from './HomeAzkarCard';
import './home-calm.css';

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

const MINI_RING_R = 8.5;
const MINI_RING_C = 2 * Math.PI * MINI_RING_R;

function formatPendingTracksLabel(count: number, isEn: boolean): string {
  if (isEn) {
    return count === 1 ? '1 track left today' : `${count} tracks left today`;
  }
  if (count === 1) return 'متبقي مسار واحد اليوم';
  if (count === 2) return 'متبقي مساران اليوم';
  if (count >= 3 && count <= 10) return `متبقي ${toLatinDigits(count)} مسارات اليوم`;
  return `متبقي ${toLatinDigits(count)} مسارًا اليوم`;
}

export default function HomeView({
  navigate,
  admin = false,
  prayers = {},
  prayerLocation,
  onPrayerLocation,
  currentDate,
  tasks = [],
  goals = [],
  wirds = [],
  taskSchedules = {},
  dayPlan,
  dayRecords,
  coachSettings,
  notify,
  onOpenAzkar,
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
  onOpenAzkar?: (categoryId?: number) => void;
  onUpdateGoal?: (goal: Goal) => void;
  onUpdateWird?: (wird: WirdWithCoach) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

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
  const [muhasabahData, setMuhasabahData] = useState<MuhasabahLocalData>(() => loadMuhasabahData());

  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setMuhasabahData(loadMuhasabahData());
    return subscribeMuhasabahData(incoming => setMuhasabahData(incoming));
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
  const tomorrowKey = dateAfterKey(todayKey, 1);
  const todayTaskCount = filterTasksForAgenda(tasks, taskSchedules, 'daily', 'today', todayKey, tomorrowKey, now).length;
  const todayGoalCount = filterGoalTasksForAgenda(goals, taskSchedules, 'daily', 'today', todayKey, tomorrowKey).length;
  const todayDayPlanCount = filterDayPlanForAgenda(dayPlan, dayRecords, prayers, taskSchedules, 'daily', 'today', todayKey, tomorrowKey).length;
  const todayWirdCount = filterWirdsForAgenda(wirds, tasks, taskSchedules, 'daily', 'today', todayKey, tomorrowKey, now).length;
  const doneTasksCount = tasks.filter(task => {
    if (!isTaskDone(task, now)) return false;
    const effDate = effectiveTaskScheduleDate(task, taskSchedules[task.id], todayKey);
    if (task.period === 'daily') return effDate ? effDate === todayKey : true;
    return task.scheduledDate === todayKey || effDate === todayKey;
  }).length;
  const doneGoalsCount = doneGoalStepsForAgenda(goals, 'daily', todayKey).length;
  const doneDayPlanCount = doneDayPlanForAgenda(dayPlan, dayRecords, todayKey).length;
  const linkedTaskIds = new Set(tasks.map(task => task.id));
  const dailyWirdKey = periodKey('daily', now);
  const doneWirdsCount = wirds.filter(wird => {
    if (wird.period !== 'daily' || wird.target < 1) return false;
    if (linkedTaskIds.has(`wird-task-${wird.id}`)) return false;
    const effDate = effectiveWirdScheduleDate(wird, taskSchedules[`wird-task-${wird.id}`], todayKey);
    if (effDate && effDate !== todayKey) return false;
    const count = wird.periodKey === dailyWirdKey ? wird.count : 0;
    return count >= wird.target;
  }).length;
  const todayTotalCount =
    todayTaskCount + todayGoalCount + todayDayPlanCount + todayWirdCount +
    doneTasksCount + doneGoalsCount + doneDayPlanCount + doneWirdsCount;
  const todayDoneTotalCount = doneTasksCount + doneGoalsCount + doneDayPlanCount + doneWirdsCount;
  const hasTodayItems = todayTotalCount > 0;
  const allTodayDone = hasTodayItems && todayDoneTotalCount >= todayTotalCount;
  const progressRatio = hasTodayItems ? Math.min(1, Math.max(0, todayDoneTotalCount / todayTotalCount)) : 0;
  const progressRingOffset = MINI_RING_C * (1 - progressRatio);
  const agendaProgressLabel = allTodayDone
    ? (isEn ? `All done · ${todayDoneTotalCount}/${todayTotalCount}` : `أُنجزت · ${toLatinDigits(todayDoneTotalCount)}/${toLatinDigits(todayTotalCount)}`)
    : (isEn ? `${todayDoneTotalCount}/${todayTotalCount} done` : `تم ${toLatinDigits(todayDoneTotalCount)} من ${toLatinDigits(todayTotalCount)}`);

  const activeTracks = useMemo(
    () => getActiveTracksForDate(muhasabahData, todayKey),
    [muhasabahData, todayKey],
  );
  const tracksPartition = useMemo(
    () => partitionBridgeTracks(activeTracks, todayKey, 'home'),
    [activeTracks, todayKey],
  );
  const tracksTotalCount = activeTracks.length;
  const tracksLoggedCount = tracksPartition.loggedTracks.length;
  const tracksPendingCount = tracksPartition.pendingTracks.length;

  const openTracksSection = () => {
    try {
      window.sessionStorage.setItem('rb_reflect_initial_tab', 'tracks');
    } catch { /* ignore */ }
    navigate('reflect');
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

    {/* SECTION 3 — Clean 2-Card Gateway Row (Today’s Agenda & Growth Tracks) */}
    <section
      className="home-shortcuts-row"
      aria-label={isEn ? 'Agenda and tracks shortcuts' : 'أجندة اليوم ومسارات التزكية'}
    >
      <article
        className={`home-shortcut-card is-agenda home-today-entry home-today-list${allTodayDone ? ' is-complete' : ''}`}
        onClick={() => navigate('tasks')}
      >
        <div className="hsc-top">
          <span className="hsc-icon is-agenda" aria-hidden="true">
            <CalendarCheck2 size={18}/>
          </span>
          <DirChevron size={16} className="hsc-chevron" aria-hidden="true"/>
        </div>

        <button
          type="button"
          className="hsc-title-btn"
          onClick={e => {
            e.stopPropagation();
            navigate('tasks');
          }}
        >
          <strong>{isEn ? 'Today’s Agenda' : 'أجندة اليوم'}</strong>
        </button>

        {hasTodayItems ? (
          <button
            type="button"
            className={`home-achievement-entry hua-progress-btn hsc-progress-row${allTodayDone ? ' is-done' : ''}`}
            data-section="journey"
            data-view="achievement"
            onClick={e => {
              e.stopPropagation();
              navigate('achievement');
            }}
          >
            <span className="hua-mini-ring" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <defs>
                  <linearGradient id="huaRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--rb-ring-start, #0E6B50)" />
                    <stop offset="100%" stopColor="var(--rb-ring-end, #195E84)" />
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
            <small className="hua-progress-label">{agendaProgressLabel}</small>
          </button>
        ) : (
          <span className="hsc-summary is-muted">
            {isEn ? 'No tasks for today' : 'لا مهام لليوم بعد'}
          </span>
        )}
      </article>

      <button
        type="button"
        className={`home-shortcut-card is-tracks${tracksTotalCount > 0 && tracksPartition.allLogged ? ' is-complete' : ''}`}
        onClick={openTracksSection}
      >
        <span className="hsc-top">
          <span className={`hsc-icon is-tracks${tracksTotalCount > 0 && tracksPartition.allLogged ? ' is-complete' : ''}`} aria-hidden="true">
            {tracksTotalCount > 0 && tracksPartition.allLogged ? <CheckCircle2 size={18}/> : <Compass size={18}/>}
          </span>
          <DirChevron size={16} className="hsc-chevron" aria-hidden="true"/>
        </span>

        <strong className="hsc-title">
          {isEn ? 'Growth Tracks' : 'مسارات التزكية'}
        </strong>

        {tracksTotalCount === 0 ? (
          <span className="hsc-summary is-muted">
            {isEn ? 'Start a track' : 'ابدأ مسار تغيير'}
          </span>
        ) : tracksPartition.allLogged ? (
          <span className="hsc-summary is-done">
            {isEn
              ? `Done today · ${tracksLoggedCount}/${tracksTotalCount}`
              : `أُنجز اليوم · ${toLatinDigits(tracksLoggedCount)}/${toLatinDigits(tracksTotalCount)}`}
          </span>
        ) : (
          <span className="hsc-summary is-pending">
            {formatPendingTracksLabel(tracksPendingCount, isEn)}
          </span>
        )}
      </button>
    </section>

    {admin && (
      <a className="home-admin-entry" href="/admin">
        <span className="home-admin-icon"><ShieldCheck size={20}/></span>
        <span><strong>{isEn ? 'Admin Panel' : 'لوحة الإدارة'}</strong></span>
        <DirChevron size={18}/>
      </a>
    )}

    {/* SECTION 4 — Quick Access Horizontal Cards (Daily Pathways) & Daily Adhkar */}
    <HomeAzkarCard
      todayKey={todayKey}
      now={now}
      onOpenAzkar={categoryId => {
        if (onOpenAzkar) {
          onOpenAzkar(categoryId);
        } else {
          navigate('quran');
        }
      }}
    />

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

    <button type="button" data-section="quran" className="home-quran-shortcut" onClick={() => navigate('quran')}>
      <span className="home-quran-shortcut-icon" aria-hidden="true"><BookMarked size={20}/></span>
      <span className="home-quran-shortcut-copy">
        <strong>{isEn ? 'Quran & Sunnah' : 'القرآن والسنة'}</strong>
        <small>{isEn ? 'Mushaf, recitation, memorization, and hadith' : 'المصحف والتلاوة والحفظ والحديث'}</small>
      </span>
      <DirChevron size={18} className="home-quran-shortcut-chev" aria-hidden="true"/>
    </button>

    {/* Whisper-quiet secondary quick links (Monthly, Reflection, Haramain) */}
    <div className="home-more-strip" aria-label={isEn ? 'More sections' : 'أقسام إضافية'}>
      <button type="button" data-section="planning" data-view="month" className="feature-card home-more-chip" onClick={() => navigate('month')}>
        <CalendarRange size={14} aria-hidden="true"/>
        <span>{isEn ? 'Monthly' : 'شهري مع الله'}</span>
      </button>
      <button type="button" data-section="accountability" className="wide-card home-more-chip" onClick={() => navigate('reflect')}>
        <Heart size={14} aria-hidden="true"/>
        <span>{isEn ? 'Reflect' : 'حاسب نفسك'}</span>
      </button>
      <button type="button" data-section="haramain" className="wide-card home-more-chip" onClick={() => navigate('haramain')}>
        <MonitorPlay size={14} aria-hidden="true"/>
        <span>{isEn ? 'Haramain' : 'الحرمين'}</span>
      </button>
    </div>
  </>;
}
