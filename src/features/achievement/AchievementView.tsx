import {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  Flower2,
  HandHeart,
  HelpCircle,
  ListChecks,
  MinusCircle,
  NotebookPen,
  ScrollText,
  Target,
} from 'lucide-react';
import '../../achievement/achievement.css';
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
  type PresenceCell,
  type Stat,
  type Tone,
} from '../../achievement/selectors';

type Category = 'quran' | 'sunnah' | 'goals' | 'adhkar' | 'prayer' | 'tasks';
type Props = {
  state: State;
  onQuran: (next: QuranLearningState) => void;
  notify: (text: string) => void;
  onOpenQuranSection: (section: 'mushaf' | 'hifz' | 'sunnah' | 'azkar' | 'routine') => void;
  onOpenView: (view: 'goals' | 'day' | 'wird' | 'tasks' | 'reflect') => void;
};

const ar = (n: number) => n.toLocaleString('ar-EG-u-nu-latn');
const PERIODS: {id: PeriodId; label: string; scope: string}[] = [
  {id: 'today', label: 'اليوم', scope: 'اليوم'},
  {id: 'week', label: 'الأسبوع', scope: 'هذا الأسبوع'},
  {id: 'month', label: 'الشهر', scope: 'هذا الشهر'},
  {id: 'year', label: 'السنة', scope: 'هذه السنة'},
];
const DAY_LABEL: Record<DayKind, string> = {
  done: 'أُنجز',
  partial: 'جزئي',
  missed: 'لا سجل على هذا الجهاز',
  pending: 'لم يُسجَّل بعد اليوم',
  off: 'لا مقرر',
  unknown: 'غير معروف',
  future: 'قادم',
};
const PRESENCE_LABEL: Record<PresenceCell['state'], string> = {
  done: 'يوم حضور وإنجاز',
  empty: 'لم يُسجَّل نشاط',
  today: 'اليوم — لم يُسجَّل بعد',
  future: 'قادم',
};
const weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'short'});
const fullDayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'});
const shortDayMonthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});
const monthYearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {month: 'long', year: 'numeric'});
const yearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {year: 'numeric'});
const RANK: Record<Tone, number> = {behind: 0, steady: 1, good: 2, none: 3};
const worse = (a: Tone, b: Tone): Tone => (RANK[a] <= RANK[b] ? a : b);
const TONE_WORD: Record<Tone, string> = {good: 'بلغ المقرر', steady: 'قريب', behind: 'يحتاج لحاقًا', none: 'بداية هادئة'};
const dayNum = (key: string) => ar(Number(key.slice(8)));

const CAT_META: Record<Category, {title: string; pageTitle: string; icon: typeof BookOpen}> = {
  quran: {title: 'القرآن', pageTitle: 'إنجاز القرآن', icon: BookOpen},
  prayer: {title: 'الصلاة', pageTitle: 'إنجاز الصلاة', icon: HandHeart},
  adhkar: {title: 'الأذكار', pageTitle: 'إنجاز الأذكار', icon: Flower2},
  tasks: {title: 'المهام والأوراد', pageTitle: 'المهام والأوراد', icon: ListChecks},
  goals: {title: 'الأهداف', pageTitle: 'إنجاز الأهداف', icon: Target},
  sunnah: {title: 'السنة', pageTitle: 'إنجاز السنة', icon: ScrollText},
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

function formatPeriodRangeLabel(period: PeriodId, range: {start: string; end: string}): string {
  const startDate = new Date(`${range.start}T12:00:00`);
  const endDate = new Date(`${range.end}T12:00:00`);
  if (period === 'today') return fullDayFmt.format(startDate);
  if (period === 'week') return `${shortDayMonthFmt.format(startDate)} — ${shortDayMonthFmt.format(endDate)}`;
  if (period === 'month') return monthYearFmt.format(startDate);
  return `سنة ${yearFmt.format(startDate)}`;
}

function formatRelativeDate(date: string, todayStr: string): string {
  if (date === todayStr) return 'اليوم';
  if (date === addDaysKey(todayStr, -1)) return 'أمس';
  return shortDayMonthFmt.format(new Date(`${date}T12:00:00`));
}

function ToneIcon({tone, size = 14}: {tone: Tone; size?: number}) {
  if (tone === 'good') return <CheckCircle2 size={size} aria-hidden="true" />;
  if (tone === 'steady') return <Clock size={size} aria-hidden="true" />;
  if (tone === 'behind') return <AlertCircle size={size} aria-hidden="true" />;
  return <MinusCircle size={size} aria-hidden="true" />;
}

function ProgressRing({ratio, tone, size = 46}: {ratio?: number; tone: Tone; size?: number}) {
  if (ratio === undefined) return null;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <span className="ach-ring" data-tone={tone} style={{width: size, height: size}} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ach-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="ach-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="ach-ring-val">{ar(pct)}٪</span>
    </span>
  );
}

function Bar({ratio, tone, label}: {ratio?: number; tone: Tone; label: string}) {
  if (ratio === undefined) return null;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  return (
    <div
      className="ach-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      data-tone={tone}
    >
      <i style={{width: `${pct}%`}} />
    </div>
  );
}

function MiniPresenceStrip({days, activeSet, todayStr}: {days: string[]; activeSet: Set<string>; todayStr: string}) {
  const count = days.filter(d => activeSet.has(d)).length;
  return (
    <span className="ach-mini-presence" aria-label={`حضرت ${ar(count)} من ${ar(days.length)} أيام في آخر أسبوع`}>
      <span className="ach-mini-bars" aria-hidden="true">
        {days.map(d => {
          const active = activeSet.has(d);
          const isToday = d === todayStr;
          return (
            <i
              key={d}
              className="ach-mini-bar"
              data-active={active ? '1' : '0'}
              data-today={isToday ? '1' : '0'}
              title={`${shortDayMonthFmt.format(new Date(`${d}T12:00:00`))} · ${active ? 'حضور' : 'بلا تسجيل'}`}
            />
          );
        })}
      </span>
      <span className="ach-mini-caption">
        {count > 0 ? `حضرت ${ar(count)} من ٧ أيام` : 'آخر ٧ أيام'}
      </span>
    </span>
  );
}

function PresenceBlock({
  title,
  activeDays,
  period,
  now,
}: {
  title: string;
  activeDays: Set<string>;
  period: PeriodId;
  now: Date;
}) {
  const strip = attendanceStripFor(activeDays, period, now);
  const stripPeriod = period === 'today' ? 'week' : period;
  const tone: Tone = strip.activeCount === 0 ? 'none' : strip.elapsedCount > 0 && strip.activeCount / strip.elapsedCount >= 0.7 ? 'good' : 'steady';
  const chipLabel =
    period === 'today'
      ? `آخر ٧ أيام: ${ar(strip.activeCount)} من ٧`
      : `أيام الحضور: ${ar(strip.activeCount)} من ${ar(strip.elapsedCount)}`;

  return (
    <Block title={title} tone={tone} chip={chipLabel}>
      <div className="ach-strip" data-period={stripPeriod} role="list">
        {strip.cells.map(c => {
          const wd = weekdayFmt.format(new Date(`${c.date}T12:00:00`));
          const dn = dayNum(c.date);
          const kind: DayKind = c.state === 'done' ? 'done' : c.state === 'today' ? 'pending' : c.state === 'future' ? 'future' : 'missed';
          return (
            <span
              key={c.date}
              role="listitem"
              className="ach-day"
              data-kind={kind}
              title={`${c.date} · ${PRESENCE_LABEL[c.state]}`}
              aria-label={`${wd} ${dn}: ${PRESENCE_LABEL[c.state]}`}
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
        <span><i data-kind="done" />يوم حضور</span>
        <span><i data-kind="missed" />بلا تسجيل</span>
      </p>
    </Block>
  );
}

function Card({
  icon: Icon,
  title,
  stat,
  days7,
  activeSet,
  todayStr,
  onClick,
  id,
}: {
  icon: typeof BookOpen;
  title: string;
  stat: Stat;
  days7: string[];
  activeSet: Set<string>;
  todayStr: string;
  onClick: () => void;
  id: Category;
}) {
  return (
    <button type="button" className="ach-card" data-tone={stat.tone} data-ach-card={id} onClick={onClick}>
      <span className="ach-card-head">
        <span className="ach-ico">
          <Icon size={18} aria-hidden="true" />
        </span>
        <strong className="ach-card-title">{title}</strong>
        <ChevronLeft size={16} className="ach-chev" aria-hidden="true" />
      </span>

      <span className="ach-card-body">
        <span className="ach-card-copy">
          <span className="ach-headline">{stat.headline}</span>
          <span className="ach-detail">{stat.detail}</span>
        </span>
        <ProgressRing ratio={stat.ratio} tone={stat.tone} />
      </span>

      <Bar ratio={stat.ratio} tone={stat.tone} label={`${title}: ${stat.detail}`} />

      <span className="ach-card-foot">
        <span className="ach-status" data-tone={stat.tone}>
          <ToneIcon tone={stat.tone} size={13} />
          <span>{stat.status}</span>
        </span>
        <MiniPresenceStrip days={days7} activeSet={activeSet} todayStr={todayStr} />
      </span>
    </button>
  );
}

function Block({
  title,
  children,
  tone,
  chip,
}: {
  title: string;
  children: React.ReactNode;
  tone?: Tone;
  chip?: string;
}) {
  const resolvedTone = tone ?? 'none';
  return (
    <section className="ach-block" data-tone={resolvedTone}>
      <header className="ach-block-head">
        <h3>{title}</h3>
        {chip && (
          <span className="ach-chip" data-tone={resolvedTone}>
            <ToneIcon tone={resolvedTone} size={13} />
            <span>{chip}</span>
          </span>
        )}
      </header>
      <div className="ach-block-body">{children}</div>
    </section>
  );
}

const Row = ({k, v, emphasis}: {k: string; v: string; emphasis?: Tone}) => (
  <div className="ach-row" data-emphasis={emphasis}>
    <span>{k}</span>
    <b>{v === '٠' || v === '0' ? 'صفر' : v}</b>
  </div>
);

function KpiTile({label, value, tone}: {label: string; value: string; tone?: Tone}) {
  return (
    <div className="ach-kpi-tile" data-tone={tone ?? 'none'}>
      <strong>{value === '٠' || value === '0' ? 'صفر' : value}</strong>
      <span>{label}</span>
    </div>
  );
}

export default function AchievementView({state, onQuran, notify, onOpenQuranSection, onOpenView}: Props) {
  const [period, setPeriod] = useState<PeriodId>('today');
  const [cat, setCat] = useState<Category | null>(null);
  const [asset, setAsset] = useState<QuranAsset | null>(null);
  const [tick, setTick] = useState(0);
  const [showAllFeed, setShowAllFeed] = useState(false);

  useBackHandler(() => setCat(null), cat !== null);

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
  const rangeLabel = useMemo(() => formatPeriodRangeLabel(period, range), [period, range.start, range.end]);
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
        return {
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
      return {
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
      return {
        headline: `${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`,
        detail: doneInPeriod > 0 ? `أنجزت ${ar(doneInPeriod)} ${doneInPeriod === 1 ? 'مقررًا' : 'مقررات'} ${scope}` : mushaf.pagesInPeriod > 0 ? `تلاوة ${ar(mushaf.pagesInPeriod)} صفحة ${scope}` : 'تقدّم خطة الحفظ النشطة',
        ratio,
        tone: doneInPeriod > 0 || mushaf.pagesInPeriod > 0 ? 'good' : 'steady',
        status: doneInPeriod > 0 ? 'حضور نشط في خطة الحفظ' : 'خطة الحفظ جارية',
      };
    }
    if (mushaf.pagesInPeriod > 0 || reading.verses > 0 || mushaf.khatmahPage > 1) {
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
    return {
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
      ? {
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
        ? {
            headline: `${ar(prayer.excused)} ${prayer.excused === 1 ? 'صلاة بعذر معتبر' : 'صلوات بعذر معتبر'}`,
            detail: `سُجّلت ${scope} بعذر شرعي معتبر`,
            tone: 'none',
            status: 'عذر معتبر — لا تقصير',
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
        const preview = adhkarIn.categories.slice(0, 2).join('، ');
        return {
          headline: `${ar(adhkarIn.count)} ${adhkarIn.count === 1 ? 'ورد أذكار' : 'أوراد أذكار'} اليوم`,
          detail: preview || 'أتممت أذكارك اليوم بحمد الله',
          ratio: 1,
          tone: 'good',
          status: 'حضور مبارك اليوم',
        };
      }
      return {
        headline: 'بانتظار أذكار اليوم',
        detail: 'أذكار الصباح والمساء حصن يومك',
        tone: 'none',
        status: 'لم تُسجَّل أذكار اليوم بعد',
      };
    }
    if (adhkarIn.days.size > 0) {
      const ratio = ratioOf(adhkarIn.days.size, Math.max(1, adhkarPeriodDays));
      const tone: Tone = ratio !== undefined && ratio >= 0.7 ? 'good' : 'steady';
      return {
        headline: `${ar(adhkarIn.days.size)} ${adhkarIn.days.size === 1 ? 'يوم التزام' : 'أيام التزام'} بالأذكار`,
        detail: `${ar(adhkarIn.count)} ورد أذكار مكتمل ${scope}`,
        ratio,
        tone,
        status: tone === 'good' ? 'ثبات طيب في الأذكار' : 'استمر في المحافظة عليها',
      };
    }
    return {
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
            tasks.todayTotal > 0
              ? `الأجندة ${ar(tasks.historicalTasksDone)}/${ar(tasks.todayTotal)}`
              : `الأجندة ${ar(tasks.historicalTasksDone)}`,
          );
        }
        if (tasks.dayItemsTotal > 0) parts.push(`متابعة اليوم ${ar(tasks.dayItemsDone)}/${ar(tasks.dayItemsTotal)}`);
        if (tasks.dailyWirdsTotal > 0 || tasks.historicalWirdsDone > 0) {
          parts.push(
            tasks.dailyWirdsTotal > 0
              ? `الأوراد ${ar(tasks.historicalWirdsDone)}/${ar(tasks.dailyWirdsTotal)}`
              : `الأوراد ${ar(tasks.historicalWirdsDone)}`,
          );
        }
        return {
          headline: doneToday > totalToday ? `${ar(doneToday)} مكتملة اليوم` : `${ar(doneToday)} من ${ar(totalToday)} مكتملة`,
          detail: parts.join(' · '),
          ratio: ratioOf(doneToday, totalToday),
          tone: doneToday > 0 && tTone === 'behind' ? 'steady' : tTone,
          status: tTone === 'good' ? 'أتممت مهام وأوراد اليوم' : doneToday > 0 ? 'تقدّم مستمر خلال اليوم' : 'بانتظار أول خطوة اليوم',
        };
      }
      if (doneToday > 0) {
        return {
          headline: `${ar(doneToday)} ${doneToday === 1 ? 'إنجاز مكتمل اليوم' : 'إنجازات مكتملة اليوم'}`,
          detail: 'أنجزت مهامًا أو أورادًا إضافية اليوم',
          tone: 'good',
          status: 'إنجاز طيب خارج الجدول اليومي',
        };
      }
      return {
        headline: 'لا مهام مجدولة اليوم',
        detail: 'أضف مهامك في الأجندة أو أورادك اليومية',
        tone: 'none',
        status: 'يومك خفيف ومفتوح',
      };
    }

    if (tasks.totalCompleted > 0) {
      const parts: string[] = [];
      if (tasks.historicalTasksDone > 0) parts.push(`${ar(tasks.historicalTasksDone)} مهمة أجندة`);
      if (tasks.dayItemsDone > 0) parts.push(`${ar(tasks.dayItemsDone)} نشاط يومي`);
      if (tasks.historicalWirdsDone > 0) parts.push(`${ar(tasks.historicalWirdsDone)} ورد مكتمل`);
      return {
        headline: `${ar(tasks.totalCompleted)} ${tasks.totalCompleted === 1 ? 'إنجاز مكتمل' : 'إنجازًا مكتملًا'}`,
        detail: parts.join(' · '),
        tone: tasks.activeDays.size >= 3 || tasks.totalCompleted >= 5 ? 'good' : 'steady',
        status: `نشط في ${ar(tasks.activeDays.size)} ${tasks.activeDays.size === 1 ? 'يوم' : 'أيام'} ${scope}`,
      };
    }

    return {
      headline: tasks.liveTotal > 0 ? `${ar(tasks.liveTotal)} مهام بانتظار الإنجاز` : 'لا مهام مسجلة',
      detail: 'كل مهمة أو ورد تنجزه يُحفظ بتاريخه هنا تلقائيًا',
      tone: 'none',
      status: 'ابدأ بمهمة صغيرة الآن',
    };
  })();

  // ============ بطاقة الأهداف ============
  const goalTone: Tone = goals.planned ? toneOf(goals.done, goals.planned) : 'none';
  const goalStat: Stat = goals.planned
    ? {
        headline: `${ar(goals.done)} من ${ar(goals.planned)} خطوة`,
        detail: `خطوات أهدافك ${scope}`,
        ratio: ratioOf(goals.done, goals.planned),
        tone: goalTone,
        status: goalTone === 'good' ? 'أتممت خطواتك المقررة' : goalTone === 'steady' ? 'قريب من إتمام خطواتك' : goals.done > 0 ? 'خطوات حقيقية على الطريق' : 'بانتظار أول خطوة',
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
      ? {
          headline: `${ar(sunnahPlan.progress.mastered)} من ${ar(sunnahPlan.progress.total)} راسخة`,
          detail: sunnah.reviewedPassed > 0 ? `${sunnahPlan.plan.title} · ${ar(sunnah.reviewedPassed)} مراجعات ${scope}` : sunnahPlan.plan.title,
          ratio: sunnahPlan.progress.ratio,
          tone: sunnahActiveInPeriod || sunnahPlan.progress.ratio >= 0.8 ? 'good' : 'steady',
          status: sunnahActiveInPeriod ? 'حضور مبارك مع السنة' : 'خطة حفظ السنة جارية',
        }
      : sunnahActiveInPeriod || sunnah.started > 0
        ? {
            headline: sunnah.reviewedPassed > 0 ? `${ar(sunnah.reviewedPassed)} مراجعة حديث ${scope}` : `${ar(sunnah.started)} حديثًا بدأت حفظه`,
            detail: sunnah.mastered > 0 ? `${ar(sunnah.mastered)} أحاديث راسخة` : 'استمر في مرافقة السنة النبوية',
            tone: sunnahActiveInPeriod ? 'good' : 'steady',
            status: sunnahActiveInPeriod ? 'نشاط حديثي مسجل' : 'في مسار الحفظ',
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
        hint: todayPrayer.recorded === 0 ? 'ابدأ بتسجيل صلوات اليوم' : `تبقّى تسجيل ${ar(5 - todayPrayer.recorded)} صلوات اليوم`,
        cta: 'سجّل صلوات اليوم',
        run: () => onOpenView('day'),
      };
    }
    if (todayAdhkar.count === 0) {
      return {
        hint: 'أذكار الصباح والمساء لم تُسجَّل اليوم بعد',
        cta: 'افتح الأذكار',
        run: () => onOpenQuranSection('azkar'),
      };
    }
    if (!activeByDomain.quran.has(todayStr)) {
      return {
        hint: 'اجعل لك نصيبًا من تلاوة القرآن اليوم',
        cta: 'افتح المصحف الشريف',
        run: () => onOpenQuranSection('mushaf'),
      };
    }
    if (todayTasks.todayTotal > todayTasks.todayDone) {
      return {
        hint: `لديك ${ar(todayTasks.todayTotal - todayTasks.todayDone)} مهام متبقية لليوم في الأجندة`,
        cta: 'أكمل مهام الأجندة',
        run: () => onOpenView('tasks'),
      };
    }
    if (todayRefl.count === 0) {
      return {
        hint: 'لحظة هادئة قبل نهاية يومك لمحاسبة النفس',
        cta: 'دوّن مراجعتك اليومية',
        run: () => onOpenView('reflect'),
      };
    }
    return {
      hint: 'حضورك اليوم مكتمل في مجالاتك الأساسية — زادك الله ثباتًا',
      cta: 'مصحف الحفظ والإتقان',
      run: () => onOpenQuranSection('hifz'),
    };
  }, [todayPrayer.recorded, todayAdhkar.count, activeByDomain.quran, todayStr, todayTasks.todayTotal, todayTasks.todayDone, todayRefl.count, onOpenView, onOpenQuranSection]);

  const activeMeta = cat ? CAT_META[cat] : null;
  const activeStat = cat ? statByCat[cat] : null;
  const ActiveIcon = activeMeta?.icon;

  const visibleFeed: ActivityFeedItem[] = showAllFeed ? feed : feed.slice(0, 6);

  const tabs = (
    <div className="ach-toolbar">
      <div className="ach-tabs" role="tablist" aria-label="الفترة">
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

  return (
    <div className="ach-page" dir="rtl" data-ach-view={cat ?? 'hub'}>
      {!cat ? (
        <header className="ach-hero">
          <div className="ach-hero-top">
            <h1>الإنجاز</h1>
            <span className="ach-range-meta">
              <Calendar size={13} aria-hidden="true" />
              <span>{rangeLabel}</span>
            </span>
          </div>
        </header>
      ) : (
        <header className="ach-head">
          <button type="button" className="ach-back" onClick={() => setCat(null)}>
            <ArrowRight size={16} aria-hidden="true" />
            <span>كل الإنجاز</span>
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
          <section className="ach-spotlight" aria-label="ملخص الواقع والخطوة الأقرب">
            <div className="ach-spotlight-copy">
              <p className="ach-spotlight-lead">
                {activeDomainEntries.length > 0 || refl.count > 0 ? (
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
                ) : (
                  <>كل صلاة تسجّلها أو صفحة تقرؤها أو مهمة تنجزها تنعكس هنا فورًا بصدق ووضوح.</>
                )}
              </p>
              <p className="ach-spotlight-next">
                <span className="ach-spotlight-label">الخطوة الأقرب الآن:</span>{' '}
                <span>{nextAction.hint}</span>
              </p>
            </div>
            <button type="button" className="ach-btn-primary ach-spotlight-cta" onClick={nextAction.run}>
              <span>{nextAction.cta}</span>
              <ArrowLeft size={15} aria-hidden="true" />
            </button>
          </section>

          <div className="ach-grid">
            <Card id="quran" icon={BookOpen} title="القرآن" stat={quranStat} days7={days7} activeSet={activeByDomain.quran} todayStr={todayStr} onClick={() => setCat('quran')} />
            <Card id="prayer" icon={HandHeart} title="الصلاة" stat={prayerStat} days7={days7} activeSet={activeByDomain.prayer} todayStr={todayStr} onClick={() => setCat('prayer')} />
            <Card id="adhkar" icon={Flower2} title="الأذكار" stat={adhkarStat} days7={days7} activeSet={activeByDomain.adhkar} todayStr={todayStr} onClick={() => setCat('adhkar')} />
            <Card id="tasks" icon={ListChecks} title="المهام والأوراد" stat={taskStat} days7={days7} activeSet={activeByDomain.tasks} todayStr={todayStr} onClick={() => setCat('tasks')} />
            <Card id="goals" icon={Target} title="الأهداف" stat={goalStat} days7={days7} activeSet={activeByDomain.goals} todayStr={todayStr} onClick={() => setCat('goals')} />
            <Card id="sunnah" icon={ScrollText} title="السنة" stat={sunnahStat} days7={days7} activeSet={activeByDomain.sunnah} todayStr={todayStr} onClick={() => setCat('sunnah')} />
          </div>

          <section className="ach-reflect-bar" aria-label="المراجعة اليومية">
            <div className="ach-reflect-main">
              <span className="ach-ico" data-tone={refl.count > 0 ? 'good' : 'none'}>
                <NotebookPen size={17} aria-hidden="true" />
              </span>
              <div className="ach-reflect-copy">
                <strong>حاسب نفسك والمراجعة اليومية</strong>
                <span>
                  {refl.count > 0
                    ? `حضرت في ${ar(refl.days.size)} ${refl.days.size === 1 ? 'يوم' : 'أيام'} ${scope} (${ar(refl.count)} ${refl.count === 1 ? 'تدوينة' : 'تدوينات'})`
                    : `لم تُدوَّن مراجعة ${scope} بعد — دقيقة صادقة مع نفسك تصنع فرقًا`}
                </span>
              </div>
            </div>
            <button type="button" className="ach-btn-secondary ach-reflect-btn" onClick={() => onOpenView('reflect')}>
              <span>افتح حاسب نفسك</span>
              <ArrowLeft size={15} aria-hidden="true" />
            </button>
          </section>

          <section className="ach-feed-section" aria-label="سجل إنجازاتك الأخير">
            <header className="ach-feed-head">
              <h2>سجل إنجازاتك ({scope})</h2>
              <span className="ach-feed-count">
                {feed.length > 0 ? `${ar(feed.length)} ${feed.length === 1 ? 'إنجاز مسجل' : 'إنجازًا مسجلًا'}` : 'لا سجلات بعد'}
              </span>
            </header>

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
                              <span>{formatRelativeDate(item.date, todayStr)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.meta}</span>
                            </span>
                          </span>
                          <ChevronLeft size={15} className="ach-feed-chev" aria-hidden="true" />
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
                    <span>{showAllFeed ? 'عرض أقل' : `عرض كل السجل (${ar(feed.length)})`}</span>
                    <ChevronDown size={15} className={showAllFeed ? 'ach-rot' : ''} aria-hidden="true" />
                  </button>
                )}
              </>
            ) : (
              <div className="ach-feed-empty">
                <p>لم يُسجَّل نشاط {scope} حتى الآن. ابدأ بأي خطوة يسيرة وستظهر هنا مباشرة:</p>
                <div className="ach-actions">
                  <button type="button" className="ach-btn-secondary" onClick={() => onOpenQuranSection('mushaf')}>
                    <span>افتح المصحف</span>
                  </button>
                  <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('day')}>
                    <span>سجّل صلواتك</span>
                  </button>
                  <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('tasks')}>
                    <span>افتح الأجندة</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {cat && activeStat && (
        <section className="ach-detail-hero" data-tone={activeStat.tone} aria-label="ملخص الفترة">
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
            title="قراءة المصحف وتقدّم الختمة"
            tone={mushaf.pagesInPeriod > 0 ? 'good' : mushaf.khatmahPage > 0 ? 'steady' : 'none'}
            chip={mushaf.khatmahPage > 0 ? `صفحة ${ar(mushaf.khatmahPage)} من ٦٠٤` : undefined}
          >
            <div className="ach-kpi-grid">
              <KpiTile label={`صفحات مقروءة ${scope}`} value={ar(mushaf.pagesInPeriod)} tone={mushaf.pagesInPeriod > 0 ? 'good' : 'none'} />
              <KpiTile label="أقصى صفحة في الختمة" value={mushaf.khatmahPage > 0 ? ar(mushaf.khatmahPage) : 'صفر'} />
              <KpiTile label="جلسات القراءة" value={ar(reading.sessions)} />
            </div>
            {mushaf.khatmahRatio !== undefined && (
              <Bar ratio={mushaf.khatmahRatio} tone={mushaf.pagesInPeriod > 0 ? 'good' : 'steady'} label="تقدّم الختمة" />
            )}
            {reading.verses > 0 && <Row k={`آيات مقروءة ${scope}`} v={ar(reading.verses)} />}
            {mushaf.currentPage > 0 && <Row k="آخر صفحة توقفت عندها" v={`صفحة ${ar(mushaf.currentPage)}`} />}
            {reading.truncated && (
              <p className="ach-note">السجل يحفظ آخر 500 جلسة فقط، فقد تكون جلسات أقدم غير ظاهرة.</p>
            )}
          </Block>

          {win ? (
            <>
              <Block
                title={`انتظام خطة الحفظ: ${win.plan.title}`}
                tone={dayTone}
                chip={unsure ? `المسجل ${ar(win.doneVerses)} آية` : `الأيام: ${TONE_WORD[dayTone]}`}
              >
                <div className="ach-strip" data-period={period === 'today' ? 'week' : period} role="list">
                  {win.days.map(d => {
                    const wd = weekdayFmt.format(new Date(`${d.date}T12:00:00`));
                    const dn = dayNum(d.date);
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
                  <span><i data-kind="done" />أُنجز</span>
                  <span><i data-kind="partial" />جزئي</span>
                  {win.noRecord > 0 && <span><i data-kind="missed" />لا سجل</span>}
                  <span><i data-kind="off" />لا مقرر</span>
                </p>
                <Row k="أيام منجزة كاملة" v={`${ar(win.full)} من ${ar(win.assigned)} أيام مقررة`} />
              </Block>

              <Block
                title={`تقدّم الحفظ (${period === 'today' ? 'هذا الأسبوع' : scope})`}
                tone={verseTone}
                chip={unsure ? `المسجل: ${ar(win.doneVerses)} من ${ar(win.plannedVerses)}` : `الآيات: ${TONE_WORD[verseTone]}`}
              >
                <div className="ach-kpi-grid">
                  <KpiTile label="المقرر حتى اليوم" value={`${ar(win.plannedVerses)}`} />
                  <KpiTile label="المنجز ضمن الخطة" value={`${ar(win.doneVerses)}`} tone={verseTone} />
                  <KpiTile label="المتبقي للّحاق" value={`${ar(Math.max(0, win.plannedVerses - win.doneVerses))}`} />
                </div>
                <Bar ratio={ratioOf(win.doneVerses, win.plannedVerses)} tone={verseTone} label="المنجز مقابل المقرر" />
              </Block>

              <details className="ach-help">
                <summary>
                  <HelpCircle size={15} aria-hidden="true" />
                  <span>كيف تُحسب أرقام خطة الحفظ؟</span>
                  <ChevronDown size={15} className="ach-details-chev" aria-hidden="true" />
                </summary>
                <p>اليوم المنجز يعني بلوغ ورد الحفظ الجديد لذلك اليوم. أيام الراحة لا تُحسب ضمن المقرر.</p>
              </details>
            </>
          ) : (
            <>
              <PresenceBlock title="أيام حضورك مع القرآن" activeDays={activeByDomain.quran} period={period} now={now} />
              {bilSum && bilSum.total > 0 && (
                <Block title="خطة الحفظ النشطة" tone={bilSum.stepsLogged > 0 ? 'good' : 'steady'}>
                  <Row k="المقررات المنجزة" v={`${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`} />
                  <Bar ratio={bilSum.done / bilSum.total} tone={bilSum.stepsLogged > 0 ? 'good' : 'steady'} label="تقدم الخطة" />
                  <Row k={`أيام الإنجاز ${scope}`} v={ar(bilSum.daysLogged)} />
                  <Row k={`مقررات منجزة ${scope}`} v={ar(bilSum.stepsLogged)} />
                </Block>
              )}
            </>
          )}

          <Block title="مسار الحفظ الكلي">
            <div className="ach-kpi-grid">
              <KpiTile label="آيات بدأت حفظها" value={ar(cover.started)} />
              <KpiTile label="آيات راسخة" value={ar(cover.mastered)} tone={cover.mastered > 0 ? 'good' : 'none'} />
              <KpiTile label="تحتاج تثبيتًا" value={ar(cover.weak)} tone={cover.weak > 0 ? 'steady' : 'none'} />
            </div>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('mushaf')}>
              <span>افتح المصحف الشريف</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenQuranSection('hifz')}>
              <span>الحفظ والإتقان</span>
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenQuranSection('routine')}>
              <span>وردي اليومي</span>
            </button>
          </div>

          <details className="ach-more">
            <summary>
              <span>السجلات والتأملات والمراجعات</span>
              <ChevronDown size={16} className="ach-details-chev" aria-hidden="true" />
            </summary>
            <div className="ach-more-body">
              {asset ? (
                <QuranProgress asset={asset} state={q} onState={onQuran} notify={notify} />
              ) : (
                <p className="ach-note">جارٍ التحميل…</p>
              )}
            </div>
          </details>
        </>
      )}

      {cat === 'prayer' && (
        <>
          <PresenceBlock title="أيام حضورك وتسجيل الصلاة" activeDays={activeByDomain.prayer} period={period} now={now} />

          <Block
            title={`الصلوات المسجلة ${scope}`}
            tone={prayerTone}
            chip={
              prayer.recorded
                ? prayer.accountable === 0 && prayer.excused > 0
                  ? 'عذر معتبر — لا تقصير'
                  : statusOf(prayerTone).replace('المقرر', 'المسجل')
                : undefined
            }
          >
            {prayer.recorded > 0 && (
              <div className="ach-prayer-bar" aria-label="توزيع الصلوات المسجلة">
                {prayer.ontime > 0 && (
                  <span className="ach-pb-seg" data-seg="ontime" style={{width: `${(prayer.ontime / prayer.recorded) * 100}%`}} title={`في وقتها: ${ar(prayer.ontime)}`} />
                )}
                {prayer.late > 0 && (
                  <span className="ach-pb-seg" data-seg="late" style={{width: `${(prayer.late / prayer.recorded) * 100}%`}} title={`متأخرة: ${ar(prayer.late)}`} />
                )}
                {prayer.excused > 0 && (
                  <span className="ach-pb-seg" data-seg="excused" style={{width: `${(prayer.excused / prayer.recorded) * 100}%`}} title={`عذر معتبر: ${ar(prayer.excused)}`} />
                )}
                {prayer.missed > 0 && (
                  <span className="ach-pb-seg" data-seg="missed" style={{width: `${(prayer.missed / prayer.recorded) * 100}%`}} title={`لم تُؤدَّ: ${ar(prayer.missed)}`} />
                )}
              </div>
            )}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="في وقتها" value={ar(prayer.ontime)} tone={prayer.ontime > 0 ? 'good' : 'none'} />
              <KpiTile label="متأخرة" value={ar(prayer.late)} tone={prayer.late > 0 ? 'steady' : 'none'} />
              <KpiTile label="عذر معتبر" value={ar(prayer.excused)} />
              <KpiTile label="لم تُؤدَّ" value={ar(prayer.missed)} tone={prayer.missed > 0 ? 'behind' : 'none'} />
            </div>
            <Row k="صلوات لم تُسجَّل بعد" v={ar(prayer.unknown)} />
            <p className="ach-note">عدم التسجيل يُحسب «غير مسجل» ولا يُعدّ تركًا للصلاة.</p>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('day')}>
              <span>افتح يومي مع الله</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'adhkar' && (
        <>
          <PresenceBlock title="أيام حضورك في الأذكار" activeDays={activeByDomain.adhkar} period={period} now={now} />

          <Block title={`أوراد الأذكار المكتملة ${scope}`} tone={adhkarIn.count > 0 ? 'good' : 'none'}>
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="أيام الالتزام" value={ar(adhkarIn.days.size)} tone={adhkarIn.days.size > 0 ? 'good' : 'none'} />
              <KpiTile label="أوراد مكتملة" value={ar(adhkarIn.count)} tone={adhkarIn.count > 0 ? 'good' : 'none'} />
            </div>
            {adhkarIn.categories.length > 0 ? (
              <Row k="الأذكار التي أتممتها" v={adhkarIn.categories.join(' · ')} />
            ) : (
              <p className="ach-note">عند إتمام أي قسم من الأذكار (الصباح، المساء، بعد الصلاة...) يُسجَّل يومك هنا تلقائيًا.</p>
            )}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('azkar')}>
              <span>افتح الأذكار</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'tasks' && (
        <>
          <PresenceBlock title="أيام إنجاز المهام والأوراد" activeDays={activeByDomain.tasks} period={period} now={now} />

          <Block title={`الأجندة ومتابعة اليوم (${scope})`} tone={tasks.totalCompleted > 0 ? 'good' : 'none'}>
            <div className="ach-kpi-grid">
              <KpiTile label="مهام الأجندة" value={ar(tasks.historicalTasksDone)} tone={tasks.historicalTasksDone > 0 ? 'good' : 'none'} />
              <KpiTile label="متابعة اليوم" value={ar(tasks.dayItemsDone)} tone={tasks.dayItemsDone > 0 ? 'good' : 'none'} />
              <KpiTile label="أوراد مكتملة" value={ar(tasks.historicalWirdsDone)} tone={tasks.historicalWirdsDone > 0 ? 'good' : 'none'} />
            </div>
            {(period === 'today' ? tasks.todayTotal : tasks.liveTotal) > 0 && (
              <>
                <Row
                  k={period === 'today' ? 'مهام اليوم في الأجندة' : 'الأجندة الحالية'}
                  v={
                    period === 'today'
                      ? `${ar(tasks.todayDone)} من ${ar(tasks.todayTotal)} مهمة`
                      : `${ar(tasks.liveDone)} من ${ar(tasks.liveTotal)} مهمة`
                  }
                />
                <Bar
                  ratio={ratioOf(period === 'today' ? tasks.todayDone : tasks.liveDone, period === 'today' ? tasks.todayTotal : tasks.liveTotal)}
                  tone={toneOf(period === 'today' ? tasks.todayDone : tasks.liveDone, period === 'today' ? tasks.todayTotal : tasks.liveTotal)}
                  label={period === 'today' ? 'مهام اليوم في الأجندة' : 'مهام الأجندة الحالية'}
                />
              </>
            )}
            {tasks.dayItemsTotal > 0 && (
              <Row k={`أنشطة متابعة اليوم ${scope}`} v={`${ar(tasks.dayItemsDone)} من ${ar(tasks.dayItemsTotal)} نشاط`} />
            )}
          </Block>

          <Block title={period === 'today' ? 'الأوراد اليومية' : 'الأوراد الحالية'}>
            <Row
              k={period === 'today' ? 'أوراد اليوم المكتملة' : 'أوراد مكتملة الآن'}
              v={
                period === 'today'
                  ? `${ar(tasks.dailyWirdsComplete)} من ${ar(tasks.dailyWirdsTotal)}`
                  : `${ar(tasks.liveWirdsComplete)} من ${ar(tasks.liveWirdsTotal)}`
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
                label="الأوراد"
              />
            )}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('tasks')}>
              <span>افتح الأجندة</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('day')}>
              <span>متابعة اليوم</span>
            </button>
            <button type="button" className="ach-btn-secondary" onClick={() => onOpenView('wird')}>
              <span>الأوراد</span>
            </button>
          </div>
        </>
      )}

      {cat === 'goals' && (
        <>
          <PresenceBlock title="أيام حضورك في الأهداف" activeDays={activeByDomain.goals} period={period} now={now} />

          <Block title={`خطوات الأهداف ${scope}`} tone={goalTone} chip={goals.planned ? statusOf(goalTone) : undefined}>
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="الخطوات المنجزة" value={ar(goals.done)} tone={goalTone} />
              <KpiTile label="الخطوات المقررة" value={ar(goals.planned)} />
            </div>
            <Bar ratio={ratioOf(goals.done, goals.planned)} tone={goalTone} label="خطوات الأهداف" />
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('goals')}>
              <span>افتح المؤمن القوي وسجله</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'sunnah' && (
        <>
          <PresenceBlock title="أيام حضورك مع السنة" activeDays={activeByDomain.sunnah} period={period} now={now} />

          <Block title="الحفظ والرسوخ">
            {sunnah.plans.map(p => (
              <div key={p.plan.id} className="ach-sub-progress">
                <Row k={p.plan.title} v={`${ar(p.progress.mastered)} من ${ar(p.progress.total)} راسخة`} />
                <Bar ratio={p.progress.ratio} tone={p.progress.ratio >= 0.8 ? 'good' : 'steady'} label={p.plan.title} />
              </div>
            ))}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="أحاديث بدأت حفظها" value={ar(sunnah.started)} />
              <KpiTile label="أحاديث راسخة" value={ar(sunnah.mastered)} tone={sunnah.mastered > 0 ? 'good' : 'none'} />
            </div>
          </Block>

          <Block title={`النشاط ${scope}`}>
            <Row k="مراجعات ناجحة" v={ar(sunnah.reviewedPassed)} />
            <Row k="أيام ورد الحديث" v={ar(sunnah.routineDays)} />
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('sunnah')}>
              <span>افتح حفظ السنة</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
