import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flower2,
  HandHeart,
  HelpCircle,
  ListChecks,
  NotebookPen,
  ScrollText,
  Target,
} from 'lucide-react';
import '../../achievement/achievement.css';
import {
  Bar,
  Block,
  Card,
  KpiTile,
  PresenceBlock,
  ProgressRing,
  Row,
  ToneIcon,
  ar,
  dayNum,
  shortDayMonthFmt,
  shortDayMonthFmtEn,
  weekdayFmt,
  weekdayFmtEn,
  type Category,
} from './achievement-ui';
import {useLocale} from '../../i18n/locale';
import type {State} from '../../app-state';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import {loadQuran} from '../../quran/content';
import {loadMasteryState} from '../../quran-mastery/storage';
import {
  BILQURAN_PLAN_CHANGED_EVENT,
  buildBilQuranDailySteps,
  findBilQuranPlan,
  loadActiveBilQuranPlan,
} from '../../quran-mastery/bilquran-plans';
import {useBackHandler} from '../../navigation/useBackHandler';
import QuranProgress from '../../views/quran/QuranProgress';
import {addDaysKey, dayKey, lastNDays, periodRange, type PeriodId} from '../../achievement/dates';
import {
  activeMasteryPlan,
  adhkarEntriesIn,
  attendanceStripFor,
  bilQuranSummary,
  buildActivityFeed,
  domainActiveDays,
  goalStats,
  historicalTaskStats,
  insufficientRecords,
  mushafReadingSummary,
  planWindow,
  prayerStats,
  ratioOf,
  readingIn,
  reflectionStats,
  statusOf,
  sunnahStats,
  toneOf,
  verseCoverage,
  type ActivityFeedItem,
  type DayKind,
  type DomainKey,
  type Stat,
  type Tone,
} from '../../achievement/selectors';
import type {DigestMode} from '../../achievement/monthly-digest';
import {MonthlyDigestBanner, MonthlyDigestView} from './MonthlyDigestPanel';

type Props = {
  state: State;
  onQuran: (next: QuranLearningState) => void;
  notify: (text: string) => void;
  onOpenQuranSection: (section: 'mushaf' | 'hifz' | 'sunnah' | 'azkar' | 'routine') => void;
  onOpenView: (view: 'goals' | 'day' | 'wird' | 'tasks' | 'reflect') => void;
};

const PERIODS_AR: {id: PeriodId; label: string; scope: string}[] = [
  {id: 'today', label: 'اليوم', scope: 'اليوم'},
  {id: 'week', label: 'الأسبوع', scope: 'هذا الأسبوع'},
  {id: 'month', label: 'الشهر', scope: 'هذا الشهر'},
  {id: 'year', label: 'السنة', scope: 'هذه السنة'},
];
const PERIODS_EN: {id: PeriodId; label: string; scope: string}[] = [
  {id: 'today', label: 'Today', scope: 'today'},
  {id: 'week', label: 'Week', scope: 'this week'},
  {id: 'month', label: 'Month', scope: 'this month'},
  {id: 'year', label: 'Year', scope: 'this year'},
];
const DAY_LABEL_AR: Record<DayKind, string> = {
  done: 'أُنجز',
  partial: 'جزئي',
  missed: 'لا سجل على هذا الجهاز',
  pending: 'لم يُسجَّل بعد اليوم',
  off: 'لا مقرر',
  unknown: 'غير معروف',
  future: 'قادم',
};
const DAY_LABEL_EN: Record<DayKind, string> = {
  done: 'Completed',
  partial: 'Partial',
  missed: 'Not logged on this device',
  pending: 'Not logged yet today',
  off: 'Rest day',
  unknown: 'Unknown',
  future: 'Upcoming',
};
const fullDayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'});
const fullDayFmtEn = new Intl.DateTimeFormat('en-US', {weekday: 'long', day: 'numeric', month: 'long'});
const monthYearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {month: 'long', year: 'numeric'});
const monthYearFmtEn = new Intl.DateTimeFormat('en-US', {month: 'long', year: 'numeric'});
const yearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {year: 'numeric'});
const yearFmtEn = new Intl.DateTimeFormat('en-US', {year: 'numeric'});
const RANK: Record<Tone, number> = {behind: 0, steady: 1, good: 2, none: 3};
const worse = (a: Tone, b: Tone): Tone => (RANK[a] <= RANK[b] ? a : b);
const TONE_WORD_AR: Record<Tone, string> = {good: 'بلغ المقرر', steady: 'قريب', behind: 'يحتاج لحاقًا', none: 'بداية هادئة'};
const TONE_WORD_EN: Record<Tone, string> = {good: 'On target', steady: 'Close', behind: 'Needs catch-up', none: 'Quiet start'};
const STATUS_EN: Record<Tone, string> = {good: 'On target', steady: 'Close to target', behind: 'Needs catch-up', none: 'Quiet start'};

const CAT_META_AR: Record<Category, {title: string; pageTitle: string; icon: typeof BookOpen}> = {
  quran: {title: 'القرآن', pageTitle: 'إنجاز القرآن', icon: BookOpen},
  prayer: {title: 'الصلاة', pageTitle: 'إنجاز الصلاة', icon: HandHeart},
  adhkar: {title: 'الأذكار', pageTitle: 'إنجاز الأذكار', icon: Flower2},
  tasks: {title: 'المهام والأوراد', pageTitle: 'المهام والأوراد', icon: ListChecks},
  goals: {title: 'الأهداف', pageTitle: 'إنجاز الأهداف', icon: Target},
  sunnah: {title: 'السنة', pageTitle: 'إنجاز السنة', icon: ScrollText},
};
const CAT_META_EN: Record<Category, {title: string; pageTitle: string; icon: typeof BookOpen}> = {
  quran: {title: 'Quran', pageTitle: 'Quran Progress', icon: BookOpen},
  prayer: {title: 'Prayer', pageTitle: 'Prayer Progress', icon: HandHeart},
  adhkar: {title: 'Adhkar', pageTitle: 'Adhkar Progress', icon: Flower2},
  tasks: {title: 'Tasks & Wirds', pageTitle: 'Tasks & Wirds', icon: ListChecks},
  goals: {title: 'Goals', pageTitle: 'Goals Progress', icon: Target},
  sunnah: {title: 'Sunnah', pageTitle: 'Sunnah Progress', icon: ScrollText},
};

const DOMAIN_ICON: Record<DomainKey, typeof BookOpen> = {
  quran: BookOpen,
  prayer: HandHeart,
  adhkar: Flower2,
  tasks: ListChecks,
  goals: Target,
  sunnah: ScrollText,
  reflect: NotebookPen,
};

function readKhatmahMaxPage(): number {
  try {
    const v = Number(localStorage.getItem('quran-khatmah-maxpage'));
    return Number.isFinite(v) && v >= 1 ? Math.min(604, Math.floor(v)) : 0;
  } catch {
    return 0;
  }
}

function formatPeriodRangeLabel(period: PeriodId, range: {start: string; end: string}, isEn: boolean): string {
  const startDate = new Date(`${range.start}T12:00:00`);
  const endDate = new Date(`${range.end}T12:00:00`);
  if (period === 'today') return (isEn ? fullDayFmtEn : fullDayFmt).format(startDate);
  if (period === 'week') {
    const f = isEn ? shortDayMonthFmtEn : shortDayMonthFmt;
    return `${f.format(startDate)} — ${f.format(endDate)}`;
  }
  if (period === 'month') return (isEn ? monthYearFmtEn : monthYearFmt).format(startDate);
  return isEn ? `Year ${yearFmtEn.format(startDate)}` : `سنة ${yearFmt.format(startDate)}`;
}

function formatRelativeDate(date: string, todayStr: string, isEn: boolean): string {
  if (date === todayStr) return isEn ? 'Today' : 'اليوم';
  if (date === addDaysKey(todayStr, -1)) return isEn ? 'Yesterday' : 'أمس';
  return (isEn ? shortDayMonthFmtEn : shortDayMonthFmt).format(new Date(`${date}T12:00:00`));
}

export default function AchievementView({state, onQuran, notify, onOpenQuranSection, onOpenView}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const PERIODS = isEn ? PERIODS_EN : PERIODS_AR;
  const DAY_LABEL = isEn ? DAY_LABEL_EN : DAY_LABEL_AR;
  const TONE_WORD = isEn ? TONE_WORD_EN : TONE_WORD_AR;
  const CAT_META = isEn ? CAT_META_EN : CAT_META_AR;
  const num = (n: number) => (isEn ? String(n) : ar(n));
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const ForwardChev = isEn ? ChevronRight : ChevronLeft;
  const [period, setPeriod] = useState<PeriodId>('today');
  const [cat, setCat] = useState<Category | null>(null);
  const [digestMode, setDigestMode] = useState<DigestMode | null>(null);
  const [asset, setAsset] = useState<QuranAsset | null>(null);
  const [tick, setTick] = useState(0);
  const [showAllFeed, setShowAllFeed] = useState(false);

  useBackHandler(() => setDigestMode(null), digestMode !== null);
  useBackHandler(() => setCat(null), cat !== null && digestMode === null);

  useEffect(() => {
    let on = true;
    loadQuran()
      .then(a => {
        if (on) setAsset(a);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);

  useEffect(() => {
    const bump = () => setTick(v => v + 1);
    window.addEventListener('rabbani-mastery-changed', bump);
    window.addEventListener(BILQURAN_PLAN_CHANGED_EVENT, bump);
    return () => {
      window.removeEventListener('rabbani-mastery-changed', bump);
      window.removeEventListener(BILQURAN_PLAN_CHANGED_EVENT, bump);
    };
  }, []);

  useEffect(() => {
    setShowAllFeed(false);
  }, [period]);

  const now = useMemo(() => new Date(), [tick, period]);
  const todayStr = dayKey(now);
  const range = periodRange(period, now);
  const rangeLabel = useMemo(() => formatPeriodRangeLabel(period, range, isEn), [period, range.start, range.end, isEn]);
  const scope = PERIODS.find(p => p.id === period)!.scope;
  const days7 = useMemo(() => lastNDays(7, now), [todayStr]);

  const root = useMemo(() => {
    try {
      return loadMasteryState();
    } catch {
      return null;
    }
  }, [tick]);
  const bil = useMemo(() => loadActiveBilQuranPlan(), [tick]);
  const bilTotal = useMemo(() => {
    if (!bil || !asset) return 0;
    const spec = findBilQuranPlan(bil.planId);
    return spec ? buildBilQuranDailySteps(asset, spec, bil.direction).length : 0;
  }, [bil, asset]);
  const khatmahMaxPage = useMemo(() => readKhatmahMaxPage(), [tick, period]);

  const log = state.achievementLog;
  const q = state.quran;

  const plan = root ? activeMasteryPlan(root) : undefined;
  const win = root && plan ? planWindow(root, plan, period === 'today' ? 'week' : period, now) : null;
  const todayPlanDay = win?.days.find(d => d.date === todayStr);
  const cover = useMemo(() => verseCoverage(root, q), [root, q]);
  const reading = readingIn(q, range);
  const mushaf = mushafReadingSummary(q, log, range, khatmahMaxPage);
  const bilSum = bilQuranSummary(bil, bilTotal, log, range);
  const sunnah = sunnahStats(q, range);
  const goals = goalStats(state.goals, period, now);
  const prayer = prayerStats(state.dayRecords, period, now);
  const todayPrayer = prayerStats(state.dayRecords, 'today', now);
  const tasks = historicalTaskStats(state.tasks, state.wirds, log, state.dayRecords, period, now);
  const todayTasks = historicalTaskStats(state.tasks, state.wirds, log, state.dayRecords, 'today', now);
  const adhkarIn = adhkarEntriesIn(log, range);
  const todayAdhkar = adhkarEntriesIn(log, {start: todayStr, end: todayStr});
  const refl = reflectionStats(state.reflections, state.dayRecords, log, period, now);
  const todayRefl = reflectionStats(state.reflections, state.dayRecords, log, 'today', now);
  const activeByDomain = useMemo(() => domainActiveDays(state, root, now), [state, root, todayStr]);
  const feed = useMemo(() => buildActivityFeed(state, root, range, now, 24), [state, root, range.start, range.end, todayStr]);

  // ============ حساب بطاقة القرآن (الحفظ + المصحف والختمة) ============
  const unsure = win ? insufficientRecords(win) : false;
  const dayTone: Tone = win && !unsure ? toneOf(win.full, win.assigned) : 'none';
  const verseTone: Tone = win && !unsure ? toneOf(win.doneVerses, win.plannedVerses) : 'none';
  const quranHasActivity =
    mushaf.pagesInPeriod > 0 ||
    reading.verses > 0 ||
    (bilSum?.stepsLogged ?? 0) > 0 ||
    (todayPlanDay && todayPlanDay.verses > 0) ||
    (win && period !== 'today' && win.doneVerses > 0);

  const quranStat: Stat = (() => {
    if (period === 'today' && todayPlanDay && (todayPlanDay.sched || todayPlanDay.verses > 0)) {
      const ratio = ratioOf(todayPlanDay.verses, todayPlanDay.target);
      const tone: Tone = todayPlanDay.verses >= todayPlanDay.target ? 'good' : todayPlanDay.verses > 0 ? 'steady' : mushaf.pagesInPeriod > 0 ? 'good' : 'none';
      if (todayPlanDay.verses > 0) {
        return isEn
          ? {
              headline: `${todayPlanDay.verses} of ${todayPlanDay.target} ayahs memorized today`,
              detail: mushaf.pagesInPeriod > 0 ? `Plus ${mushaf.pagesInPeriod} Mushaf page(s) read` : `Plan "${win!.plan.title}"`,
              ratio,
              tone,
              status: todayPlanDay.verses >= todayPlanDay.target ? 'Daily Hifz target completed' : 'On your way to today’s target',
            }
          : {
              headline: `${ar(todayPlanDay.verses)} من ${ar(todayPlanDay.target)} آيات ورد اليوم`,
              detail: mushaf.pagesInPeriod > 0 ? `وقرأت ${ar(mushaf.pagesInPeriod)} صفحة من المصحف` : `خطة «${win!.plan.title}»`,
              ratio,
              tone,
              status: todayPlanDay.verses >= todayPlanDay.target ? 'أتممت ورد الحفظ اليوم' : 'في طريقك لإتمام الورد',
            };
      }
    }
    if (period !== 'today' && win && win.assigned > 0) {
      const tone: Tone = unsure ? (win.doneVerses > 0 ? 'steady' : 'none') : worse(dayTone, verseTone);
      return isEn
        ? {
            headline: `${win.doneVerses} of ${win.plannedVerses} assigned ayahs`,
            detail: `Hifz days: ${win.full} of ${win.assigned}${mushaf.pagesInPeriod > 0 ? ` · ${mushaf.pagesInPeriod} pages read` : ''}`,
            ratio: ratioOf(win.doneVerses, win.plannedVerses),
            tone,
            status: unsure ? `${win.doneVerses} ayahs logged so far` : `Ayahs: ${TONE_WORD[verseTone]} · Days: ${TONE_WORD[dayTone]}`,
          }
        : {
            headline: `${ar(win.doneVerses)} من ${ar(win.plannedVerses)} آية مقررة`,
            detail: `أيام الحفظ: ${ar(win.full)} من ${ar(win.assigned)}${mushaf.pagesInPeriod > 0 ? ` · وتلاوة ${ar(mushaf.pagesInPeriod)} صفحة` : ''}`,
            ratio: ratioOf(win.doneVerses, win.plannedVerses),
            tone,
            status: unsure ? `سُجّل ${ar(win.doneVerses)} آية حتى الآن` : `الآيات: ${TONE_WORD[verseTone]} · الأيام: ${TONE_WORD[dayTone]}`,
          };
    }
    if (bilSum && bilSum.total > 0) {
      const doneInPeriod = bilSum.stepsLogged;
      const ratio = bilSum.done / bilSum.total;
      return isEn
        ? {
            headline: `${bilSum.done} of ${bilSum.total} assignments`,
            detail: doneInPeriod > 0 ? `Completed ${doneInPeriod} assignment(s) ${scope}` : mushaf.pagesInPeriod > 0 ? `${mushaf.pagesInPeriod} page(s) read ${scope}` : 'Active Hifz plan progress',
            ratio,
            tone: doneInPeriod > 0 || mushaf.pagesInPeriod > 0 ? 'good' : 'steady',
            status: doneInPeriod > 0 ? 'Active in your Hifz plan' : 'Hifz plan in progress',
          }
        : {
            headline: `${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`,
            detail: doneInPeriod > 0 ? `أنجزت ${ar(doneInPeriod)} ${doneInPeriod === 1 ? 'مقررًا' : 'مقررات'} ${scope}` : mushaf.pagesInPeriod > 0 ? `تلاوة ${ar(mushaf.pagesInPeriod)} صفحة ${scope}` : 'تقدّم خطة الحفظ النشطة',
            ratio,
            tone: doneInPeriod > 0 || mushaf.pagesInPeriod > 0 ? 'good' : 'steady',
            status: doneInPeriod > 0 ? 'حضور نشط في خطة الحفظ' : 'خطة الحفظ جارية',
          };
    }
    if (mushaf.pagesInPeriod > 0 || reading.verses > 0 || mushaf.khatmahPage > 1) {
      if (isEn) {
        const headline =
          mushaf.pagesInPeriod > 0
            ? `${mushaf.pagesInPeriod} Mushaf ${mushaf.pagesInPeriod === 1 ? 'page' : 'pages'}`
            : reading.verses > 0
              ? `${reading.verses} ayahs read`
              : `Reached page ${mushaf.khatmahPage} of 604`;
        const detail =
          mushaf.khatmahPage > 0
            ? `Khatmah progress: page ${mushaf.khatmahPage} of 604${mushaf.activeDays > 1 ? ` · ${mushaf.activeDays} reading days` : ''}`
            : `Recitation ${scope}`;
        return {
          headline,
          detail,
          ratio: mushaf.khatmahRatio,
          tone: quranHasActivity ? 'good' : 'steady',
          status: quranHasActivity ? `Blessed recitation ${scope}` : 'Your Khatmah awaits today',
        };
      }
      const headline =
        mushaf.pagesInPeriod > 0
          ? `${ar(mushaf.pagesInPeriod)} ${mushaf.pagesInPeriod === 1 ? 'صفحة' : 'صفحات'} من المصحف`
          : reading.verses > 0
            ? `${ar(reading.verses)} آية مقروءة`
            : `وصلت لصفحة ${ar(mushaf.khatmahPage)} من ٦٠٤`;
      const detail =
        mushaf.khatmahPage > 0
          ? `تقدّم الختمة: صفحة ${ar(mushaf.khatmahPage)} من ٦٠٤${mushaf.activeDays > 1 ? ` · ${ar(mushaf.activeDays)} أيام تلاوة` : ''}`
          : `تلاوة ${scope}`;
      return {
        headline,
        detail,
        ratio: mushaf.khatmahRatio,
        tone: quranHasActivity ? 'good' : 'steady',
        status: quranHasActivity ? `تلاوة مباركة ${scope}` : 'ختمتك بانتظارك اليوم',
      };
    }
    return isEn
      ? {
          headline: 'Awaiting your first recitation',
          detail: 'Read from the Mushaf or start a Hifz plan to see progress immediately',
          tone: 'none',
          status: 'Start with even a single page',
        }
      : {
          headline: 'بانتظار أول تلاوة',
          detail: 'اقرأ من المصحف أو ابدأ خطة حفظ لتظهر هنا فورًا',
          tone: 'none',
          status: 'ابدأ ولو بصفحة واحدة',
        };
  })();

  // ============ بطاقة الصلاة (المعذور بعذر معتبر لا يُخصم من النسبة) ============
  const prayerTone: Tone = prayer.accountable > 0 ? toneOf(prayer.ontime, prayer.accountable) : 'none';
  const prayerStat: Stat =
    prayer.accountable > 0
      ? isEn
        ? {
            headline: `${prayer.ontime} of ${prayer.accountable} on time`,
            detail:
              period === 'today'
                ? prayer.recorded < 5
                  ? `${prayer.recorded} of 5 prayers logged so far${prayer.excused > 0 ? ` · ${prayer.excused} excused` : ''}`
                  : `All 5 daily prayers logged today${prayer.excused > 0 ? ` · ${prayer.excused} excused` : ''}`
                : `${prayer.recorded} total prayers logged ${scope}${prayer.excused > 0 ? ` · ${prayer.excused} excused` : ''}`,
            ratio: ratioOf(prayer.ontime, prayer.accountable),
            tone: prayerTone,
            status:
              prayerTone === 'good'
                ? 'Consistent with prayer times'
                : prayerTone === 'steady'
                  ? 'Very close to full consistency'
                  : 'Room to pray earlier on time',
          }
        : {
            headline: `${ar(prayer.ontime)} من ${ar(prayer.accountable)} في وقتها`,
            detail:
              period === 'today'
                ? prayer.recorded < 5
                  ? `سُجّلت ${ar(prayer.recorded)} من ٥ صلوات حتى الآن${prayer.excused > 0 ? ` · ${ar(prayer.excused)} بعذر` : ''}`
                  : `سُجّلت الصلوات الخمس كاملة اليوم${prayer.excused > 0 ? ` · ${ar(prayer.excused)} بعذر` : ''}`
                : `مجموع المسجل ${ar(prayer.recorded)} صلاة ${scope}${prayer.excused > 0 ? ` · ${ar(prayer.excused)} بعذر` : ''}`,
            ratio: ratioOf(prayer.ontime, prayer.accountable),
            tone: prayerTone,
            status:
              prayerTone === 'good'
                ? 'حافظت على وقت الصلاة'
                : prayerTone === 'steady'
                  ? 'التزام قريب جدًا من التمام'
                  : 'فرصة لتحسين التبكير للصلاة',
          }
      : prayer.excused > 0
        ? isEn
          ? {
              headline: `${prayer.excused} excused ${prayer.excused === 1 ? 'prayer' : 'prayers'}`,
              detail: `Logged ${scope} with a valid excuse`,
              tone: 'none',
              status: 'Valid excuse — no penalty',
            }
          : {
              headline: `${ar(prayer.excused)} ${prayer.excused === 1 ? 'صلاة بعذر معتبر' : 'صلوات بعذر معتبر'}`,
              detail: `سُجّلت ${scope} بعذر شرعي معتبر`,
              tone: 'none',
              status: 'عذر معتبر — لا تقصير',
            }
        : isEn
          ? {
              headline: period === 'today' ? 'No prayers logged today' : 'No prayers logged',
              detail: 'Log your prayers in "My Day with Allah" to see them here',
              tone: 'none',
              status: 'Unlogged does not mean missed',
            }
          : {
              headline: period === 'today' ? 'لم تُسجَّل صلوات اليوم' : 'لا صلوات مسجلة',
              detail: 'سجّل صلواتك من «يومي مع الله» لتنعكس هنا',
              tone: 'none',
              status: 'غير مسجل لا يعني تركًا',
            };

  // ============ بطاقة الأذكار ============
  const adhkarPeriodDays = period === 'today' ? 1 : attendanceStripFor(activeByDomain.adhkar, period, now).elapsedCount;
  const adhkarStat: Stat = (() => {
    if (period === 'today') {
      if (adhkarIn.count > 0) {
        const preview = adhkarIn.categories.slice(0, 2).join(isEn ? ', ' : '، ');
        return isEn
          ? {
              headline: `${adhkarIn.count} Adhkar ${adhkarIn.count === 1 ? 'session' : 'sessions'} today`,
              detail: preview || 'Completed your Adhkar today, Alhamdulillah',
              ratio: 1,
              tone: 'good',
              status: 'Blessed consistency today',
            }
          : {
              headline: `${ar(adhkarIn.count)} ${adhkarIn.count === 1 ? 'ورد أذكار' : 'أوراد أذكار'} اليوم`,
              detail: preview || 'أتممت أذكارك اليوم بحمد الله',
              ratio: 1,
              tone: 'good',
              status: 'حضور مبارك اليوم',
            };
      }
      return isEn
        ? {
            headline: 'Awaiting today’s Adhkar',
            detail: 'Morning & Evening Adhkar are the fortress of your day',
            tone: 'none',
            status: 'No Adhkar logged yet today',
          }
        : {
            headline: 'بانتظار أذكار اليوم',
            detail: 'أذكار الصباح والمساء حصن يومك',
            tone: 'none',
            status: 'لم تُسجَّل أذكار اليوم بعد',
          };
    }
    if (adhkarIn.days.size > 0) {
      const ratio = ratioOf(adhkarIn.days.size, Math.max(1, adhkarPeriodDays));
      const tone: Tone = ratio !== undefined && ratio >= 0.7 ? 'good' : 'steady';
      return isEn
        ? {
            headline: `${adhkarIn.days.size} active ${adhkarIn.days.size === 1 ? 'day' : 'days'} of Adhkar`,
            detail: `${adhkarIn.count} Adhkar session(s) completed ${scope}`,
            ratio,
            tone,
            status: tone === 'good' ? 'Strong consistency in Adhkar' : 'Keep up your daily Adhkar',
          }
        : {
            headline: `${ar(adhkarIn.days.size)} ${adhkarIn.days.size === 1 ? 'يوم التزام' : 'أيام التزام'} بالأذكار`,
            detail: `${ar(adhkarIn.count)} ورد أذكار مكتمل ${scope}`,
            ratio,
            tone,
            status: tone === 'good' ? 'ثبات طيب في الأذكار' : 'استمر في المحافظة عليها',
          };
    }
    return isEn
      ? {
          headline: 'No Adhkar logged',
          detail: `Start Morning or Evening Adhkar to appear ${scope}`,
          tone: 'none',
          status: 'Awaiting your first Adhkar session',
        }
      : {
          headline: 'لا أذكار مسجلة',
          detail: `ابدأ أذكار الصباح أو المساء لتظهر ${scope}`,
          tone: 'none',
          status: 'بانتظار أول ورد أذكار',
        };
  })();

  // ============ بطاقة المهام والأوراد (أجندة + متابعة اليوم + أوراد مؤرّخة) ============
  const taskStat: Stat = (() => {
    if (period === 'today') {
      const totalToday = tasks.todayTotal + tasks.dayItemsTotal + tasks.dailyWirdsTotal;
      const doneToday = tasks.totalCompleted;
      if (totalToday > 0) {
        const tTone = toneOf(doneToday, totalToday);
        const parts: string[] = [];
        if (tasks.todayTotal > 0 || tasks.historicalTasksDone > 0) {
          parts.push(
            isEn
              ? (tasks.todayTotal > 0 ? `Agenda ${tasks.historicalTasksDone}/${tasks.todayTotal}` : `Agenda ${tasks.historicalTasksDone}`)
              : (tasks.todayTotal > 0 ? `الأجندة ${ar(tasks.historicalTasksDone)}/${ar(tasks.todayTotal)}` : `الأجندة ${ar(tasks.historicalTasksDone)}`),
          );
        }
        if (tasks.dayItemsTotal > 0) {
          parts.push(isEn ? `Daily Tracker ${tasks.dayItemsDone}/${tasks.dayItemsTotal}` : `متابعة اليوم ${ar(tasks.dayItemsDone)}/${ar(tasks.dayItemsTotal)}`);
        }
        if (tasks.dailyWirdsTotal > 0 || tasks.historicalWirdsDone > 0) {
          parts.push(
            isEn
              ? (tasks.dailyWirdsTotal > 0 ? `Wirds ${tasks.historicalWirdsDone}/${tasks.dailyWirdsTotal}` : `Wirds ${tasks.historicalWirdsDone}`)
              : (tasks.dailyWirdsTotal > 0 ? `الأوراد ${ar(tasks.historicalWirdsDone)}/${ar(tasks.dailyWirdsTotal)}` : `الأوراد ${ar(tasks.historicalWirdsDone)}`),
          );
        }
        return isEn
          ? {
              headline: doneToday > totalToday ? `${doneToday} completed today` : `${doneToday} of ${totalToday} completed`,
              detail: parts.join(' · '),
              ratio: ratioOf(doneToday, totalToday),
              tone: doneToday > 0 && tTone === 'behind' ? 'steady' : tTone,
              status: tTone === 'good' ? 'Completed today’s tasks & wirds' : doneToday > 0 ? 'Steady progress today' : 'Ready for your first step today',
            }
          : {
              headline: doneToday > totalToday ? `${ar(doneToday)} مكتملة اليوم` : `${ar(doneToday)} من ${ar(totalToday)} مكتملة`,
              detail: parts.join(' · '),
              ratio: ratioOf(doneToday, totalToday),
              tone: doneToday > 0 && tTone === 'behind' ? 'steady' : tTone,
              status: tTone === 'good' ? 'أتممت مهام وأوراد اليوم' : doneToday > 0 ? 'تقدّم مستمر خلال اليوم' : 'بانتظار أول خطوة اليوم',
            };
      }
      if (doneToday > 0) {
        return isEn
          ? {
              headline: `${doneToday} ${doneToday === 1 ? 'item' : 'items'} completed today`,
              detail: 'Completed extra tasks or wirds today',
              tone: 'good',
              status: 'Great progress beyond today’s schedule',
            }
          : {
              headline: `${ar(doneToday)} ${doneToday === 1 ? 'إنجاز مكتمل اليوم' : 'إنجازات مكتملة اليوم'}`,
              detail: 'أنجزت مهامًا أو أورادًا إضافية اليوم',
              tone: 'good',
              status: 'إنجاز طيب خارج الجدول اليومي',
            };
      }
      return isEn
        ? {
            headline: 'No tasks scheduled today',
            detail: 'Add tasks to your Agenda or set up daily Wirds',
            tone: 'none',
            status: 'Light and open day',
          }
        : {
            headline: 'لا مهام مجدولة اليوم',
            detail: 'أضف مهامك في الأجندة أو أورادك اليومية',
            tone: 'none',
            status: 'يومك خفيف ومفتوح',
          };
    }

    if (tasks.totalCompleted > 0) {
      const parts: string[] = [];
      if (tasks.historicalTasksDone > 0) parts.push(isEn ? `${tasks.historicalTasksDone} agenda task(s)` : `${ar(tasks.historicalTasksDone)} مهمة أجندة`);
      if (tasks.dayItemsDone > 0) parts.push(isEn ? `${tasks.dayItemsDone} daily activity(ies)` : `${ar(tasks.dayItemsDone)} نشاط يومي`);
      if (tasks.historicalWirdsDone > 0) parts.push(isEn ? `${tasks.historicalWirdsDone} wird(s)` : `${ar(tasks.historicalWirdsDone)} ورد مكتمل`);
      return isEn
        ? {
            headline: `${tasks.totalCompleted} completed ${tasks.totalCompleted === 1 ? 'item' : 'items'}`,
            detail: parts.join(' · '),
            tone: tasks.activeDays.size >= 3 || tasks.totalCompleted >= 5 ? 'good' : 'steady',
            status: `Active on ${tasks.activeDays.size} ${tasks.activeDays.size === 1 ? 'day' : 'days'} ${scope}`,
          }
        : {
            headline: `${ar(tasks.totalCompleted)} ${tasks.totalCompleted === 1 ? 'إنجاز مكتمل' : 'إنجازًا مكتملًا'}`,
            detail: parts.join(' · '),
            tone: tasks.activeDays.size >= 3 || tasks.totalCompleted >= 5 ? 'good' : 'steady',
            status: `نشط في ${ar(tasks.activeDays.size)} ${tasks.activeDays.size === 1 ? 'يوم' : 'أيام'} ${scope}`,
          };
    }

    return isEn
      ? {
          headline: tasks.liveTotal > 0 ? `${tasks.liveTotal} tasks awaiting completion` : 'No tasks logged',
          detail: 'Every task or wird you complete is recorded with its date automatically',
          tone: 'none',
          status: 'Start with one small task now',
        }
      : {
          headline: tasks.liveTotal > 0 ? `${ar(tasks.liveTotal)} مهام بانتظار الإنجاز` : 'لا مهام مسجلة',
          detail: 'كل مهمة أو ورد تنجزه يُحفظ بتاريخه هنا تلقائيًا',
          tone: 'none',
          status: 'ابدأ بمهمة صغيرة الآن',
        };
  })();

  // ============ بطاقة الأهداف ============
  const goalTone: Tone = goals.planned ? toneOf(goals.done, goals.planned) : 'none';
  const goalStat: Stat = goals.planned
    ? isEn
      ? {
          headline: `${goals.done} of ${goals.planned} steps`,
          detail: `Your goal steps ${scope}`,
          ratio: ratioOf(goals.done, goals.planned),
          tone: goalTone,
          status: goalTone === 'good' ? 'Completed your planned steps' : goalTone === 'steady' ? 'Close to completing your steps' : goals.done > 0 ? 'Real steps on the path' : 'Awaiting your first step',
        }
      : {
          headline: `${ar(goals.done)} من ${ar(goals.planned)} خطوة`,
          detail: `خطوات أهدافك ${scope}`,
          ratio: ratioOf(goals.done, goals.planned),
          tone: goalTone,
          status: goalTone === 'good' ? 'أتممت خطواتك المقررة' : goalTone === 'steady' ? 'قريب من إتمام خطواتك' : goals.done > 0 ? 'خطوات حقيقية على الطريق' : 'بانتظار أول خطوة',
        }
    : isEn
      ? {
          headline: 'No scheduled goal steps',
          detail: 'Set your goals and steps in "The Strong Believer"',
          tone: 'none',
          status: 'Start with one clear goal',
        }
      : {
          headline: 'لا خطوات مجدولة',
          detail: 'حدد أهدافك وخطواتها في «المؤمن القوي»',
          tone: 'none',
          status: 'ابدأ بهدف واحد واضح',
        };

  // ============ بطاقة السنة ============
  const sunnahPlan = sunnah.plans[0];
  const sunnahActiveInPeriod = sunnah.reviewedPassed > 0 || sunnah.routineDays > 0;
  const sunnahStat: Stat =
    sunnahPlan && sunnahPlan.progress.total
      ? isEn
        ? {
            headline: `${sunnahPlan.progress.mastered} of ${sunnahPlan.progress.total} mastered`,
            detail: sunnah.reviewedPassed > 0 ? `${sunnahPlan.plan.title} · ${sunnah.reviewedPassed} review(s) ${scope}` : sunnahPlan.plan.title,
            ratio: sunnahPlan.progress.ratio,
            tone: sunnahActiveInPeriod || sunnahPlan.progress.ratio >= 0.8 ? 'good' : 'steady',
            status: sunnahActiveInPeriod ? 'Blessed consistency with Sunnah' : 'Sunnah Hifz plan in progress',
          }
        : {
            headline: `${ar(sunnahPlan.progress.mastered)} من ${ar(sunnahPlan.progress.total)} راسخة`,
            detail: sunnah.reviewedPassed > 0 ? `${sunnahPlan.plan.title} · ${ar(sunnah.reviewedPassed)} مراجعات ${scope}` : sunnahPlan.plan.title,
            ratio: sunnahPlan.progress.ratio,
            tone: sunnahActiveInPeriod || sunnahPlan.progress.ratio >= 0.8 ? 'good' : 'steady',
            status: sunnahActiveInPeriod ? 'حضور مبارك مع السنة' : 'خطة حفظ السنة جارية',
          }
      : sunnahActiveInPeriod || sunnah.started > 0
        ? isEn
          ? {
              headline: sunnah.reviewedPassed > 0 ? `${sunnah.reviewedPassed} Hadith review(s) ${scope}` : `${sunnah.started} Hadith(s) started`,
              detail: sunnah.mastered > 0 ? `${sunnah.mastered} mastered Hadiths` : 'Keep accompanying the Prophetic Sunnah',
              tone: sunnahActiveInPeriod ? 'good' : 'steady',
              status: sunnahActiveInPeriod ? 'Hadith activity recorded' : 'On the memorization path',
            }
          : {
              headline: sunnah.reviewedPassed > 0 ? `${ar(sunnah.reviewedPassed)} مراجعة حديث ${scope}` : `${ar(sunnah.started)} حديثًا بدأت حفظه`,
              detail: sunnah.mastered > 0 ? `${ar(sunnah.mastered)} أحاديث راسخة` : 'استمر في مرافقة السنة النبوية',
              tone: sunnahActiveInPeriod ? 'good' : 'steady',
              status: sunnahActiveInPeriod ? 'نشاط حديثي مسجل' : 'في مسار الحفظ',
            }
        : isEn
          ? {
              headline: 'Awaiting your first Hadith',
              detail: 'Learn a Hadith or start a memorization plan in the Sunnah section',
              tone: 'none',
              status: 'A small step opens a great door',
            }
          : {
              headline: 'بانتظار أول حديث',
              detail: 'تعلّم حديثًا أو ابدأ خطة من قسم السنة',
              tone: 'none',
              status: 'خطوة يسيرة تفتح لك بابًا عظيمًا',
            };

  const statByCat: Record<Category, Stat> = {
    quran: quranStat,
    prayer: prayerStat,
    adhkar: adhkarStat,
    tasks: taskStat,
    goals: goalStat,
    sunnah: sunnahStat,
  };

  // ============ ملخص الواقع الحقيقي والخطوة الأقرب الآن ============
  const hasRealActivityInPeriod: Record<Category, boolean> = {
    quran: Boolean(quranHasActivity),
    prayer: prayer.recorded > 0,
    adhkar: adhkarIn.count > 0,
    tasks: tasks.totalCompleted > 0,
    goals: goals.done > 0,
    sunnah: sunnahActiveInPeriod,
  };

  const activeDomainEntries = (Object.keys(CAT_META) as Category[]).filter(c => hasRealActivityInPeriod[c]);

  const strongestCategory = useMemo(() => {
    let best: {cat: Category; score: number} | null = null;
    for (const c of activeDomainEntries) {
      const strip = attendanceStripFor(activeByDomain[c], period, now);
      const stat = statByCat[c];
      const periodDays = period === 'today' ? 1 : strip.activeCount;
      const score = periodDays * 2 + (stat.tone === 'good' ? 6 : stat.tone === 'steady' ? 3 : 1) + (stat.ratio ?? 0.5) * 4;
      if (!best || score > best.score) best = {cat: c, score};
    }
    return best?.cat ?? null;
  }, [activeByDomain, activeDomainEntries, period, statByCat, todayStr]);

  const nextAction = useMemo(() => {
    if (todayPrayer.recorded < 5) {
      return {
        hint: isEn
          ? (todayPrayer.recorded === 0 ? 'Start by logging today’s prayers' : `${5 - todayPrayer.recorded} prayer(s) remaining to log today`)
          : (todayPrayer.recorded === 0 ? 'ابدأ بتسجيل صلوات اليوم' : `تبقّى تسجيل ${ar(5 - todayPrayer.recorded)} صلوات اليوم`),
        cta: isEn ? 'Log Today’s Prayers' : 'سجّل صلوات اليوم',
        run: () => onOpenView('day'),
      };
    }
    if (todayAdhkar.count === 0) {
      return {
        hint: isEn ? 'Morning & Evening Adhkar haven’t been logged yet today' : 'أذكار الصباح والمساء لم تُسجَّل اليوم بعد',
        cta: isEn ? 'Open Adhkar' : 'افتح الأذكار',
        run: () => onOpenQuranSection('azkar'),
      };
    }
    if (!activeByDomain.quran.has(todayStr)) {
      return {
        hint: isEn ? 'Set aside a portion for Quran recitation today' : 'اجعل لك نصيبًا من تلاوة القرآن اليوم',
        cta: isEn ? 'Open Noble Mushaf' : 'افتح المصحف الشريف',
        run: () => onOpenQuranSection('mushaf'),
      };
    }
    if (todayTasks.todayTotal > todayTasks.todayDone) {
      return {
        hint: isEn
          ? `You have ${todayTasks.todayTotal - todayTasks.todayDone} task(s) left in today’s Agenda`
          : `لديك ${ar(todayTasks.todayTotal - todayTasks.todayDone)} مهام متبقية لليوم في الأجندة`,
        cta: isEn ? 'Complete Agenda Tasks' : 'أكمل مهام الأجندة',
        run: () => onOpenView('tasks'),
      };
    }
    if (todayRefl.count === 0) {
      return {
        hint: isEn ? 'A quiet moment before the end of your day for self-reflection' : 'لحظة هادئة قبل نهاية يومك لمحاسبة النفس',
        cta: isEn ? 'Write Daily Reflection' : 'دوّن مراجعتك اليومية',
        run: () => onOpenView('reflect'),
      };
    }
    return {
      hint: isEn ? 'Your core daily acts are complete — may Allah grant you steadfastness' : 'حضورك اليوم مكتمل في مجالاتك الأساسية — زادك الله ثباتًا',
      cta: isEn ? 'Hifz & Mastery Mushaf' : 'مصحف الحفظ والإتقان',
      run: () => onOpenQuranSection('hifz'),
    };
  }, [isEn, todayPrayer.recorded, todayAdhkar.count, activeByDomain.quran, todayStr, todayTasks.todayTotal, todayTasks.todayDone, todayRefl.count, onOpenView, onOpenQuranSection]);

  const activeMeta = cat ? CAT_META[cat] : null;
  const activeStat = cat ? statByCat[cat] : null;
  const ActiveIcon = activeMeta?.icon;

  const visibleFeed: ActivityFeedItem[] = showAllFeed ? feed : feed.slice(0, 6);

  const tabs = (
    <div className="ach-toolbar">
      <div className="ach-tabs" role="tablist" aria-label={isEn ? 'Period' : 'الفترة'}>
        {PERIODS.map(p => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={period === p.id}
            className={period === p.id ? 'active' : ''}
            onClick={() => setPeriod(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );

  if (digestMode !== null) {
    return (
      <div className="ach-page" dir={dir} data-ach-view="digest">
        <MonthlyDigestView
          state={state}
          root={root}
          now={now}
          initialMode={digestMode}
          notify={notify}
          onBack={() => setDigestMode(null)}
          onNavigateTarget={target => {
            setDigestMode(null);
            if (target === 'mushaf') onOpenQuranSection('mushaf');
            else onOpenView(target);
          }}
        />
      </div>
    );
  }

  return (
    <div className="ach-page" dir={dir} data-ach-view={cat ?? 'hub'}>
      {!cat ? (
        <header className="ach-hero">
          <div className="ach-hero-top">
            <h1>{isEn ? 'Achievements' : 'الإنجاز'}</h1>
            <span className="ach-range-meta">
              <Calendar size={13} aria-hidden="true" />
              <span>{rangeLabel}</span>
            </span>
          </div>
        </header>
      ) : (
        <header className="ach-head">
          <button type="button" className="ach-back" onClick={() => setCat(null)}>
            <BackArrow size={16} aria-hidden="true" />
            <span>{isEn ? 'All Achievements' : 'كل الإنجاز'}</span>
          </button>
          <div className="ach-head-title">
            {ActiveIcon && (
              <span className="ach-ico ach-ico-lg" data-tone={activeStat?.tone ?? 'none'}>
                <ActiveIcon size={20} aria-hidden="true" />
              </span>
            )}
            <div>
              <h1>{activeMeta?.pageTitle}</h1>
              <span className="ach-head-sub">{scope} · {rangeLabel}</span>
            </div>
          </div>
        </header>
      )}

      {tabs}

      {!cat && (
        <>
          <section className="ach-spotlight" aria-label={isEn ? 'Summary & Next Step' : 'ملخص الواقع والخطوة الأقرب'}>
            <div className="ach-spotlight-copy">
              <p className="ach-spotlight-lead">
                {activeDomainEntries.length > 0 || refl.count > 0 ? (
                  isEn ? (
                    <>
                      Active {scope} in <strong>{activeDomainEntries.length}</strong> of <strong>6</strong> areas
                      {strongestCategory && (
                        <>
                          <span className="ach-sep" aria-hidden="true"> · </span>
                          Most consistent: <strong className="ach-spotlight-accent">{CAT_META[strongestCategory].title}</strong>
                        </>
                      )}
                      {refl.count > 0 && (
                        <>
                          <span className="ach-sep" aria-hidden="true"> · </span>
                          {refl.count} {refl.count === 1 ? 'reflection' : 'reflections'}
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      أنجزت {scope} في <strong>{ar(activeDomainEntries.length)}</strong> من <strong>٦</strong> مجالات
                      {strongestCategory && (
                        <>
                          <span className="ach-sep" aria-hidden="true"> · </span>
                          الأكثر ثباتًا: <strong className="ach-spotlight-accent">{CAT_META[strongestCategory].title}</strong>
                        </>
                      )}
                      {refl.count > 0 && (
                        <>
                          <span className="ach-sep" aria-hidden="true"> · </span>
                          {ar(refl.count)} {refl.count === 1 ? 'مراجعة يومية' : 'مراجعات يومية'}
                        </>
                      )}
                    </>
                  )
                ) : (
                  isEn
                    ? <>Every prayer you log, page you read, or task you complete appears here clearly and honestly.</>
                    : <>كل صلاة تسجّلها أو صفحة تقرؤها أو مهمة تنجزها تنعكس هنا فورًا بصدق ووضوح.</>
                )}
              </p>
              <p className="ach-spotlight-next">
                <span className="ach-spotlight-label">{isEn ? 'Next best step:' : 'الخطوة الأقرب الآن:'}</span>{' '}
                <span>{nextAction.hint}</span>
              </p>
            </div>
            <button type="button" className="ach-btn-primary ach-spotlight-cta" onClick={nextAction.run}>
              <span>{nextAction.cta}</span>
              <ForwardArrow size={15} aria-hidden="true" />
            </button>
          </section>

          <MonthlyDigestBanner
            state={state}
            root={root}
            now={now}
            onOpen={mode => setDigestMode(mode ?? 'monthly')}
          />

          <div className="ach-grid">
            <Card id="quran" icon={BookOpen} title={CAT_META.quran.title} stat={quranStat} days7={days7} activeSet={activeByDomain.quran} todayStr={todayStr} onClick={() => setCat('quran')} />
            <Card id="prayer" icon={HandHeart} title={CAT_META.prayer.title} stat={prayerStat} days7={days7} activeSet={activeByDomain.prayer} todayStr={todayStr} onClick={() => setCat('prayer')} />
            <Card id="adhkar" icon={Flower2} title={CAT_META.adhkar.title} stat={adhkarStat} days7={days7} activeSet={activeByDomain.adhkar} todayStr={todayStr} onClick={() => setCat('adhkar')} />
            <Card id="tasks" icon={ListChecks} title={CAT_META.tasks.title} stat={taskStat} days7={days7} activeSet={activeByDomain.tasks} todayStr={todayStr} onClick={() => setCat('tasks')} />
            <Card id="goals" icon={Target} title={CAT_META.goals.title} stat={goalStat} days7={days7} activeSet={activeByDomain.goals} todayStr={todayStr} onClick={() => setCat('goals')} />
            <Card id="sunnah" icon={ScrollText} title={CAT_META.sunnah.title} stat={sunnahStat} days7={days7} activeSet={activeByDomain.sunnah} todayStr={todayStr} onClick={() => setCat('sunnah')} />
          </div>

          <button
            type="button"
            className="ach-reflect-bar is-compact"
            onClick={() => onOpenView('reflect')}
            aria-label={isEn ? 'Open Self-Reflection & Daily Journal' : 'افتح حاسب نفسك والمراجعة اليومية'}
          >
            <div className="ach-reflect-main">
              <span className="ach-ico" data-tone={refl.count > 0 ? 'good' : 'none'}>
                <NotebookPen size={17} aria-hidden="true" />
              </span>
              <div className="ach-reflect-copy">
                <strong>{isEn ? 'Self-Reflection & Journal' : 'حاسب نفسك والمراجعة'}</strong>
                <span>
                  {isEn
                    ? (refl.count > 0
                        ? `${refl.days.size} ${refl.days.size === 1 ? 'day' : 'days'} · ${refl.count} ${refl.count === 1 ? 'entry' : 'entries'} ${scope}`
                        : `No entry ${scope} yet — tap for a quiet minute`)
                    : (refl.count > 0
                        ? `${ar(refl.days.size)} ${refl.days.size === 1 ? 'يوم' : 'أيام'} · ${ar(refl.count)} ${refl.count === 1 ? 'تدوينة' : 'تدوينات'} ${scope}`
                        : `لم تُدوَّن مراجعة ${scope} بعد — دقيقة صادقة مع نفسك`)}
                </span>
              </div>
            </div>
            <ForwardChev size={17} className="ach-chev" aria-hidden="true" />
          </button>

          <details className="ach-more ach-feed-disclosure">
            <summary>
              <span>{isEn ? `Activity Log (${scope})` : `سجل إنجازاتك (${scope})`}</span>
              <span className="ach-feed-count">
                {feed.length > 0
                  ? (isEn ? `${feed.length}` : ar(feed.length))
                  : (isEn ? 'Empty' : 'لا سجلات')}
              </span>
              <ChevronDown size={15} className="ach-details-chev" aria-hidden="true" />
            </summary>

            <div className="ach-more-body">
              {feed.length > 0 ? (
                <>
                  <ul className="ach-feed-list">
                    {visibleFeed.map(item => {
                      const Icon = DOMAIN_ICON[item.domain];
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="ach-feed-item"
                            onClick={() => {
                              if (item.domain === 'reflect') onOpenView('reflect');
                              else setCat(item.domain);
                            }}
                          >
                            <span className="ach-feed-ico" data-tone="good">
                              <Icon size={16} aria-hidden="true" />
                            </span>
                            <span className="ach-feed-body">
                              <span className="ach-feed-title">{item.title}</span>
                              <span className="ach-feed-meta">
                                <span>{formatRelativeDate(item.date, todayStr, isEn)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.meta}</span>
                              </span>
                            </span>
                            <ForwardChev size={15} className="ach-feed-chev" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {feed.length > 6 && (
                    <button
                      type="button"
                      className="ach-feed-toggle"
                      onClick={() => setShowAllFeed(v => !v)}
                    >
                      <span>
                        {showAllFeed
                          ? (isEn ? 'Show less' : 'عرض أقل')
                          : (isEn ? `Show full log (${feed.length})` : `عرض كل السجل (${ar(feed.length)})`)}
                      </span>
                      <ChevronDown size={15} className={showAllFeed ? 'ach-rot' : ''} aria-hidden="true" />
                    </button>
                  )}
                </>
              ) : (
                <p className="ach-feed-empty-note">
                  {isEn
                    ? `No activity logged ${scope} yet. Any prayer, Quran page, or completed task will appear here automatically.`
                    : `لم يُسجَّل نشاط ${scope} بعد. أي صلاة أو صفحة قرآن أو مهمة منجزة ستظهر هنا تلقائيًا.`}
                </p>
              )}
            </div>
          </details>
        </>
      )}

      {cat && activeStat && (
        <section className="ach-detail-hero" data-tone={activeStat.tone} aria-label={isEn ? 'Period summary' : 'ملخص الفترة'}>
          <div className="ach-detail-hero-main">
            <span className="ach-detail-hero-val">{activeStat.headline}</span>
            <p className="ach-detail-hero-sub">{activeStat.detail}</p>
            <span className="ach-status" data-tone={activeStat.tone}>
              <ToneIcon tone={activeStat.tone} size={14} />
              <span>{activeStat.status}</span>
            </span>
          </div>
          <ProgressRing ratio={activeStat.ratio} tone={activeStat.tone} size={62} />
        </section>
      )}

      {cat === 'quran' && (
        <>
          <Block
            title={isEn ? 'Mushaf Reading & Khatmah Progress' : 'قراءة المصحف وتقدّم الختمة'}
            tone={mushaf.pagesInPeriod > 0 ? 'good' : mushaf.khatmahPage > 0 ? 'steady' : 'none'}
            chip={mushaf.khatmahPage > 0 ? (isEn ? `Page ${mushaf.khatmahPage} of 604` : `صفحة ${ar(mushaf.khatmahPage)} من ٦٠٤`) : undefined}
          >
            <div className="ach-kpi-grid">
              <KpiTile label={isEn ? `Pages read (${scope})` : `صفحات مقروءة ${scope}`} value={num(mushaf.pagesInPeriod)} tone={mushaf.pagesInPeriod > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Highest Khatmah page' : 'أقصى صفحة في الختمة'} value={mushaf.khatmahPage > 0 ? num(mushaf.khatmahPage) : (isEn ? '0' : 'صفر')} />
              <KpiTile label={isEn ? 'Reading sessions' : 'جلسات القراءة'} value={num(reading.sessions)} />
            </div>
            {mushaf.khatmahRatio !== undefined && (
              <Bar ratio={mushaf.khatmahRatio} tone={mushaf.pagesInPeriod > 0 ? 'good' : 'steady'} label={isEn ? 'Khatmah progress' : 'تقدّم الختمة'} />
            )}
            {reading.verses > 0 && <Row k={isEn ? `Ayahs read (${scope})` : `آيات مقروءة ${scope}`} v={num(reading.verses)} />}
            {mushaf.currentPage > 0 && <Row k={isEn ? 'Last page reached' : 'آخر صفحة توقفت عندها'} v={isEn ? `Page ${mushaf.currentPage}` : `صفحة ${ar(mushaf.currentPage)}`} />}
            {reading.truncated && (
              <p className="ach-note">{isEn ? 'The log keeps the latest 500 sessions, so older sessions may not be shown.' : 'السجل يحفظ آخر 500 جلسة فقط، فقد تكون جلسات أقدم غير ظاهرة.'}</p>
            )}
          </Block>

          {win ? (
            <>
              <Block
                title={isEn ? `Hifz Plan Consistency: ${win.plan.title}` : `انتظام خطة الحفظ: ${win.plan.title}`}
                tone={dayTone}
                chip={unsure ? (isEn ? `Logged ${win.doneVerses} ayahs` : `المسجل ${ar(win.doneVerses)} آية`) : (isEn ? `Days: ${TONE_WORD[dayTone]}` : `الأيام: ${TONE_WORD[dayTone]}`)}
              >
                <div className="ach-strip" data-period={period === 'today' ? 'week' : period} role="list">
                  {win.days.map(d => {
                    const wd = (isEn ? weekdayFmtEn : weekdayFmt).format(new Date(`${d.date}T12:00:00`));
                    const dn = isEn ? String(Number(d.date.slice(8))) : dayNum(d.date);
                    const stripPeriod = period === 'today' ? 'week' : period;
                    return (
                      <span
                        key={d.date}
                        role="listitem"
                        className="ach-day"
                        data-kind={d.kind}
                        data-sched={d.sched ? '1' : '0'}
                        title={`${d.date} · ${DAY_LABEL[d.kind]}`}
                        aria-label={`${wd} ${dn}: ${DAY_LABEL[d.kind]}`}
                      >
                        {stripPeriod === 'week' ? (
                          <>
                            <span className="ach-day-wd">{wd}</span>
                            <span className="ach-day-num">{dn}</span>
                          </>
                        ) : stripPeriod === 'month' ? (
                          <span className="ach-day-num">{dn}</span>
                        ) : (
                          <span className="sr-only">{dn}</span>
                        )}
                      </span>
                    );
                  })}
                </div>
                <p className="ach-legend">
                  <span><i data-kind="done" />{isEn ? 'Completed' : 'أُنجز'}</span>
                  <span><i data-kind="partial" />{isEn ? 'Partial' : 'جزئي'}</span>
                  {win.noRecord > 0 && <span><i data-kind="missed" />{isEn ? 'No record' : 'لا سجل'}</span>}
                  <span><i data-kind="off" />{isEn ? 'Rest day' : 'لا مقرر'}</span>
                </p>
                <Row k={isEn ? 'Fully completed days' : 'أيام منجزة كاملة'} v={isEn ? `${win.full} of ${win.assigned} assigned days` : `${ar(win.full)} من ${ar(win.assigned)} أيام مقررة`} />
              </Block>

              <Block
                title={isEn ? `Hifz Progress (${period === 'today' ? 'this week' : scope})` : `تقدّم الحفظ (${period === 'today' ? 'هذا الأسبوع' : scope})`}
                tone={verseTone}
                chip={unsure ? (isEn ? `Logged: ${win.doneVerses} of ${win.plannedVerses}` : `المسجل: ${ar(win.doneVerses)} من ${ar(win.plannedVerses)}`) : (isEn ? `Ayahs: ${TONE_WORD[verseTone]}` : `الآيات: ${TONE_WORD[verseTone]}`)}
              >
                <div className="ach-kpi-grid">
                  <KpiTile label={isEn ? 'Planned so far' : 'المقرر حتى اليوم'} value={num(win.plannedVerses)} />
                  <KpiTile label={isEn ? 'Completed in plan' : 'المنجز ضمن الخطة'} value={num(win.doneVerses)} tone={verseTone} />
                  <KpiTile label={isEn ? 'Remaining to catch up' : 'المتبقي للّحاق'} value={num(Math.max(0, win.plannedVerses - win.doneVerses))} />
                </div>
                <Bar ratio={ratioOf(win.doneVerses, win.plannedVerses)} tone={verseTone} label={isEn ? 'Completed vs Planned' : 'المنجز مقابل المقرر'} />
              </Block>

              <details className="ach-help">
                <summary>
                  <HelpCircle size={15} aria-hidden="true" />
                  <span>{isEn ? 'How are Hifz plan numbers calculated?' : 'كيف تُحسب أرقام خطة الحفظ؟'}</span>
                  <ChevronDown size={15} className="ach-details-chev" aria-hidden="true" />
                </summary>
                <p>{isEn ? 'A completed day means reaching your new memorization target for that day. Rest days are not counted against your target.' : 'اليوم المنجز يعني بلوغ ورد الحفظ الجديد لذلك اليوم. أيام الراحة لا تُحسب ضمن المقرر.'}</p>
              </details>
            </>
          ) : (
            <>
              <PresenceBlock title={isEn ? 'Your Active Quran Days' : 'أيام حضورك مع القرآن'} activeDays={activeByDomain.quran} period={period} now={now} />
              {bilSum && bilSum.total > 0 && (
                <Block title={isEn ? 'Active Hifz Plan' : 'خطة الحفظ النشطة'} tone={bilSum.stepsLogged > 0 ? 'good' : 'steady'}>
                  <Row k={isEn ? 'Completed assignments' : 'المقررات المنجزة'} v={isEn ? `${bilSum.done} of ${bilSum.total}` : `${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`} />
                  <Bar ratio={bilSum.done / bilSum.total} tone={bilSum.stepsLogged > 0 ? 'good' : 'steady'} label={isEn ? 'Plan progress' : 'تقدم الخطة'} />
                  <Row k={isEn ? `Active days (${scope})` : `أيام الإنجاز ${scope}`} v={num(bilSum.daysLogged)} />
                  <Row k={isEn ? `Assignments done (${scope})` : `مقررات منجزة ${scope}`} v={num(bilSum.stepsLogged)} />
                </Block>
              )}
            </>
          )}

          <Block title={isEn ? 'Overall Hifz Journey' : 'مسار الحفظ الكلي'}>
            <div className="ach-kpi-grid">
              <KpiTile label={isEn ? 'Ayahs started' : 'آيات بدأت حفظها'} value={num(cover.started)} />
              <KpiTile label={isEn ? 'Mastered ayahs' : 'آيات راسخة'} value={num(cover.mastered)} tone={cover.mastered > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Need review' : 'تحتاج تثبيتًا'} value={num(cover.weak)} tone={cover.weak > 0 ? 'steady' : 'none'} />
            </div>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('mushaf')}>
              <span>{isEn ? 'Open Noble Mushaf' : 'افتح المصحف الشريف'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenQuranSection('hifz')}>
              <span>{isEn ? 'Hifz & Mastery' : 'الحفظ والإتقان'}</span>
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenQuranSection('routine')}>
              <span>{isEn ? 'My Daily Wird' : 'وردي اليومي'}</span>
            </button>
          </div>

          <details className="ach-more">
            <summary>
              <span>{isEn ? 'Logs, Reflections & Reviews' : 'السجلات والتأملات والمراجعات'}</span>
              <ChevronDown size={16} className="ach-details-chev" aria-hidden="true" />
            </summary>
            <div className="ach-more-body">
              {asset ? (
                <QuranProgress asset={asset} state={q} onState={onQuran} notify={notify} />
              ) : (
                <p className="ach-note">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>
              )}
            </div>
          </details>
        </>
      )}

      {cat === 'prayer' && (
        <>
          <PresenceBlock title={isEn ? 'Your Prayer Logging Days' : 'أيام حضورك وتسجيل الصلاة'} activeDays={activeByDomain.prayer} period={period} now={now} />

          <Block
            title={isEn ? `Logged Prayers (${scope})` : `الصلوات المسجلة ${scope}`}
            tone={prayerTone}
            chip={
              prayer.recorded
                ? prayer.accountable === 0 && prayer.excused > 0
                  ? (isEn ? 'Valid excuse — no penalty' : 'عذر معتبر — لا تقصير')
                  : (isEn ? STATUS_EN[prayerTone] : statusOf(prayerTone).replace('المقرر', 'المسجل'))
                : undefined
            }
          >
            {prayer.recorded > 0 && (
              <div className="ach-prayer-bar" aria-label={isEn ? 'Logged prayers breakdown' : 'توزيع الصلوات المسجلة'}>
                {prayer.ontime > 0 && (
                  <span className="ach-pb-seg" data-seg="ontime" style={{width: `${(prayer.ontime / prayer.recorded) * 100}%`}} title={isEn ? `On time: ${prayer.ontime}` : `في وقتها: ${ar(prayer.ontime)}`} />
                )}
                {prayer.late > 0 && (
                  <span className="ach-pb-seg" data-seg="late" style={{width: `${(prayer.late / prayer.recorded) * 100}%`}} title={isEn ? `Delayed: ${prayer.late}` : `متأخرة: ${ar(prayer.late)}`} />
                )}
                {prayer.excused > 0 && (
                  <span className="ach-pb-seg" data-seg="excused" style={{width: `${(prayer.excused / prayer.recorded) * 100}%`}} title={isEn ? `Excused: ${prayer.excused}` : `عذر معتبر: ${ar(prayer.excused)}`} />
                )}
                {prayer.missed > 0 && (
                  <span className="ach-pb-seg" data-seg="missed" style={{width: `${(prayer.missed / prayer.recorded) * 100}%`}} title={isEn ? `Missed: ${prayer.missed}` : `لم تُؤدَّ: ${ar(prayer.missed)}`} />
                )}
              </div>
            )}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label={isEn ? 'On time' : 'في وقتها'} value={num(prayer.ontime)} tone={prayer.ontime > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Delayed' : 'متأخرة'} value={num(prayer.late)} tone={prayer.late > 0 ? 'steady' : 'none'} />
              <KpiTile label={isEn ? 'Valid excuse' : 'عذر معتبر'} value={num(prayer.excused)} />
              <KpiTile label={isEn ? 'Missed' : 'لم تُؤدَّ'} value={num(prayer.missed)} tone={prayer.missed > 0 ? 'behind' : 'none'} />
            </div>
            <Row k={isEn ? 'Not logged yet' : 'صلوات لم تُسجَّل بعد'} v={num(prayer.unknown)} />
            <p className="ach-note">{isEn ? 'Unlogged prayers are marked "unrecorded" and never counted as missed.' : 'عدم التسجيل يُحسب «غير مسجل» ولا يُعدّ تركًا للصلاة.'}</p>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('day')}>
              <span>{isEn ? 'Open My Day with Allah' : 'افتح يومي مع الله'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'adhkar' && (
        <>
          <PresenceBlock title={isEn ? 'Your Active Adhkar Days' : 'أيام حضورك في الأذكار'} activeDays={activeByDomain.adhkar} period={period} now={now} />

          <Block title={isEn ? `Completed Adhkar (${scope})` : `أوراد الأذكار المكتملة ${scope}`} tone={adhkarIn.count > 0 ? 'good' : 'none'}>
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label={isEn ? 'Active days' : 'أيام الالتزام'} value={num(adhkarIn.days.size)} tone={adhkarIn.days.size > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Completed sessions' : 'أوراد مكتملة'} value={num(adhkarIn.count)} tone={adhkarIn.count > 0 ? 'good' : 'none'} />
            </div>
            {adhkarIn.categories.length > 0 ? (
              <Row k={isEn ? 'Completed Adhkar sets' : 'الأذكار التي أتممتها'} v={adhkarIn.categories.join(' · ')} />
            ) : (
              <p className="ach-note">{isEn ? 'Completing any Adhkar section (Morning, Evening, After Prayer…) logs your day here automatically.' : 'عند إتمام أي قسم من الأذكار (الصباح، المساء، بعد الصلاة...) يُسجَّل يومك هنا تلقائيًا.'}</p>
            )}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('azkar')}>
              <span>{isEn ? 'Open Adhkar' : 'افتح الأذكار'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'tasks' && (
        <>
          <PresenceBlock title={isEn ? 'Active Tasks & Wirds Days' : 'أيام إنجاز المهام والأوراد'} activeDays={activeByDomain.tasks} period={period} now={now} />

          <Block title={isEn ? `Agenda & Daily Tracking (${scope})` : `الأجندة ومتابعة اليوم (${scope})`} tone={tasks.totalCompleted > 0 ? 'good' : 'none'}>
            <div className="ach-kpi-grid">
              <KpiTile label={isEn ? 'Agenda tasks' : 'مهام الأجندة'} value={num(tasks.historicalTasksDone)} tone={tasks.historicalTasksDone > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Daily tracker' : 'متابعة اليوم'} value={num(tasks.dayItemsDone)} tone={tasks.dayItemsDone > 0 ? 'good' : 'none'} />
              <KpiTile label={isEn ? 'Completed wirds' : 'أوراد مكتملة'} value={num(tasks.historicalWirdsDone)} tone={tasks.historicalWirdsDone > 0 ? 'good' : 'none'} />
            </div>
            {(period === 'today' ? tasks.todayTotal : tasks.liveTotal) > 0 && (
              <>
                <Row
                  k={isEn ? (period === 'today' ? 'Today’s Agenda tasks' : 'Current Agenda') : (period === 'today' ? 'مهام اليوم في الأجندة' : 'الأجندة الحالية')}
                  v={
                    isEn
                      ? (period === 'today' ? `${tasks.todayDone} of ${tasks.todayTotal} tasks` : `${tasks.liveDone} of ${tasks.liveTotal} tasks`)
                      : (period === 'today' ? `${ar(tasks.todayDone)} من ${ar(tasks.todayTotal)} مهمة` : `${ar(tasks.liveDone)} من ${ar(tasks.liveTotal)} مهمة`)
                  }
                />
                <Bar
                  ratio={ratioOf(period === 'today' ? tasks.todayDone : tasks.liveDone, period === 'today' ? tasks.todayTotal : tasks.liveTotal)}
                  tone={toneOf(period === 'today' ? tasks.todayDone : tasks.liveDone, period === 'today' ? tasks.todayTotal : tasks.liveTotal)}
                  label={isEn ? (period === 'today' ? 'Today’s Agenda tasks' : 'Current Agenda tasks') : (period === 'today' ? 'مهام اليوم في الأجندة' : 'مهام الأجندة الحالية')}
                />
              </>
            )}
            {tasks.dayItemsTotal > 0 && (
              <Row
                k={isEn ? `Daily tracker activities (${scope})` : `أنشطة متابعة اليوم ${scope}`}
                v={isEn ? `${tasks.dayItemsDone} of ${tasks.dayItemsTotal}` : `${ar(tasks.dayItemsDone)} من ${ar(tasks.dayItemsTotal)} نشاط`}
              />
            )}
          </Block>

          <Block title={isEn ? (period === 'today' ? 'Daily Wirds' : 'Active Wirds') : (period === 'today' ? 'الأوراد اليومية' : 'الأوراد الحالية')}>
            <Row
              k={isEn ? (period === 'today' ? 'Today’s completed Wirds' : 'Currently completed Wirds') : (period === 'today' ? 'أوراد اليوم المكتملة' : 'أوراد مكتملة الآن')}
              v={
                isEn
                  ? (period === 'today' ? `${tasks.dailyWirdsComplete} of ${tasks.dailyWirdsTotal}` : `${tasks.liveWirdsComplete} of ${tasks.liveWirdsTotal}`)
                  : (period === 'today' ? `${ar(tasks.dailyWirdsComplete)} من ${ar(tasks.dailyWirdsTotal)}` : `${ar(tasks.liveWirdsComplete)} من ${ar(tasks.liveWirdsTotal)}`)
              }
            />
            {(period === 'today' ? tasks.dailyWirdsTotal : tasks.liveWirdsTotal) > 0 && (
              <Bar
                ratio={ratioOf(
                  period === 'today' ? tasks.dailyWirdsComplete : tasks.liveWirdsComplete,
                  period === 'today' ? tasks.dailyWirdsTotal : tasks.liveWirdsTotal,
                )}
                tone={toneOf(
                  period === 'today' ? tasks.dailyWirdsComplete : tasks.liveWirdsComplete,
                  period === 'today' ? tasks.dailyWirdsTotal : tasks.liveWirdsTotal,
                )}
                label={isEn ? 'Wirds' : 'الأوراد'}
              />
            )}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('tasks')}>
              <span>{isEn ? 'Open Agenda' : 'افتح الأجندة'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('day')}>
              <span>{isEn ? 'Track Today' : 'متابعة اليوم'}</span>
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('wird')}>
              <span>{isEn ? 'Wirds' : 'الأوراد'}</span>
            </button>
          </div>
        </>
      )}

      {cat === 'goals' && (
        <>
          <PresenceBlock title={isEn ? 'Your Active Goals Days' : 'أيام حضورك في الأهداف'} activeDays={activeByDomain.goals} period={period} now={now} />

          <Block title={isEn ? `Goal Steps (${scope})` : `خطوات الأهداف ${scope}`} tone={goalTone} chip={goals.planned ? (isEn ? STATUS_EN[goalTone] : statusOf(goalTone)) : undefined}>
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label={isEn ? 'Completed steps' : 'الخطوات المنجزة'} value={num(goals.done)} tone={goalTone} />
              <KpiTile label={isEn ? 'Planned steps' : 'الخطوات المقررة'} value={num(goals.planned)} />
            </div>
            <Bar ratio={ratioOf(goals.done, goals.planned)} tone={goalTone} label={isEn ? 'Goal steps' : 'خطوات الأهداف'} />
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('goals')}>
              <span>{isEn ? 'Open The Strong Believer' : 'افتح المؤمن القوي وسجله'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'sunnah' && (
        <>
          <PresenceBlock title={isEn ? 'Your Active Sunnah Days' : 'أيام حضورك مع السنة'} activeDays={activeByDomain.sunnah} period={period} now={now} />

          <Block title={isEn ? 'Memorization & Mastery' : 'الحفظ والرسوخ'}>
            {sunnah.plans.map(p => (
              <div key={p.plan.id} className="ach-sub-progress">
                <Row k={p.plan.title} v={isEn ? `${p.progress.mastered} of ${p.progress.total} mastered` : `${ar(p.progress.mastered)} من ${ar(p.progress.total)} راسخة`} />
                <Bar ratio={p.progress.ratio} tone={p.progress.ratio >= 0.8 ? 'good' : 'steady'} label={p.plan.title} />
              </div>
            ))}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label={isEn ? 'Hadiths started' : 'أحاديث بدأت حفظها'} value={num(sunnah.started)} />
              <KpiTile label={isEn ? 'Mastered Hadiths' : 'أحاديث راسخة'} value={num(sunnah.mastered)} tone={sunnah.mastered > 0 ? 'good' : 'none'} />
            </div>
          </Block>

          <Block title={isEn ? `Activity (${scope})` : `النشاط ${scope}`}>
            <Row k={isEn ? 'Passed reviews' : 'مراجعات ناجحة'} v={num(sunnah.reviewedPassed)} />
            <Row k={isEn ? 'Hadith Wird days' : 'أيام ورد الحديث'} v={num(sunnah.routineDays)} />
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('sunnah')}>
              <span>{isEn ? 'Open Sunnah Memorization' : 'افتح حفظ السنة'}</span>
              <ForwardArrow size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
