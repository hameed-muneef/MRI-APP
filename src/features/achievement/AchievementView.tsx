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
import {periodRange, type PeriodId} from '../../achievement/dates';
import {
  activeMasteryPlan,
  bilQuranSummary,
  insufficientRecords,
  firstLogDate,
  goalStats,
  logDays,
  planWindow,
  prayerStats,
  ratioOf,
  readingIn,
  statusOf,
  sunnahStats,
  taskStats,
  toneOf,
  verseCoverage,
  wirdStats,
  type DayKind,
  type Stat,
  type Tone,
} from '../../achievement/selectors';

type Category = 'quran' | 'sunnah' | 'goals' | 'adhkar' | 'prayer' | 'tasks';
type Props = {
  state: State;
  onQuran: (next: QuranLearningState) => void;
  notify: (text: string) => void;
  onOpenQuranSection: (section: 'hifz' | 'sunnah' | 'azkar' | 'routine') => void;
  onOpenView: (view: 'goals' | 'day' | 'wird') => void;
};

const ar = (n: number) => n.toLocaleString('ar-EG-u-nu-latn');
const PERIODS: {id: PeriodId; label: string; scope: string}[] = [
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
const weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'short'});
const shortDayMonthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});
const monthYearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {month: 'long', year: 'numeric'});
const yearFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {year: 'numeric'});
const fmtDate = (key: string) =>
  new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'long', year: 'numeric'}).format(new Date(`${key}T12:00:00`));
const RANK: Record<Tone, number> = {behind: 0, steady: 1, good: 2, none: 3};
const worse = (a: Tone, b: Tone): Tone => (RANK[a] <= RANK[b] ? a : b);
const TONE_WORD: Record<Tone, string> = {good: 'بلغ المقرر', steady: 'قريب', behind: 'متأخر', none: 'لا مقرر'};
const UNSURE = 'سجلات غير كافية للحكم';
const dayNum = (key: string) => ar(Number(key.slice(8)));

const CAT_META: Record<Category, {title: string; pageTitle: string; icon: typeof BookOpen}> = {
  quran: {title: 'القرآن', pageTitle: 'إنجاز القرآن', icon: BookOpen},
  sunnah: {title: 'السنة', pageTitle: 'إنجاز السنة', icon: ScrollText},
  goals: {title: 'الأهداف', pageTitle: 'إنجاز الأهداف', icon: Target},
  adhkar: {title: 'الأذكار', pageTitle: 'إنجاز الأذكار', icon: Flower2},
  prayer: {title: 'الصلاة', pageTitle: 'إنجاز الصلاة', icon: HandHeart},
  tasks: {title: 'المهام والأوراد', pageTitle: 'المهام والأوراد', icon: ListChecks},
};

function formatPeriodRangeLabel(period: PeriodId, range: {start: string; end: string}): string {
  const startDate = new Date(`${range.start}T12:00:00`);
  const endDate = new Date(`${range.end}T12:00:00`);
  if (period === 'week') return `${shortDayMonthFmt.format(startDate)} — ${shortDayMonthFmt.format(endDate)}`;
  if (period === 'month') return monthYearFmt.format(startDate);
  return `سنة ${yearFmt.format(startDate)}`;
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

function Card({
  icon: Icon,
  title,
  stat,
  onClick,
  id,
}: {
  icon: typeof BookOpen;
  title: string;
  stat: Stat;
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
  const [period, setPeriod] = useState<PeriodId>('week');
  const [cat, setCat] = useState<Category | null>(null);
  const [asset, setAsset] = useState<QuranAsset | null>(null);
  const [tick, setTick] = useState(0);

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

  const now = useMemo(() => new Date(), [tick, period]);
  const range = periodRange(period, now);
  const rangeLabel = useMemo(() => formatPeriodRangeLabel(period, range), [period, range.start, range.end]);
  const scope = PERIODS.find(p => p.id === period)!.scope;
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
  const log = state.achievementLog;
  const q = state.quran;

  const plan = root ? activeMasteryPlan(root) : undefined;
  const win = root && plan ? planWindow(root, plan, period, now) : null;
  const cover = useMemo(() => verseCoverage(root, q), [root, q]);
  const reading = readingIn(q, range);
  const bilSum = bilQuranSummary(bil, bilTotal, log, range);
  const sunnah = sunnahStats(q, range);
  const goals = goalStats(state.goals, period, now);
  const prayer = prayerStats(state.dayRecords, period, now);
  const tasks = taskStats(state.tasks, now);
  const wirds = wirdStats(state.wirds);
  const adhkarDays = logDays(log, 'adhkar_category', range);
  const adhkarStart = firstLogDate(log, 'adhkar_category');

  const unsure = win ? insufficientRecords(win) : false;
  const dayTone: Tone = win && !unsure ? toneOf(win.full, win.assigned) : 'none';
  const verseTone: Tone = win && !unsure ? toneOf(win.doneVerses, win.plannedVerses) : 'none';
  const quranStat: Stat =
    win && win.assigned > 0
      ? (() => {
          const tone = unsure ? ('none' as Tone) : worse(dayTone, verseTone);
          return {
            headline: `${ar(win.doneVerses)} من ${ar(win.plannedVerses)} آية مقررة`,
            detail: `الأيام: ${ar(win.full)} من ${ar(win.assigned)} منجزة ${scope}${unsure ? ` · ${ar(win.noRecord)} بلا سجل` : ''} · حسب سجلات هذا الجهاز`,
            ratio: ratioOf(win.doneVerses, win.plannedVerses),
            tone,
            status: unsure
              ? `${UNSURE} · المسجل ${ar(win.doneVerses)} من ${ar(win.plannedVerses)}`
              : `الآيات: ${TONE_WORD[verseTone]} · الأيام: ${TONE_WORD[dayTone]}`,
          };
        })()
      : win
        ? {headline: 'لا أيام مقررة بعد', detail: `خطة «${win.plan.title}» ${scope}`, tone: 'none', status: 'ليس تقصيرًا'}
        : bilSum && bilSum.total
          ? {
              headline: `${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`,
              detail: 'تقدم خطة الحفظ (إجمالي، دون تقويم يومي)',
              ratio: bilSum.done / bilSum.total,
              tone: 'none',
              status: 'التقويم اليومي يبدأ من الآن',
            }
          : {
              headline: reading.verses ? `${ar(reading.verses)} آية مقروءة` : 'لا نشاط مسجل',
              detail: reading.verses ? `قراءة ${scope}` : 'ابدأ خطة حفظ لتظهر المقارنة',
              tone: 'none',
              status: 'لا خطة نشطة',
            };

  const sunnahPlan = sunnah.plans[0];
  const sunnahStat: Stat =
    sunnahPlan && sunnahPlan.progress.total
      ? {
          headline: `${ar(sunnahPlan.progress.mastered)} من ${ar(sunnahPlan.progress.total)} راسخة`,
          detail: sunnahPlan.plan.title,
          ratio: sunnahPlan.progress.ratio,
          tone: 'none',
          status: 'تقدم الخطة',
        }
      : {
          headline: sunnah.started ? `${ar(sunnah.started)} حديثًا بدأت حفظه` : 'لا نشاط مسجل',
          detail: sunnah.started ? `${ar(sunnah.mastered)} راسخة` : 'اختر خطة لحفظ الأحاديث',
          tone: 'none',
          status: 'لا خطة نشطة',
        };

  const goalTone = toneOf(goals.done, goals.planned);
  const goalStat: Stat = goals.planned
    ? {
        headline: `${ar(goals.done)} من ${ar(goals.planned)} خطوة`,
        detail: `خطوات الأهداف ${scope}`,
        ratio: ratioOf(goals.done, goals.planned),
        tone: goalTone,
        status: statusOf(goalTone),
      }
    : {headline: 'لا خطوات مقررة', detail: 'أضف خطوات لأهدافك', tone: 'none', status: 'لا مقرر'};

  const adhkarStat: Stat = adhkarDays.size
    ? {
        headline: `${ar(adhkarDays.size)} يوم ${scope}`,
        detail: `التسجيل بدأ ${fmtDate(adhkarStart!)}`,
        tone: 'none',
        status: 'سجل من تاريخ البدء فقط',
      }
    : {
        headline: 'لا سجل بعد',
        detail: adhkarStart ? `التسجيل بدأ ${fmtDate(adhkarStart)}` : 'يبدأ التسجيل منذ تفعيل الميزة',
        tone: 'none',
        status: 'لا نسبة بلا سجل',
      };

  const prayerTone = prayer.recorded ? toneOf(prayer.ontime, prayer.recorded) : 'none';
  const prayerStat: Stat = prayer.recorded
    ? {
        headline: `${ar(prayer.ontime)} من ${ar(prayer.recorded)} في وقتها`,
        detail: prayer.unknown ? `غير مسجل: ${ar(prayer.unknown)}` : 'كل الصلوات مسجلة',
        ratio: ratioOf(prayer.ontime, prayer.recorded),
        tone: prayerTone,
        status: statusOf(prayerTone).replace('المقرر', 'المسجل'),
      }
    : {headline: 'لا تسجيل بعد', detail: 'سجّل صلواتك لتظهر هنا', tone: 'none', status: 'غير مسجل ليس تركًا'};

  const taskTone = toneOf(tasks.done, tasks.total);
  const taskStat: Stat = tasks.total
    ? {
        headline: `${ar(tasks.done)} من ${ar(tasks.total)} مهمة`,
        detail: `الفترة الحالية فقط${wirds.total ? ` · أوراد مكتملة ${ar(wirds.complete)} من ${ar(wirds.total)}` : ''}`,
        ratio: ratioOf(tasks.done, tasks.total),
        tone: taskTone,
        status: statusOf(taskTone),
      }
    : {headline: 'لا مهام', detail: 'لا مهام في الفترة الحالية', tone: 'none', status: 'لا مقرر'};

  const statByCat: Record<Category, Stat> = {
    quran: quranStat,
    sunnah: sunnahStat,
    goals: goalStat,
    adhkar: adhkarStat,
    prayer: prayerStat,
    tasks: taskStat,
  };

  const allStats = Object.values(statByCat);
  const trackedCount = allStats.filter(s => s.ratio !== undefined || s.tone !== 'none').length;
  const reachedCount = allStats.filter(s => s.tone === 'good').length;

  const activeMeta = cat ? CAT_META[cat] : null;
  const activeStat = cat ? statByCat[cat] : null;
  const ActiveIcon = activeMeta?.icon;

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
          <p className="ach-hero-desc">
            كل مجال يُقاس بميزانه الخاص بلا رقم إجمالي واحد؛ اللون يعكس الإنجاز مقابل المقرر فقط.
          </p>
          <div className="ach-summary-line" aria-label="ملخص المجالات النشطة">
            <span>
              المجالات ذات السجل {scope}: <strong>{ar(trackedCount)} من {ar(allStats.length)}</strong>
            </span>
            {reachedCount > 0 && (
              <>
                <span className="ach-sep" aria-hidden="true">·</span>
                <span className="ach-summary-good">
                  بلغ المقرر: <strong>{ar(reachedCount)}</strong>
                </span>
              </>
            )}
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
        <div className="ach-grid">
          <Card id="quran" icon={BookOpen} title="القرآن" stat={quranStat} onClick={() => setCat('quran')} />
          <Card id="sunnah" icon={ScrollText} title="السنة" stat={sunnahStat} onClick={() => setCat('sunnah')} />
          <Card id="goals" icon={Target} title="الأهداف" stat={goalStat} onClick={() => setCat('goals')} />
          <Card id="adhkar" icon={Flower2} title="الأذكار" stat={adhkarStat} onClick={() => setCat('adhkar')} />
          <Card id="prayer" icon={HandHeart} title="الصلاة" stat={prayerStat} onClick={() => setCat('prayer')} />
          <Card id="tasks" icon={ListChecks} title="المهام والأوراد" stat={taskStat} onClick={() => setCat('tasks')} />
        </div>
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
          {win ? (
            <>
              <Block
                title={`الانتظام: ${win.plan.title}`}
                tone={dayTone}
                chip={unsure ? UNSURE : `الأيام: ${TONE_WORD[dayTone]}`}
              >
                <div className="ach-strip" data-period={period} role="list">
                  {win.days.map(d => {
                    const wd = weekdayFmt.format(new Date(`${d.date}T12:00:00`));
                    const dn = dayNum(d.date);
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
                        {period === 'week' ? (
                          <>
                            <span className="ach-day-wd">{wd}</span>
                            <span className="ach-day-num">{dn}</span>
                          </>
                        ) : period === 'month' ? (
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
                {win.noRecord > 0 && (
                  <p className="ach-note" role="note">
                    «لا سجل»: لا توجد بيانات على هذا الجهاز لذلك اليوم.
                  </p>
                )}
                <Row k="أيام منجزة كاملة" v={`${ar(win.full)} من ${ar(win.assigned)} أيام مقررة`} />
              </Block>

              <Block
                title={`الفجوة (${scope})`}
                tone={verseTone}
                chip={
                  unsure
                    ? `المسجل فقط: ${ar(win.doneVerses)} من ${ar(win.plannedVerses)}`
                    : `الآيات: ${TONE_WORD[verseTone]}`
                }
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
                  <span>كيف تُحسب الأرقام؟</span>
                  <ChevronDown size={15} className="ach-details-chev" aria-hidden="true" />
                </summary>
                <p>يوم منجز = بلغ حفظك الجديد ورد اليوم. «قريب» = 80٪ فأكثر. أيام الراحة لا تُحسب.</p>
              </details>
            </>
          ) : (
            <Block title="الخطة">
              {bilSum && bilSum.total ? (
                <>
                  <Row k="خطة الحفظ" v={`${ar(bilSum.done)} من ${ar(bilSum.total)} مقررًا`} />
                  <Bar ratio={bilSum.done / bilSum.total} tone="none" label="تقدم الخطة" />
                  <Row k={`أيام الإنجاز المسجلة ${scope}`} v={ar(bilSum.daysLogged)} />
                  <Row k={`مقررات مسجلة بتاريخها ${scope}`} v={ar(bilSum.stepsLogged)} />
                  <p className="ach-note">التسجيل اليومي يبدأ من الآن.</p>
                </>
              ) : (
                <p className="ach-note">لا خطة حفظ نشطة. ابدأ خطة من مصحف الحفظ ليظهر الانتظام والفجوة.</p>
              )}
            </Block>
          )}

          <Block title="مسار الحفظ (كل الوقت، بلا مقارنة بالهدف)">
            <div className="ach-kpi-grid">
              <KpiTile label="آيات بدأت حفظها" value={ar(cover.started)} />
              <KpiTile label="آيات راسخة" value={ar(cover.mastered)} tone={cover.mastered > 0 ? 'good' : 'none'} />
              <KpiTile label="تحتاج تثبيتًا" value={ar(cover.weak)} tone={cover.weak > 0 ? 'steady' : 'none'} />
            </div>
            <p className="ach-note">
              كل آية تُحسب مرة واحدة من سجلات الحفظ القديمة والجديدة، والأحدث تقييمًا هو المعتمد.
              {cover.undated ? ` ${ar(cover.undated)} آية بلا تاريخ تقييم.` : ''}
            </p>
          </Block>

          <Block title="القراءة (منفصلة عن الحفظ)">
            <Row k={`آيات مقروءة ${scope}`} v={ar(reading.verses)} />
            <Row k="جلسات القراءة" v={ar(reading.sessions)} />
            {reading.truncated && (
              <p className="ach-note">السجل يحفظ آخر 500 جلسة فقط، فقد تكون جلسات أقدم من هذه الفترة غير ظاهرة.</p>
            )}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('hifz')}>
              <span>افتح مصحف الحفظ والإتقان</span>
              <ArrowLeft size={16} aria-hidden="true" />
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

      {cat === 'sunnah' && (
        <>
          <Block title="الحفظ">
            {sunnah.plans.map(p => (
              <div key={p.plan.id} className="ach-sub-progress">
                <Row k={p.plan.title} v={`${ar(p.progress.mastered)} من ${ar(p.progress.total)} راسخة`} />
                <Bar ratio={p.progress.ratio} tone="none" label={p.plan.title} />
              </div>
            ))}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="أحاديث بدأت حفظها" value={ar(sunnah.started)} />
              <KpiTile label="أحاديث راسخة" value={ar(sunnah.mastered)} tone={sunnah.mastered > 0 ? 'good' : 'none'} />
            </div>
            {!sunnah.plans.length && <p className="ach-note">لا خطة أحاديث نشطة، فلا مقارنة بالمقرر.</p>}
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

      {cat === 'goals' && (
        <>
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

      {cat === 'adhkar' && (
        <>
          <Block title={`أيام إتمام الأذكار ${scope}`}>
            <Row k="أيام مسجلة" v={ar(adhkarDays.size)} />
            <p className="ach-note">
              {adhkarStart
                ? `التسجيل بدأ في ${fmtDate(adhkarStart)}. لا تُعرض نسبة لأن التطبيق لم يكن يحفظ تاريخًا قبل ذلك.`
                : 'لا سجل بعد. يُسجَّل اليوم عند إتمام جميع أذكار فئة، ولا يُخترع تاريخ سابق.'}
            </p>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenQuranSection('azkar')}>
              <span>افتح الأذكار</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'prayer' && (
        <>
          <Block
            title={`الصلوات المسجلة ${scope}`}
            tone={prayerTone}
            chip={prayer.recorded ? statusOf(prayerTone).replace('المقرر', 'المسجل') : undefined}
          >
            {prayer.recorded > 0 && (
              <div className="ach-prayer-bar" aria-label="توزيع الصلوات المسجلة">
                {prayer.ontime > 0 && (
                  <span
                    className="ach-pb-seg"
                    data-seg="ontime"
                    style={{width: `${(prayer.ontime / prayer.recorded) * 100}%`}}
                    title={`في وقتها: ${ar(prayer.ontime)}`}
                  />
                )}
                {prayer.late > 0 && (
                  <span
                    className="ach-pb-seg"
                    data-seg="late"
                    style={{width: `${(prayer.late / prayer.recorded) * 100}%`}}
                    title={`متأخرة: ${ar(prayer.late)}`}
                  />
                )}
                {prayer.excused > 0 && (
                  <span
                    className="ach-pb-seg"
                    data-seg="excused"
                    style={{width: `${(prayer.excused / prayer.recorded) * 100}%`}}
                    title={`عذر معتبر: ${ar(prayer.excused)}`}
                  />
                )}
                {prayer.missed > 0 && (
                  <span
                    className="ach-pb-seg"
                    data-seg="missed"
                    style={{width: `${(prayer.missed / prayer.recorded) * 100}%`}}
                    title={`لم تُؤدَّ: ${ar(prayer.missed)}`}
                  />
                )}
              </div>
            )}
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="في وقتها" value={ar(prayer.ontime)} tone={prayer.ontime > 0 ? 'good' : 'none'} />
              <KpiTile label="متأخرة" value={ar(prayer.late)} tone={prayer.late > 0 ? 'steady' : 'none'} />
              <KpiTile label="عذر معتبر" value={ar(prayer.excused)} />
              <KpiTile label="لم تُؤدَّ" value={ar(prayer.missed)} tone={prayer.missed > 0 ? 'behind' : 'none'} />
            </div>
            <Row k="غير مسجل" v={ar(prayer.unknown)} />
            <p className="ach-note">ترك التسجيل يعني «غير مسجل» ولا يُعدّ تركًا للصلاة.</p>
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('day')}>
              <span>افتح يومي مع الله</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {cat === 'tasks' && (
        <>
          <Block title="المهام (الفترة الحالية)" tone={taskTone} chip={tasks.total ? statusOf(taskTone) : undefined}>
            <div className="ach-kpi-grid ach-kpi-grid-2">
              <KpiTile label="مهام مكتملة" value={ar(tasks.done)} tone={taskTone} />
              <KpiTile label="إجمالي المهام" value={ar(tasks.total)} />
            </div>
            <Bar ratio={ratioOf(tasks.done, tasks.total)} tone={taskTone} label="المهام" />
            <p className="ach-note">التطبيق لا يحفظ تاريخ المهام السابقة، فتُعرض الفترة الحالية فقط.</p>
          </Block>

          <Block title="الأوراد">
            <Row k="أوراد مكتملة في فترتها" v={`${ar(wirds.complete)} من ${ar(wirds.total)}`} />
            {wirds.total > 0 && <Bar ratio={ratioOf(wirds.complete, wirds.total)} tone={toneOf(wirds.complete, wirds.total)} label="الأوراد" />}
          </Block>

          <div className="ach-actions">
            <button type="button" className="ach-btn-primary" onClick={() => onOpenView('wird')}>
              <span>افتح الأوراد</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
