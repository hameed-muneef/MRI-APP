import {emitAchievement, makeEntry} from '../../achievement/log';
import type {Task, TaskSchedule} from '../../app-state';
import {localDay} from '../../quran-mastery/planning';
import {lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {BookOpen, ChevronLeft, ChevronRight, Eye, EyeOff, Mic, Minus, Play, Plus, Settings2, Square, X} from 'lucide-react';
import {TAFSIRS, TRANSLATIONS} from '../../quran/content-api';
import type {QuranAsset} from '../../quran/types';
import {basmalaText, showsBasmala, surahInfo, toArabicNumber, verseBody, verseMarker} from '../../quran/content';
import {selectRange, SESSION_RECITERS} from '../../quran-mastery/services';
import {VERSE_RECITERS, verseReciterById, verseReciterLabel, searchVerseReciters} from '../../quran/verse-reciters';
import {sessionAudio} from '../../quran/audio-adapter';
import {createBrowserRecorder, type SessionRecorder} from '../../quran-mastery/recorder';
import {buildPageLines, loadPageLines, type LineStart} from './MasteryWorkspace';
import UnderstandingSheet from './UnderstandingSheet';
import {uid} from '../../id';
import {loadMasteryState, saveMasteryState} from '../../quran-mastery/storage';
import {useBackHandler} from '../../navigation/useBackHandler';
import {advanceStage, applyAssessment, buildCumulativeLinkSequence, createRecallAttempt, createSession, formatCumulativePreview, interruptSession} from '../../quran-mastery/engine';
import {deleteRecording, readRecording, saveRecording} from '../../quran-mastery/recording-store';
import {ASSESSMENT_LABELS, MASTERY_SCHEMA_VERSION} from '../../quran-mastery/types';
import type {MasterySession, MasteryStateRoot, RecallHelpEvent} from '../../quran-mastery/types';
import {
  BILQURAN_PLAN_CHANGED_EVENT,
  buildBilQuranDailySteps,
  archiveBilQuranPlan,
  clearActiveBilQuranPlan,
  completeBilQuranStep,
  findBilQuranPlan,
  loadActiveBilQuranPlan,
  loadBilQuranPlanArchive,
  removeArchivedBilQuranPlan,
  saveActiveBilQuranPlan,
  type ActiveBilQuranPlanState,
  type ArchivedBilQuranPlan,
  type BilQuranDailyStep,
  type BilQuranDirection,
  type BilQuranPlanSpec,
} from '../../quran-mastery/bilquran-plans';
import BilQuranPlansBrowser from './BilQuranPlansBrowser';
import {buildDaySet, spaceDaySetBacklog, type DaySetItem} from '../../quran-mastery/day-set';
import type {QuranLearningState} from '../../quran/types';
import type {JourneySection} from '../../quran/journey';

// الخطط والسجلات القديمة اتنقلت من صفحة القرآن لجوّه «خططي»؛ التحميل مؤجّل عشان مايبقاش
// فيه استيراد دائري مع QuranPlansCard اللي بياخد المفتاح من الملف ده.
const QuranPlansCard = lazy(() => import('./QuranPlansCard'));
const QuranJourney = lazy(() => import('./QuranJourney'));
const QuranMemorization = lazy(() => import('./QuranMemorization'));
const QuranRevision = lazy(() => import('./QuranRevision'));
import {useScrollLock} from '../../navigation/useScrollLock';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {
  assessmentLabel,
  bilQuranDirectionLabel,
  bilQuranPlanCopy,
  localizedRefLabel,
  masteryStateLabel,
  surahDisplayName,
} from './i18n-helpers';

// واجهة الحفظ الجديدة: الصفحة الكاملة من المصحف أولًا، وتحتها ثلاثة أزرار: إخفاء/إظهار، تشغيل القارئ، تسجيل التسميع.
// لا تغيّر نص القرآن ولا بيانات الإتقان القديمة؛ الوضع المفصّل ما زال متاحًا.

type Mode = 'new' | 'review';
type PlayMode = 'standard' | 'cumulative';
type Settings = {passageRepeat: number; ayahRepeat: number; reciterId: number; speed: number; follow: boolean; playMode: PlayMode};
type Ids = {passageId: string; sessionId: string};
type Seg = {surah: number; from: number; to: number};
type Saved = {tail?: Seg[]; tailIds?: Ids[]; mode: Mode; ids?: Ids | null; surah: number; from: number; to: number; page: number; started: boolean; settings: Settings; autoStart?: boolean; planStepIndex?: number};

const KEY = 'rabbani-hifz-mushaf-v1';
export const PENDING_RANGE_KEY = 'rabbani-hifz-pending-range-v1';
const DEFAULT_SETTINGS: Settings = {passageRepeat: 1, ayahRepeat: 3, reciterId: SESSION_RECITERS[0].id, speed: 1, follow: true, playMode: 'standard'};

// صيغة العدد والمعدود: واحد مفرد، اثنان مثنى، ٣–١٠ جمع، ١١ وأكثر مفرد منصوب.
const completedStepsLabel = (count: number, isEn: boolean): string => {
  if (isEn) return `${toLatinDigits(count)} completed ${count === 1 ? 'step' : 'steps'}`;
  if (count === 0) return 'من غير خطوات منجزة';
  if (count === 1) return 'خطوة واحدة منجزة';
  if (count === 2) return 'خطوتان منجزتان';
  if (count <= 10) return `${toLatinDigits(count)} خطوات منجزة`;
  return `${toLatinDigits(count)} خطوة منجزة`;
};
// فشل حفظ الأرشيف بيوقف العملية، والرسالة بتقولها صريح بدل ما تتظاهر بالنجاح.
const archiveFailureLabel = (reason: 'storage' | 'full', isEn: boolean): string => {
  if (isEn) return reason === 'full'
    ? 'Nothing changed: the plan archive is full. Your current plan is exactly as it was.'
    : 'Nothing changed: the plan could not be saved to the archive. Your current plan is exactly as it was.';
  return reason === 'full'
    ? 'ماحصلش تغيير: الأرشيف وصل لآخره. خطتك الحالية زي ما هي.'
    : 'ماحصلش تغيير: ماقدرناش نحفظ الخطة في الأرشيف. خطتك الحالية زي ما هي.';
};

const versesLabel = (count: number, isEn: boolean): string => {
  if (isEn) return `${toLatinDigits(count)} ${count === 1 ? 'ayah' : 'ayahs'}`;
  if (count === 0) return 'بدون آيات';
  if (count === 1) return 'آية واحدة';
  if (count === 2) return 'آيتان';
  if (count <= 10) return `${toLatinDigits(count)} آيات`;
  return `${toLatinDigits(count)} آية`;
};
const daySetKindLabel = (kind: DaySetItem['kind'], isEn: boolean): string => {
  if (kind === 'new') return isEn ? 'New portion' : 'مقرر جديد';
  if (kind === 'near') return isEn ? 'Near review' : 'مراجعة قريبة';
  if (kind === 'far') return isEn ? 'Far review' : 'مراجعة بعيدة';
  return isEn ? 'Link to what precedes' : 'ربط الجديد بما قبله';
};
// الجملة كاملة من هنا: الصفر ليه صياغته، ومابيتحطّش قبلها فعل فيطلع كلام مقلوب.
const completedPortionsLabel = (count: number, isEn: boolean): string => {
  if (isEn) return count === 0 ? 'no portions yet' : `${toLatinDigits(count)} ${count === 1 ? 'portion completed' : 'portions completed'}`;
  if (count === 0) return 'لا مقررات بعد';
  if (count === 1) return 'أُنجز مقرر واحد';
  if (count === 2) return 'أُنجز مقرران';
  if (count <= 10) return `أُنجز ${toLatinDigits(count)} مقررات`;
  return `أُنجز ${toLatinDigits(count)} مقررًا`;
};

// عنوان الخطة وقوسين ورا بعض كانوا بيتقروا غلط: «(5 أوجه) (5 أشهر)» بقى «· 5 أوجه في 5 أشهر».
const planHeadline = (title: string, durationLabel: string, isEn: boolean): string => {
  const match = title.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) return isEn ? `${match[1]} · ${match[2]} in ${durationLabel}` : `${match[1]} · ${match[2]} في ${durationLabel}`;
  return `${title} · ${durationLabel}`;
};

// عدّاد المقاطع للصفوف اللي فيها أكتر من مقطع: العدد أولى من سطر بيتقصّ.
const segmentsLabel = (count: number, isEn: boolean): string => {
  if (isEn) return `${toLatinDigits(count)} ${count === 1 ? 'segment' : 'segments'}`;
  if (count === 1) return 'مقطع واحد';
  if (count === 2) return 'مقطعان';
  if (count <= 10) return `${toLatinDigits(count)} مقاطع`;
  return `${toLatinDigits(count)} مقطعًا`;
};

const readSaved = (): Saved | null => {
  try {
    const pending = localStorage.getItem(PENDING_RANGE_KEY);
    if (pending) {
      const r = JSON.parse(pending) as {surah: number; ayahStart: number; ayahEnd: number; mode?: Mode; autoStart?: boolean; planStepIndex?: number; group?: {surah: number; ayahStart: number; ayahEnd: number}[]};
      if (r && typeof r.surah === 'number') {
        const g = Array.isArray(r.group) && r.group.length > 1 ? r.group : null;
        const first = g ? g[0] : {surah: r.surah, ayahStart: r.ayahStart, ayahEnd: r.ayahEnd};
        return {mode: r.mode === 'new' ? 'new' : 'review', surah: first.surah, from: first.ayahStart, to: first.ayahEnd, ...(g ? {tail: g.slice(1).map(x => ({surah: x.surah, from: x.ayahStart, to: x.ayahEnd}))} : {}), page: 0, started: false, settings: DEFAULT_SETTINGS, autoStart: r.autoStart, planStepIndex: r.planStepIndex};
      }
    }
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Saved;
    if (!v || typeof v.surah !== 'number') return null;
    const mergedSettings: Settings = {...DEFAULT_SETTINGS, ...(v.settings ?? {}), playMode: v.settings?.playMode === 'cumulative' ? 'cumulative' : 'standard'};
    return {...v, mode: v.mode === 'review' ? 'review' : 'new', settings: mergedSettings};
  } catch { return null; }
};

const STEP_LABEL: Record<string, string> = {listen: 'الاستماع', understand: 'التفسير', memorize: 'الحفظ والتكرار', connect: 'الربط', recite: 'التسميع', assess: 'التقييم'};
const STEP_LABEL_EN: Record<string, string> = {listen: 'Listen', understand: 'Tafsir', memorize: 'Memorize & Repeat', connect: 'Link Ayahs', recite: 'Recite', assess: 'Assess'};
/** MM:SS لعدّاد زمن التسجيل. */
function clockOf(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const STEP_TIP: Record<string, string> = {
  listen: 'استمع إلى المقطع من قارئ متقن قبل الحفظ.',
  understand: 'اقرأ التفسير والترجمة؛ فهم المعنى يعين على الحفظ.',
  memorize: 'كرر كل آية والنص أمامك حتى تثبت.',
  connect: 'ابدأ بالآية وحدها، ثم اربطها بما قبلها من أول المقطع.',
  recite: 'سمّع من حفظك. زر العين يكشف النص.',
  assess: 'قيّم استرجاعك بصدق؛ التقييم ذاتي ولا يمنح الإتقان وحده.',
};
const STEP_TIP_EN: Record<string, string> = {
  listen: 'Listen carefully to the passage from an accomplished reciter before memorizing.',
  understand: 'Read the tafsir and translation; understanding the meaning strengthens memorization.',
  memorize: 'Repeat each ayah while looking at the Mushaf until it settles firmly.',
  connect: 'Recite the new ayah solo, then link it cumulatively from the start of the passage.',
  recite: 'Recite from memory. Tap the eye icon to reveal the text if needed.',
  assess: 'Rate your recall honestly; self-assessment guides your spaced revision schedule.',
};
// دليل الأزرار: بيظهر مرة واحدة مع الشرح (نفس tipSeen). «المقرر السابق» زره في شاشة الخطة مش هنا، فمكتوب كده صراحة.
const BUTTON_LEGEND: {key: string; text: string; extra?: string}[] = [
  {key: '✕', text: 'يقفل الجلسة', extra: ' (تتسجل «مقطوعة» وترجع للمقطع من الخطة)'},
  {key: 'التالي', text: 'المرحلة اللي بعدها'},
  {key: '‹ ›', text: 'أسهم الصفحات تقلّب المصحف بس'},
  {key: 'المقرر السابق', text: 'في شاشة الخطة: يرجّعك للمقطع السابق'},
];
const BUTTON_LEGEND_EN: {key: string; text: string; extra?: string}[] = [
  {key: '✕', text: 'Closes the session', extra: ' (saved as interrupted so you can resume from your plan)'},
  {key: 'Next', text: 'Moves to the next stage'},
  {key: '‹ ›', text: 'Page arrows only turn Mushaf pages'},
  {key: 'Previous Portion', text: 'On the plan screen: returns to the previous day’s portion'},
];
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75];

type Props = {asset: QuranAsset; notify: (text: string) => void; onDetailed?: () => void; onExit?: () => void; tasks?: Task[]; onTasks?: (t: Task[]) => void; taskSchedules?: Record<string, TaskSchedule>; onTaskSchedules?: (n: Record<string, TaskSchedule>) => void; state?: QuranLearningState; onState?: (next: QuranLearningState) => void; onOpenSection?: (section: JourneySection) => void};
const upsert = <T extends {id: string}>(list: T[], item: T) => [...list.filter(v => v.id !== item.id), item];

export default function HifzMushafMode({asset, notify, onDetailed, onExit, tasks, onTasks, taskSchedules, onTaskSchedules, state, onState, onOpenSection}: Props) {
  const isEn = useLocale() === 'en';
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const saved = useMemo(readSaved, []);
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>(saved?.mode ?? 'new');
  const [surah, setSurah] = useState(saved?.surah ?? 1);
  const [from, setFrom] = useState(saved?.from ?? 1);
  const [to, setTo] = useState(saved?.to ?? 3);
  const [pageIdx, setPageIdx] = useState(saved?.page ?? 0);
  const [settings, setSettings] = useState<Settings>(saved?.settings ?? DEFAULT_SETTINGS);
  const [hidden, setHidden] = useState(false);
  const [ids, setIds] = useState<Ids | null>(saved?.ids ?? null);
  // مقاطع إضافية بعد المقطع الأول عند اختيار صفحات تعبر أكثر من سورة. لكل مقطع جلسته الخاصة، وتتقدم كلها معًا.
  const [tail, setTail] = useState<Seg[]>(saved?.tail ?? []);
  const [tailIds, setTailIds] = useState<Ids[]>(saved?.tailIds ?? []);
  const [uSeg, setUSeg] = useState(0);
  const [playingSurah, setPlayingSurah] = useState<number | null>(null);
  const [root, setRoot] = useState<MasteryStateRoot>(() => loadMasteryState());
  const rootRef = useRef(root);
  const helpRef = useRef<RecallHelpEvent[]>([]);
  const activePlanStepRef = useRef<number | null>(null);
  const [activePlan, setActivePlan] = useState<ActiveBilQuranPlanState | null>(() => loadActiveBilQuranPlan());
  // تبديل الخطة أو الاتجاه أو إيقافها بيصفّر الخطوات المنجزة، فبنطلب تأكيدًا داخل الشاشة قبل التنفيذ.
  const [archive, setArchive] = useState<ArchivedBilQuranPlan[]>(() => loadBilQuranPlanArchive());
  // بقية مجموعة اليوم بعد البند الحالي؛ التقييم بينقل للبند اللي بعده أوتوماتيك.
  const dayQueue = useRef<DaySetItem[]>([]);
  const [planConfirm, setPlanConfirm] = useState<
    | {kind: 'switch'; plan: BilQuranPlanSpec; dir: BilQuranDirection; startIndex: number}
    | {kind: 'stop'}
    | null
  >(null);

  useEffect(() => {
    const syncPlan = () => setActivePlan(loadActiveBilQuranPlan());
    window.addEventListener(BILQURAN_PLAN_CHANGED_EVENT, syncPlan);
    return () => window.removeEventListener(BILQURAN_PLAN_CHANGED_EVENT, syncPlan);
  }, []);

  const activePlanSpec = useMemo(
    () => (activePlan ? findBilQuranPlan(activePlan.planId) ?? null : null),
    [activePlan],
  );
  const activePlanSteps = useMemo(
    () => (activePlan && activePlanSpec ? buildBilQuranDailySteps(asset, activePlanSpec, activePlan.direction) : []),
    [asset, activePlan, activePlanSpec],
  );
  const activeCurrentStep = useMemo(
    () => (activePlan && activePlanSteps.length ? activePlanSteps[Math.min(activePlan.currentIndex, activePlanSteps.length - 1)] : null),
    [activePlan, activePlanSteps],
  );

  const [summary, setSummary] = useState('');
  const [savedUrl, setSavedUrl] = useState('');
  const lastRecordingId = useRef<string | undefined>(undefined);
  const commit = (fn: (r: MasteryStateRoot) => MasteryStateRoot) => {
    const next = fn(rootRef.current);
    try { saveMasteryState(next, rootRef.current); rootRef.current = next; setRoot(next); return true; }
    catch { notify(isEnRef.current ? 'Could not save on device. Changes were not saved.' : 'تعذر الحفظ على الجهاز. لم يُسجّل التغيير.'); return false; }
  };
  // أزرار «ابدأ مقرر اليوم» و«استئناف» جوه «خططي» بتحطّ نطاق معلّق؛ بنستهلكه هنا على طول.
  const openPendingRange = () => {
    const next = readSaved();
    if (next?.autoStart) {
      activePlanStepRef.current = typeof next.planStepIndex === 'number' ? next.planStepIndex : null;
      begin(next.mode, false, {surah: next.surah, from: next.from, to: next.to, tail: next.tail ?? []});
      return;
    }
    setPhase('entry');
  };

  // المستحق اللي اليوم مايستوعبهوش مايفضلش متكدّس: بيتوزّع على الأيام الجاية أوتوماتيك،
  // وبيتقال للمستخدم بصراحة إن الخطة اتحركت.
  const [spread, setSpread] = useState(0);
  const [expandedSet, setExpandedSet] = useState<DaySetItem['kind'] | null>(null);
  useEffect(() => {
    if (!activePlan || !activeCurrentStep) return;
    const spaced = spaceDaySetBacklog({root: rootRef.current});
    if (!spaced.moved) return;
    if (commit(() => spaced.root)) setSpread(spaced.moved);
  }, [root, activePlan, activeCurrentStep]);
  const [phase, setPhase] = useState<'entry' | 'range' | 'plans'>('entry');
  const [rangeKind, setRangeKind] = useState<'ayah' | 'page'>('ayah');
  const [pageFrom, setPageFrom] = useState(1);
  const [pageTo, setPageTo] = useState(1);
  const [sheet, setSheet] = useState(false);
  const [rq, setRq] = useState('');
  const [tip, setTip] = useState(true);
  // الشرح يظهر مرة واحدة في الجلسة: بعد ما المستخدم يقفله مش بيرجع مع كل خطوة،
  // عشان ما يبقاش فيه سكرم بياكل أول ضغطة بعد كل تغيير خطوة.
  const tipSeen = useRef(false);
  const [recElapsedMs, setRecElapsedMs] = useState(0);
  const [listSheet, setListSheet] = useState(false);
  const [reps, setReps] = useState(0);
  const [draft, setDraft] = useState<{from: number; to: number; settings: Settings}>({from: 1, to: 1, settings: DEFAULT_SETTINGS});
  const [source, setSource] = useState<{topic: 'tafsir' | 'translation'; id: number} | null>(null);
  const [validation, setValidation] = useState('');
  const [playing, setPlaying] = useState(false);
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [rec, setRec] = useState({status: 'idle', url: '', mimeType: '', durationMs: 0});
  const [lineData, setLineData] = useState<Record<string, LineStart[]> | null>(null);
  const [understandAyah, setUnderstandAyah] = useState<number | null>(null);
  const generation = useRef(0);
  const recorder = useRef<SessionRecorder | null>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);

  const session = ids ? root.sessions.find(x => x.id === ids.sessionId) : undefined;
  const stage = session?.stage ?? 'listen';
  const steps = session?.stages ?? [];
  useEffect(() => {
    if (!started) return;
    setHidden(false);
    setTip(!tipSeen.current);
    setAsk(stage === 'recite');
    setSched(false);
    setReps(0);
    setStatus('');
    if (stage === 'connect') {
      setSettings(s => (s.playMode === 'cumulative' ? s : {...s, playMode: 'cumulative'}));
    }
    stopAudio();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, started]);
  const [ask, setAsk] = useState(false);
  useScrollLock(ask || sheet || listSheet);
  const [sched, setSched] = useState(false);
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('20:00');
  const [schedBusy, setSchedBusy] = useState(false);
  const schedLock = useRef(false);
  const [schedErr, setSchedErr] = useState('');
  const max = asset.surahs.find(s => s.n === surah)?.ayahs ?? 1;
  const segs: Seg[] = useMemo(() => [{surah, from, to}, ...tail], [surah, from, to, tail]);
  const verses = useMemo(() => (started ? segs.flatMap(g => selectRange(asset, {surah: g.surah, ayahStart: g.from, ayahEnd: g.to})) : []), [asset, started, segs]);
  const pageNums = useMemo(() => [...new Set(verses.map(v => v.p))], [verses]);
  const safeIdx = Math.min(Math.max(0, pageIdx), Math.max(0, pageNums.length - 1));
  const activePage = pageNums[safeIdx];
  const rangeKeys = useMemo(() => new Set(verses.map(v => `${v.s}:${v.a}`)), [verses]);
  const basmala = basmalaText(asset);

  useEffect(() => { let live = true; void loadPageLines().then(d => { if (live) setLineData(d); }); return () => { live = false; }; }, []);
  useEffect(() => {
    recorder.current = createBrowserRecorder(() => { const snap = recorder.current?.snapshot(); if (snap) setRec(snap); });
    return () => { generation.current++; sessionAudio.cancel(); recorder.current?.dispose(); };
  }, []);
  useEffect(() => {
    if (!started) return;
    try { localStorage.setItem(KEY, JSON.stringify({mode, ids, tail, tailIds, surah, from, to, page: safeIdx, started: true, settings})); } catch { /* ignore */ }
  }, [started, mode, ids, tail, tailIds, surah, from, to, safeIdx, settings]);

  const pageLines = useMemo(() => (activePage == null || !lineData ? null : buildPageLines(asset, lineData[String(activePage)])), [asset, lineData, activePage]);
  useLayoutEffect(() => {
    const box = linesRef.current;
    if (!box) return;
    const fit = () => {
      const host = box.parentElement;
      if (!host || !host.clientWidth) return;
      let fs = 23;
      box.style.fontSize = `${fs}px`;
      while (box.scrollWidth > host.clientWidth && fs > 11.5) { fs -= 0.5; box.style.fontSize = `${fs}px`; }
      const area = box.closest('.hf-pagearea') as HTMLElement | null;
      const card = box.closest('.hifz-page') as HTMLElement | null;
      if (area && card && area.clientHeight > 260) {
        while (card.scrollHeight > area.clientHeight - 12 && fs > 13.5) {
          fs -= 0.5;
          box.style.fontSize = `${fs}px`;
        }
      }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(box);
    if (box.parentElement) ro?.observe(box.parentElement);
    window.addEventListener('resize', fit);
    void document.fonts?.ready.then(fit);
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit); };
  }, [pageLines, activePage, started, stage]);

  const stopAudio = () => { generation.current++; sessionAudio.cancel(); setPlaying(false); setPlayingAyah(null); };

  // يبدأ جلسة جديدة (أو يستأنف الحالية) على نطاق واحد من سورة واحدة.
  const begin = (nextMode: Mode, resume = false, override?: Seg & {tail?: Seg[]}) => {
    // الطلب المعلّق بيتشال لما الجلسة تبدأ فعلاً، عشان إعادة التركيب ما تضيّعهوش قبل ما تُقرأ.
    try { localStorage.removeItem(PENDING_RANGE_KEY); } catch { /* ignore */ }
    const first: Seg = {surah: override?.surah ?? surah, from: override?.from ?? from, to: override?.to ?? to};
    const all: Seg[] = resume ? segs : [first, ...(override ? (override.tail ?? []) : tail)];
    if (!resume) {
      for (const g of all) {
        const gmax = asset.surahs.find(x => x.n === g.surah)?.ayahs ?? 1;
        if (!selectRange(asset, {surah: g.surah, ayahStart: g.from, ayahEnd: g.to}).length || g.from < 1 || g.to > gmax || g.to < g.from) {
          setValidation(isEn ? `Choose a valid ayah range from 1 to ${toLatinDigits(gmax)}, with the end after the start.` : `اختر نطاقًا صحيحًا من ١ إلى ${toLatinDigits(gmax)}، والنهاية بعد البداية.`);
          return false;
        }
      }
      setSurah(first.surah); setFrom(first.from); setTo(first.to);
      setTail(all.slice(1));
      setPageIdx(0);
    }
    setValidation('');
    setMode(nextMode);
    setSummary('');
    setReps(0);
    setStatus('');
    if (!resume) setSettings(s => ({...s, playMode: 'standard'}));
    helpRef.current = [];
    const liveSession = sessionOf();
    if (!(resume && ids && liveSession && !liveSession.endedAt)) {
      const now = new Date().toISOString();
      const made: Ids[] = [];
      const ok = commit(r => {
        let next = r;
        for (const g of all) {
          const range = {surah: g.surah, ayahStart: g.from, ayahEnd: g.to};
          const existing = next.passages.find(p => p.range.surah === range.surah && p.range.ayahStart === range.ayahStart && p.range.ayahEnd === range.ayahEnd);
          const passageId = existing?.id ?? uid();
          const session = createSession({purpose: nextMode === 'review' ? 'revision' : 'new', passageId, range, newId: uid});
          made.push({passageId, sessionId: session.id});
          const group = all.length > 1 ? all.map(a => ({surah: a.surah, ayahStart: a.from, ayahEnd: a.to})) : undefined;
          next = {...next, passages: existing ? next.passages.map(x => x.id === passageId ? {...x, group, updatedAt: now} : x) : [...next.passages, {id: passageId, range, ...(group ? {group} : {}), order: 0, schemaVersion: MASTERY_SCHEMA_VERSION, createdAt: now, updatedAt: now}], sessions: [...next.sessions, session], updatedAt: now};
        }
        return next;
      });
      if (!ok) return false;
      setIds(made[0]); setTailIds(made.slice(1));
      setHidden(false);
    } else setHidden(false);
    setTip(!tipSeen.current);
    setPhase('entry');
    setStarted(true);
    return true;
  };

  const sessionOf = (): MasterySession | undefined => rootRef.current.sessions.find(x => x.id === ids?.sessionId);
  const allIds = (): Ids[] => (ids ? [ids, ...tailIds] : []);
  const leave = () => {
    stopAudio();
    recorder.current?.discard('exit');
    const live = allIds().map(i => rootRef.current.sessions.find(x => x.id === i.sessionId)).filter((x): x is MasterySession => !!x && !x.endedAt);
    if (live.length) commit(r => ({...r, sessions: live.reduce((list, ss) => upsert(list, interruptSession(ss)), r.sessions)}));
    activePlanStepRef.current = null;
    setIds(null); setTailIds([]);
    setStarted(false);
  };
  // زر الرجوع في الهاتف: يغلق أعلى طبقة داخل مصحف الحفظ (الإعدادات، الجدولة، الجلسة، ثم الشاشات الفرعية).
  // من الشاشة الأولى لا يوجد معالج هنا، فيرجع التطبيق إلى الشاشة التي فُتح منها فعلًا.
  useBackHandler(() => {
    if (understandAyah != null) { setUnderstandAyah(null); return; }
    if (listSheet) { setListSheet(false); return; }
    if (ask) { setAsk(false); return; }
    if (sheet) { setSheet(false); return; }
    if (sched) { setSched(false); return; }
    if (started) { leave(); return; }
    setPhase('entry'); setValidation('');
  }, understandAyah != null || listSheet || ask || sheet || sched || started || phase !== 'entry');
  const finish = (label: typeof ASSESSMENT_LABELS[number]['value']) => {
    const session = sessionOf();
    if (!session || !ids) return;
    stopAudio();
    let message = '';
    const ok = commit(r => {
      let cur = r;
      const due: string[] = [];
      let firstState = '';
      for (const [i, id] of allIds().entries()) {
        const ss = cur.sessions.find(x => x.id === id.sessionId);
        if (!ss) continue;
        const attempt = {...createRecallAttempt({sessionId: ss.id, range: ss.range, hideMode: 'E', newId: uid}), helpEvents: helpRef.current, recordingId: i === 0 ? lastRecordingId.current : undefined, completedAt: new Date().toISOString()};
        const result = applyAssessment({...cur, recallAttempts: [...cur.recallAttempts, attempt]}, {passageId: id.passageId, attemptId: attempt.id, label, newId: uid});
        let closed: MasterySession = ss;
        while (closed.stage !== 'assess' && !closed.endedAt) closed = advanceStage(closed);
        closed = advanceStage(closed);
        cur = {...result.root, sessions: upsert(result.root.sessions, closed)};
        due.push(result.outcome.schedule.dueDate);
        if (!i) firstState = masteryStateLabel(result.outcome.projection.state, isEn);
      }
      message = isEn
        ? `Session completed · Rating: ${assessmentLabel(label, true)}. Status: ${firstState}. Next revision: \u2066${due[0]}\u2069.${tailIds.length ? ` Saved for each passage (${toLatinDigits(tailIds.length + 1)} passages).` : ''}`
        : `أتممت الجلسة · تقييمك: ${ASSESSMENT_LABELS.find(x => x.value === label)?.label}. الحالة: ${firstState}. المراجعة: \u2066${due[0]}\u2069.${tailIds.length ? ` سُجّل التقييم لكل مقطع (${toLatinDigits(tailIds.length + 1)} مقاطع).` : ''}`;
      return cur;
    });
    if (!ok) return;
    const completedPlanStep = activePlanStepRef.current;
    activePlanStepRef.current = null;
    if (completedPlanStep !== null && activePlan && activePlanSteps.length) {
      const updated = completeBilQuranStep(activePlan, completedPlanStep, activePlanSteps.length);
      setActivePlan(updated);
      emitAchievement(makeEntry('bilquran_step', `${activePlan.planId}#${completedPlanStep}`, localDay(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'), String(completedPlanStep + 1)));
      message += isEn
        ? ` · Day ${toLatinDigits(completedPlanStep + 1)} portion of your Hifz plan is complete.`
        : ` · اكتمل مقرر اليوم ${toLatinDigits(completedPlanStep + 1)} من خطة الحفظ.`;
    }
    recorder.current?.discard('finished');
    setIds(null); setTailIds([]);
    setStarted(false);
    setSummary(message);
    const next = dayQueue.current.shift();
    if (next && next.ranges.length) {
      const [head, ...rest] = next.ranges;
      activePlanStepRef.current = next.kind === 'new' ? activePlan?.currentIndex ?? null : null;
      begin(next.kind === 'new' ? 'new' : 'review', false, {surah: head.surah, from: head.from, to: head.to, tail: rest});
    }
  };
  const saveLocalRecording = async () => {
    if (!ids) return;
    const savedRec = recorder.current?.recordingForSave(uid, ids.passageId, ids.sessionId);
    if (!savedRec) return;
    try {
      await saveRecording(savedRec.blob, savedRec.meta);
      if (commit(r => ({...r, recordings: [...r.recordings, savedRec.meta]}))) {
        lastRecordingId.current = savedRec.meta.id;
        recorder.current?.discard('saved');
        notify(isEn ? 'Recording saved privately on this device and linked to your passage.' : 'حُفظ التسجيل على هذا الجهاز فقط، ومرتبط بمقطعك.');
      } else await deleteRecording(savedRec.meta.id);
    } catch { notify(isEn ? 'Could not save recording on device. No audio was uploaded.' : 'تعذر حفظ التسجيل على الجهاز. لم يُرفع أي صوت.'); }
  };
  useEffect(() => () => { if (savedUrl) URL.revokeObjectURL(savedUrl); }, [savedUrl]);
  const passageRecordings = root.recordings.filter(m => ids && m.passageId === ids.passageId);

  const goPage = (delta: number) => setPageIdx(i => Math.min(pageNums.length - 1, Math.max(0, i + delta)));

  const play = async (cfg: Settings = settings) => {
    if (playing) { stopAudio(); setStatus(isEnRef.current ? 'Playback stopped.' : 'توقف التشغيل.'); return; }
    setReps(0);
    if (!verses.length) return;
    const token = ++generation.current;
    setPlaying(true);
    const cumulativeSteps = cfg.playMode === 'cumulative' ? buildCumulativeLinkSequence(verses, cfg.ayahRepeat) : null;
    try {
      for (let p = 0; p < cfg.passageRepeat; p++) {
        if (cumulativeSteps) {
          for (const step of cumulativeSteps) {
            if (token !== generation.current) return;
            const verse = step.verse;
            setPlayingAyah(verse.a); setPlayingSurah(verse.s);
            if (cfg.follow) { const idx = pageNums.indexOf(verse.p); if (idx >= 0) setPageIdx(idx); }
            const cycleSuffix = cfg.passageRepeat > 1
              ? (isEnRef.current ? ` · Passage ${toLatinDigits(p + 1)}/${toLatinDigits(cfg.passageRepeat)}` : ` · المقطع ${toLatinDigits(p + 1)}/${toLatinDigits(cfg.passageRepeat)}`)
              : '';
            setStatus(isEnRef.current
              ? (step.phase === 'solo'
                ? `Ayah ${toLatinDigits(verse.a)} (solo) · Repeat ${toLatinDigits(step.repeatIndex)}/${toLatinDigits(step.repeatTotal)}${cycleSuffix}`
                : `Link ${toLatinDigits(step.linkFromAyah)}–${toLatinDigits(step.linkToAyah)} · Ayah ${toLatinDigits(verse.a)}${cycleSuffix}`)
              : (step.phase === 'solo'
                ? `الآية ${toArabicNumber(verse.a)} (وحدها) · تكرار ${toLatinDigits(step.repeatIndex)}/${toLatinDigits(step.repeatTotal)}${cycleSuffix}`
                : `ربط ${toArabicNumber(step.linkFromAyah)}–${toArabicNumber(step.linkToAyah)} · الآية ${toArabicNumber(verse.a)}${cycleSuffix}`),
            );
            const result = await sessionAudio.playVerse({reciterId: cfg.reciterId, surah: verse.s, ayah: verse.a, title: localizedRefLabel(asset, verse.s, verse.a, verse.a, isEnRef.current), playbackRate: cfg.speed});
            if (token !== generation.current || result === 'cancelled') return;
            if (result !== 'ended') {
              setStatus(isEnRef.current
                ? (result === 'missing' ? 'Audio unavailable right now. Check your connection and try again.' : result === 'rejected-narration' ? 'This reciter does not match the displayed Hafs Mushaf text.' : 'Could not play recitation. The ayah was not skipped.')
                : (result === 'missing' ? 'الصوت غير متاح الآن. تحقق من الاتصال وأعد المحاولة.' : result === 'rejected-narration' ? 'هذا القارئ غير متوافق مع نص حفص المعروض.' : 'تعذر تشغيل التلاوة. لم نتجاوز الآية.'));
              stopAudio();
              return;
            }
          }
        } else {
          for (const verse of verses) {
            for (let a = 0; a < cfg.ayahRepeat; a++) {
              if (token !== generation.current) return;
              setPlayingAyah(verse.a); setPlayingSurah(verse.s);
              if (cfg.follow) { const idx = pageNums.indexOf(verse.p); if (idx >= 0) setPageIdx(idx); }
              setStatus(isEnRef.current
                ? `Ayah ${toLatinDigits(verse.a)} · Ayah repeat ${toLatinDigits(a + 1)}/${toLatinDigits(cfg.ayahRepeat)} · Passage ${toLatinDigits(p + 1)}/${toLatinDigits(cfg.passageRepeat)}`
                : `الآية ${toArabicNumber(verse.a)} · تكرار الآية ${toLatinDigits(a + 1)}/${toLatinDigits(cfg.ayahRepeat)} · المقطع ${toLatinDigits(p + 1)}/${toLatinDigits(cfg.passageRepeat)}`);
              const result = await sessionAudio.playVerse({reciterId: cfg.reciterId, surah: verse.s, ayah: verse.a, title: localizedRefLabel(asset, verse.s, verse.a, verse.a, isEnRef.current), playbackRate: cfg.speed});
              if (token !== generation.current || result === 'cancelled') return;
              if (result !== 'ended') {
                setStatus(isEnRef.current
                  ? (result === 'missing' ? 'Audio unavailable right now. Check your connection and try again.' : result === 'rejected-narration' ? 'This reciter does not match the displayed Hafs Mushaf text.' : 'Could not play recitation. The ayah was not skipped.')
                  : (result === 'missing' ? 'الصوت غير متاح الآن. تحقق من الاتصال وأعد المحاولة.' : result === 'rejected-narration' ? 'هذا القارئ غير متوافق مع نص حفص المعروض.' : 'تعذر تشغيل التلاوة. لم نتجاوز الآية.'));
                stopAudio();
                return;
              }
            }
          }
        }
        setReps(p + 1);
      }
      setStatus(isEnRef.current ? 'Selected playback completed.' : 'اكتمل التشغيل المحدد.');
    } finally {
      if (token === generation.current) { setPlaying(false); setPlayingAyah(null); }
    }
  };

  // عدّاد زمن التسجيل: قراءة snapshot كل نصف ثانية أثناء التسجيل فقط.
  useEffect(() => {
    if (rec.status !== 'recording') {
      setRecElapsedMs(rec.durationMs);
      return;
    }
    const read = () => setRecElapsedMs(recorder.current?.snapshot().durationMs ?? 0);
    read();
    const timer = window.setInterval(read, 500);
    return () => window.clearInterval(timer);
  }, [rec.status, rec.durationMs]);

  const dismissTip = () => {
    tipSeen.current = true;
    setTip(false);
  };

  const toggleRecord = async () => {
    const r = recorder.current;
    if (!r) { notify(isEn ? 'Recording is not supported on this device.' : 'التسجيل غير مدعوم في هذا الجهاز.'); return; }
    if (rec.status === 'recording') { r.stop(); return; }
    stopAudio();
    const result = await r.start();
    if (result === 'denied') notify(isEn ? 'Microphone access was denied. Enable it in device settings to record.' : 'لم يُسمح بالميكروفون. فعّله من إعدادات الهاتف للتسجيل.');
    else if (result === 'unsupported') notify(isEn ? 'Recording is not supported on this device.' : 'التسجيل غير مدعوم في هذا الجهاز.');
  };

  const onTouchEnd = (x: number) => {
    if (touchX.current === null) return;
    const dx = x - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 50) return;
    // في المصحف (يمين إلى يسار) تُقلب الصفحة التالية بالسحب من اليسار إلى اليمين.
    goPage(dx > 0 ? 1 : -1);
  };

  const wordClass = (s: number, a: number) => {
    const inRange = rangeKeys.has(`${s}:${a}`);
    return `qm-w${inRange ? '' : ' qm-verse-context'}${inRange && hidden ? ' is-hidden' : ''}${playingAyah === a && playingSurah === s && inRange ? ' qm-verse-playing' : ''}`;
  };
  const onWordTap = (s: number, a: number) => {
    if (stage === 'understand' && rangeKeys.has(`${s}:${a}`)) { setUSeg(Math.max(0, segs.findIndex(g => g.surah === s))); setUnderstandAyah(a); }
  };

  const taskOpened = useRef(false);
  useEffect(() => {
    if (taskOpened.current) return;
    taskOpened.current = true;
    // المفتاح القديم rabbani-hifz-pending-task-v1 اتوحّد مع PENDING_RANGE_KEY اللي بيُقرأ في readSaved.
    try { localStorage.removeItem('rabbani-hifz-pending-task-v1'); } catch { /* ignore */ }
    if (saved?.autoStart) {
      activePlanStepRef.current = typeof saved.planStepIndex === 'number' ? saved.planStepIndex : null;
      begin(saved.mode, false, {surah: saved.surah, from: saved.from, to: saved.to, tail: saved.tail ?? []});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pagesToRange = (pf: number, pt: number) => {
    const vs = asset.verses.filter(v => v.p >= pf && v.p <= pt);
    if (!vs.length) return null;
    const order: number[] = [];
    for (const v of vs) if (!order.includes(v.s)) order.push(v.s);
    const list: Seg[] = order.map(sn => { const inS = vs.filter(v => v.s === sn); return {surah: sn, from: Math.min(...inS.map(v => v.a)), to: Math.max(...inS.map(v => v.a))}; });
    return {...list[0], list, multi: list.length > 1};
  };

  const launchPlanStep = (step: BilQuranDailyStep, nextMode: Mode = 'new') => {
    if (!step.segments.length) return;
    activePlanStepRef.current = nextMode === 'new' ? step.index : null;
    const [first, ...rest] = step.segments;
    begin(nextMode, false, {surah: first.surah, from: first.from, to: first.to, tail: rest});
  };

  const applyPlanActivation = (plan: BilQuranPlanSpec, dir: BilQuranDirection, startIndex = 0) => {
    const steps = buildBilQuranDailySteps(asset, plan, dir);
    const safeStart = Math.min(Math.max(0, startIndex), Math.max(0, steps.length - 1));
    const existingSame = activePlan && activePlan.planId === plan.id && activePlan.direction === dir;
    // الخطة السابقة بتتنقل للأرشيف بتقدمها بدل ما تتمسح؛ لو الحفظ فشل التبديل مايحصلش.
    if (!existingSame && activePlan) {
      const archived = archiveBilQuranPlan(activePlan);
      if (!archived.ok) { notify(archiveFailureLabel(archived.reason, isEn)); return; }
      setArchive(archived.list);
    }
    const nowIso = new Date().toISOString();
    const nextState = saveActiveBilQuranPlan({
      planId: plan.id,
      direction: dir,
      currentIndex: safeStart,
      completedIndices: existingSame ? activePlan.completedIndices : [],
      startedAt: existingSame ? activePlan.startedAt : nowIso,
      updatedAt: nowIso,
    });
    setActivePlan(nextState);
    const targetStep = steps[safeStart];
    if (targetStep) {
      launchPlanStep(targetStep, 'new');
    } else {
      setPhase('entry');
    }
  };

  const handleActivatePlan = (plan: BilQuranPlanSpec, dir: BilQuranDirection, startIndex = 0) => {
    const existingSame = activePlan && activePlan.planId === plan.id && activePlan.direction === dir;
    if (!existingSame && activePlan && activePlan.completedIndices.length > 0) {
      setPlanConfirm({kind: 'switch', plan, dir, startIndex});
      return;
    }
    applyPlanActivation(plan, dir, startIndex);
  };

  // استئناف خطة مؤرشفة: النشطة الحالية بتتنقل للأرشيف، والمؤرشفة بترجع بتقدمها.
  const resumeArchivedPlan = (entry: ArchivedBilQuranPlan) => {
    if (activePlan) {
      const archived = archiveBilQuranPlan(activePlan);
      if (!archived.ok) { notify(archiveFailureLabel(archived.reason, isEn)); return; }
      setArchive(archived.list);
    }
    saveActiveBilQuranPlan({
      planId: entry.planId,
      direction: entry.direction,
      currentIndex: entry.currentIndex,
      completedIndices: entry.completedIndices,
      startedAt: entry.startedAt,
      updatedAt: new Date().toISOString(),
    });
    setArchive(removeArchivedBilQuranPlan(entry.planId, entry.direction));
    setActivePlan(loadActiveBilQuranPlan());
  };

  if (!started) {
    const pageInfo = rangeKind === 'page' ? pagesToRange(pageFrom, pageTo) : null;
    const confirmRange = () => {
      activePlanStepRef.current = null;
      if (rangeKind === 'ayah') {
        const keep = tail.length > 0 && saved && surah === saved.surah && from === saved.from && to === saved.to;
        begin(mode, false, {surah, from, to, tail: keep ? tail : []});
        return;
      }
      if (pageFrom < 1 || pageTo > 604 || pageTo < pageFrom || !pageInfo) { setValidation(isEn ? 'Enter valid page numbers from 1 to 604, with the end page greater than or equal to the start page.' : 'اختر صفحات صحيحة من ١ إلى ٦٠٤، ونهاية المدى بعد البداية أو تساويها.'); return; }
      begin(mode, false, {surah: pageInfo.surah, from: pageInfo.from, to: pageInfo.to, tail: pageInfo.list.slice(1)});
    };
    const activePlanCopy = activePlanSpec ? bilQuranPlanCopy(activePlanSpec, isEn) : null;
    const completedSteps = activePlan?.completedIndices.length ?? 0;
    const daySet = activePlan && activeCurrentStep
      ? buildDaySet({
        root: loadMasteryState(),
        newRanges: activeCurrentStep.segments.map(seg => ({surah: seg.surah, from: seg.from, to: seg.to})),
        linkRanges: (() => {
          const previous = activePlanSteps[activePlan.currentIndex - 1];
          return previous ? previous.segments.map(seg => ({surah: seg.surah, from: seg.from, to: seg.to})) : [];
        })(),
      })
      : null;
    const startDaySet = () => {
      const [first, ...rest] = daySet?.items ?? [];
      if (!first || !first.ranges.length) return;
      dayQueue.current = rest;
      const [head, ...tail] = first.ranges;
      activePlanStepRef.current = first.kind === 'new' ? activePlan?.currentIndex ?? null : null;
      begin(first.kind === 'new' ? 'new' : 'review', false, {surah: head.surah, from: head.from, to: head.to, tail});
    };
    return <section className="hf-screen hf-entry" dir={isEn ? 'ltr' : 'rtl'} aria-label={isEn ? 'Hifz & Mastery Mushaf' : 'مصحف الحفظ والإتقان'}>
      <header className="hf-entry-head">
        <button type="button" className="hf-icon-btn" aria-label={isEn ? 'Back' : 'رجوع'} onClick={() => { if (phase !== 'entry') { setPhase('entry'); setValidation(''); } else (onExit ? onExit() : window.history.back()); }}>{isEn ? <ChevronLeft size={22}/> : <ChevronRight size={22}/>}</button>
        <strong>{isEn ? 'Hifz & Mastery Mushaf' : 'مصحف الحفظ والإتقان'}</strong>
      </header>
      {planConfirm && <div className="hf-sheet-wrap" role="dialog" aria-modal="true" aria-label={planConfirm.kind === 'stop' ? (isEn ? 'Pause plan?' : 'إيقاف الخطة؟') : (isEn ? 'Switch plan?' : 'تبديل الخطة؟')}>
        <button type="button" className="hf-sheet-scrim" aria-label={isEn ? 'Back' : 'رجوع'} onClick={() => setPlanConfirm(null)}/>
        <div className="hf-sheet hf-ask">
          <h3>{planConfirm.kind === 'stop' ? (isEn ? 'Pause Plan?' : 'إيقاف الخطة؟') : (isEn ? 'Switch Plan?' : 'تبديل الخطة؟')}</h3>
          {planConfirm.kind === 'stop'
            ? <>
              <p>{isEn
                ? `The plan moves to the archive with its ${completedStepsLabel(completedSteps, true)}, and you can resume it whenever you want.`
                : <>الخطة بتتنقل للأرشيف ومعاها {completedStepsLabel(completedSteps, false)}، وتقدر تستأنفها وقت ما تحب.</>}</p>
              <p>{isEn ? 'Your log and your mastery are unaffected: they are tied to the verses, not to the plan.' : 'سجلك وحفظك مش بيتأثروا: مربوطين بالآيات مش بالخطة.'}</p>
            </>
            : <>
              <p>{isEn
                ? `The current plan moves to the archive with its ${completedStepsLabel(completedSteps, true)}, and you can resume it whenever you want.`
                : <>الخطة الحالية بتتنقل للأرشيف ومعاها {completedStepsLabel(completedSteps, false)}، وتقدر تستأنفها وقت ما تحب.</>}</p>
              <p>{isEn ? 'Your log and your mastery are unaffected: they are tied to the verses, not to the plan.' : 'سجلك وحفظك مش بيتأثروا: مربوطين بالآيات مش بالخطة.'}</p>
              <p>{isEn ? `${planConfirm.plan.title} starts from day one.` : <>هتبدأ {planConfirm.plan.title} من اليوم الأول.</>}</p>
            </>}
          <button type="button" className="hf-ok" onClick={() => {
            const next = planConfirm;
            setPlanConfirm(null);
            if (next.kind === 'stop') {
              const archived = archiveBilQuranPlan(activePlan);
              if (!archived.ok) { notify(archiveFailureLabel(archived.reason, isEn)); return; }
              setArchive(archived.list); clearActiveBilQuranPlan(); setActivePlan(null);
            }
            else applyPlanActivation(next.plan, next.dir, next.startIndex);
          }}>{planConfirm.kind === 'stop' ? (isEn ? 'Pause Plan' : 'أوقف الخطة') : (isEn ? 'Switch Anyway' : 'كمّل التبديل')}</button>
          <button type="button" className="hf-ghost" onClick={() => setPlanConfirm(null)}>{isEn ? 'Back' : 'رجوع'}</button>
        </div>
      </div>}
      {phase === 'entry' ? <div className="hf-entry-body">
        {summary && <div className="qm-notice" role="status">{summary}</div>}

        {activePlan && activePlanSpec && activePlanCopy && activeCurrentStep && (
          <section className="hf-active-plan" aria-label={isEn ? 'My Active Hifz Plan' : 'خطتي النشطة في الحفظ'}>
            <div className="hf-active-plan-head">
              <span className="hf-plan-kicker">
                {isEn
                  ? `Active Plan · ${bilQuranDirectionLabel(activePlan.direction, true)}`
                  : `خطتي المعتمدة · ${activePlan.direction === 'nas' ? 'من الناس ← البقرة' : 'من البقرة ← الناس'}`}
              </span>
              <strong>{planHeadline(activePlanCopy.title, activePlanCopy.durationLabel, isEn)}</strong>
              <p className="hf-active-plan-meta">
                {isEn
                  ? `Day ${toLatinDigits(activeCurrentStep.dayNumber)} of ${toLatinDigits(activePlanSteps.length)} · ${toLatinDigits(activePlan.completedIndices.length)} portions completed${activeCurrentStep.isWeeklyMilestone ? ' · Weekly linking milestone' : ''}`
                  : <>اليوم {toLatinDigits(activeCurrentStep.dayNumber)} من {toLatinDigits(activePlanSteps.length)}{' · '}{completedPortionsLabel(activePlan.completedIndices.length, false)}{activeCurrentStep.isWeeklyMilestone ? ' · محطة ربط أسبوعي' : ''}</>}
              </p>
            </div>
            <div className="hf-plan-progress" aria-hidden="true">
              <div style={{width: `${Math.min(100, Math.round((activePlan.completedIndices.length / Math.max(1, activePlanSteps.length)) * 100))}%`}}/>
            </div>
            <div className="hf-day-set">
              <h3>{isEn ? 'Today’s set' : 'مجموعة اليوم'}</h3>
              <ul>
                {daySet?.items.map(item => {
                  const multi = item.ranges.length > 1;
                  const open = expandedSet === item.kind;
                  const rangeList = item.ranges.map(range => localizedRefLabel(asset, range.surah, range.from, range.to, isEn)).join(' · ');
                  if (!multi) return <li key={item.kind}>
                    <span>{daySetKindLabel(item.kind, isEn)}</span>
                    <small>{rangeList}</small>
                    <b>{versesLabel(item.verseCount, isEn)}</b>
                  </li>;
                  return <li key={item.kind} className="hf-day-set-multi">
                    <span>{daySetKindLabel(item.kind, isEn)}</span>
                    <button type="button" className="hf-day-set-more" aria-expanded={open} onClick={() => setExpandedSet(open ? null : item.kind)}>
                      {segmentsLabel(item.ranges.length, isEn)} · {versesLabel(item.verseCount, isEn)}
                    </button>
                    {open && <small className="hf-day-set-ranges">{rangeList}</small>}
                  </li>;
                })}
              </ul>
              {spread > 0 && <p className="hf-list-sub">{isEn
                ? `${toLatinDigits(spread)} due passages were spread over the coming days so today stays doable.`
                : <>اتوزّع {toLatinDigits(spread)} مستحق على الأيام الجاية عشان يوم النهاردة يفضل مقدور عليه.</>}</p>}
              {daySet && daySet.deferred > 0 && <p className="hf-list-sub">{isEn
                ? `${toLatinDigits(daySet.deferred)} due passages are still waiting: the schedule could not move them.`
                : <>فضل {toLatinDigits(daySet.deferred)} مستحق مستني: ماقدرناش نحرّك مواعيدهم.</>}</p>}
            </div>
            <div className="hf-active-plan-actions">
              <button type="button" className="hf-ok" onClick={startDaySet}>
                {isEn ? 'Start' : 'ابدأ'}
              </button>
            </div>

          </section>
        )}

        <p className="hf-mode-line">
          <span>{activePlan ? (isEn ? 'Or start a mode on its own:' : 'أو ابدأ وضعًا لوحده:') : (isEn ? 'Start:' : 'ابدأ:')}</span>
          <button type="button" className="hf-link" onClick={() => { activePlanStepRef.current = null; setMode('new'); setPhase('range'); setValidation(''); }}>{isEn ? 'Free Memorize' : 'حفظ حر'}</button>
          <span className="hf-mode-dot" aria-hidden="true">·</span>
          <button type="button" className="hf-link" onClick={() => { activePlanStepRef.current = null; setMode('review'); setPhase('range'); setValidation(''); }}>{isEn ? 'Revise' : 'مراجعة'}</button>
        </p>

        {saved?.started && <button type="button" className="hf-link" onClick={() => { setSurah(saved.surah); setFrom(saved.from); setTo(saved.to); setTail(saved.tail ?? []); setTailIds(saved.tailIds ?? []); setPageIdx(saved.page); begin(saved.mode, true, undefined); }}>
          {isEn ? 'Resume where you left off: ' : 'تابع من حيث توقفت: '}{[{surah: saved.surah, from: saved.from, to: saved.to}, ...(saved.tail ?? [])].map(g => localizedRefLabel(asset, g.surah, g.from, g.to, isEn)).join(' + ')}
        </button>}

        <button type="button" className="hf-plans-row" onClick={() => setPhase('plans')}>
          <span>{isEn ? 'My Plans' : 'خططي'}</span>
          {isEn ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
        </button>

        {onDetailed && <button type="button" className="hf-link" data-hifz-detailed onClick={onDetailed}>{isEn ? 'Detailed Session: Listen, Repeat & Recite Step by Step' : 'الجلسة المفصّلة: استماع وتكرار وتسميع خطوة بخطوة'}</button>}
      </div> : phase === 'plans' ? <div className="hf-entry-body">
        <BilQuranPlansBrowser asset={asset} activePlan={activePlan} onActivatePlan={handleActivatePlan}/>

        {archive.length > 0 && <section className="qm-notice" aria-label={isEn ? 'Archived plans' : 'خطط في الأرشيف'}>
          <h3>{isEn ? 'Archived Plans' : 'خطط في الأرشيف'}</h3>
          {archive.map(entry => {
            const spec = findBilQuranPlan(entry.planId);
            if (!spec) return null;
            const copy = bilQuranPlanCopy(spec, isEn);
            return <div className="hf-archive-row" key={`${entry.planId}-${entry.direction}`}>
              <div>
                <strong>{copy.title}</strong>
                <small className="hf-list-sub">{isEn
                  ? `${bilQuranDirectionLabel(entry.direction, true)} · ${completedPortionsLabel(entry.completedIndices.length, true)}`
                  : `${entry.direction === 'nas' ? 'من الناس ← البقرة' : 'من البقرة ← الناس'} · ${completedPortionsLabel(entry.completedIndices.length, false)}`}</small>
              </div>
              <button type="button" className="hf-ghost" onClick={() => resumeArchivedPlan(entry)}>{isEn ? 'Resume' : 'استئناف'}</button>
            </div>;
          })}
        </section>}

        {activePlan && <div className="hf-secondary">
          <button type="button" className="hf-chip" disabled={activePlan.currentIndex <= 0} onClick={() => setActivePlan(saveActiveBilQuranPlan({...activePlan, currentIndex: Math.max(0, activePlan.currentIndex - 1)}))}>{isEn ? 'Previous Portion' : 'المقرر السابق'}</button>
          <button type="button" className="hf-chip" disabled={activePlan.currentIndex >= activePlanSteps.length - 1} onClick={() => setActivePlan(saveActiveBilQuranPlan({...activePlan, currentIndex: Math.min(activePlanSteps.length - 1, activePlan.currentIndex + 1)}))}>{isEn ? 'Next Portion' : 'المقرر التالي'}</button>
        </div>}
        {activePlan && <button type="button" className="hf-link hf-link-quiet" onClick={() => { if (completedSteps > 0) { setPlanConfirm({kind: 'stop'}); return; } clearActiveBilQuranPlan(); setActivePlan(null); }}>
          {isEn ? 'Pause Plan' : 'إيقاف الخطة'}
        </button>}

        {state && onState && <Suspense fallback={null}>
          <QuranPlansCard asset={asset} state={state} onState={onState} notify={notify} onOpen={onOpenSection ?? (() => {})} onOpenHifz={openPendingRange}/>
          <details className="hf-old-logs">
            <summary>{isEn ? 'Previous Plans & Logs (Preserved)' : 'الخطط والسجلات السابقة (محفوظة دون تغيير)'}</summary>
            <QuranJourney asset={asset} state={state} onOpen={onOpenSection ?? (() => {})}/>
            <QuranMemorization asset={asset} state={state} onState={onState} notify={notify}/>
            <QuranRevision asset={asset} state={state} onState={onState} notify={notify}/>
          </details>
        </Suspense>}
      </div> : <div className="hf-entry-body">
        <div className="hf-range-card">
          <h2>{mode === 'review' ? (isEn ? 'Revision' : 'مراجعة') : (isEn ? 'Memorize' : 'حفظ')}: {isEn ? 'Select Passage' : 'حدّد المقطع'}</h2>
          <div className="hf-seg" role="tablist">
            <button type="button" role="tab" aria-selected={rangeKind === 'ayah'} className={rangeKind === 'ayah' ? 'on' : ''} onClick={() => setRangeKind('ayah')}>{isEn ? 'By Ayahs' : 'بالآيات'}</button>
            <button type="button" role="tab" aria-selected={rangeKind === 'page'} className={rangeKind === 'page' ? 'on' : ''} onClick={() => setRangeKind('page')}>{isEn ? 'By Pages' : 'بالصفحات'}</button>
          </div>
          {rangeKind === 'ayah' ? <div className="hf-fields">
            <label className="hf-wide">{isEn ? 'Surah' : 'السورة'}<select value={surah} onChange={e => { const n = Number(e.target.value); setSurah(n); setFrom(1); setTo(Math.min(3, asset.surahs.find(x => x.n === n)?.ayahs ?? 1)); }}>
              {asset.surahs.map(x => <option key={x.n} value={x.n}>{toLatinDigits(x.n)}. {surahDisplayName(asset, x.n, isEn)}</option>)}
            </select></label>
            <label>{isEn ? 'From Ayah' : 'من الآية'}<input type="number" inputMode="numeric" min={1} max={max} value={from} onChange={e => setFrom(Number(e.target.value))}/></label>
            <label>{isEn ? 'To Ayah' : 'إلى الآية'}<input type="number" inputMode="numeric" min={from} max={max} value={to} onChange={e => setTo(Number(e.target.value))}/></label>
            {tail.length > 0 && saved && surah === saved.surah && from === saved.from && to === saved.to && <p className="hf-hint hf-wide">{[{surah, from, to}, ...tail].map(g => localizedRefLabel(asset, g.surah, g.from, g.to, isEn)).join(' + ')}{isEn ? ' · All passages open together.' : ' · تُفتح كل المقاطع معًا.'}</p>}
          </div> : <div className="hf-fields">
            <label>{isEn ? 'From Page' : 'من صفحة'}<input type="number" inputMode="numeric" min={1} max={604} value={pageFrom} onChange={e => { const v = Number(e.target.value); setPageFrom(v); if (pageTo < v) setPageTo(v); }}/></label>
            <label>{isEn ? 'To Page' : 'إلى صفحة'}<input type="number" inputMode="numeric" min={pageFrom} max={604} value={pageTo} onChange={e => setPageTo(Number(e.target.value))}/></label>
            <p className="hf-hint hf-wide">{pageInfo ? `${pageInfo.list.map(g => localizedRefLabel(asset, g.surah, g.from, g.to, isEn)).join(' + ')}${pageInfo.multi ? (isEn ? ' · These pages span multiple surahs; each surah is tracked as its own passage within one session.' : ' · الصفحات تعبر أكثر من سورة، وتُسجَّل كل سورة كمقطع مستقل ضمن جلسة واحدة.') : ''}` : (isEn ? 'Enter a valid page number (1–604). For a single page, enter the same number in both fields.' : 'أدخل رقم صفحة صحيحًا. للصفحة الواحدة اكتب الرقم نفسه في الخانتين.')}</p>
          </div>}
          {validation && <p role="alert" className="qm-error">{validation}</p>}
          <button type="button" className="hf-ok" onClick={confirmRange}>{isEn ? 'Start' : 'موافق'}</button>
        </div>
      </div>}
    </section>;
  }

  const label = segs.map(g => localizedRefLabel(asset, g.surah, g.from, g.to, isEn)).join(' + ');
  const stepNo = Math.max(0, steps.indexOf(stage)) + 1;
  const isRepStep = stage === 'listen' || stage === 'memorize' || stage === 'connect';
  const activeStepLabels = isEn ? STEP_LABEL_EN : STEP_LABEL;
  const activeStepTips = isEn ? STEP_TIP_EN : STEP_TIP;
  const activeLegend = isEn ? BUTTON_LEGEND_EN : BUTTON_LEGEND;
  const stepTitle = `${toLatinDigits(stepNo)} - ${activeStepLabels[stage]}`;
  const stepCount = isRepStep ? ` (${toLatinDigits(reps)} - ${toLatinDigits(settings.passageRepeat)})` : '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  const dayKey = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return localDay(d, tz); };
  const confirmSchedule = () => {
    if (schedLock.current || !session || !ids) return;
    const date = schedDate || dayKey(1);
    if (date < dayKey(0) || !/^\d{2}:\d{2}$/.test(schedTime) || (date === dayKey(0) && schedTime <= new Date().toTimeString().slice(0, 5))) { setSchedErr(isEn ? 'Choose an upcoming date and time.' : 'اختر يومًا ووقتًا قادمين.'); return; }
    if (!onTasks || !onTaskSchedules) { setSchedErr(isEn ? 'Could not access tasks. Please reopen the page.' : 'تعذر الوصول إلى المهام. أعد فتح الصفحة.'); return; }
    schedLock.current = true; setSchedBusy(true); setSchedErr('');
    const taskId = `quran-recite-${ids.passageId}-${date}-${schedTime}`;
    const title = isEn ? `Recite ${label}` : `تسميع ${label}`;
    const sourceLabel = isEn ? 'Hifz & Mastery Mushaf' : 'مصحف الحفظ والإتقان';
    if (!(tasks ?? []).some(t => t.id === taskId)) onTasks([...(tasks ?? []), {id: taskId, title, period: 'daily', done: false, optional: false, scheduledDate: date, sourceLabel, hifz: {passageId: ids.passageId, sessionId: session.id, surah, from, to, ...(tail.length ? {tail} : {})}}]);
    onTaskSchedules({...(taskSchedules ?? {}), [taskId]: {confirmedDate: date, confirmedTime: schedTime, title, sourceLabel, notifyEnabled: true}});
    const now = new Date().toISOString();
    const ok = commit(r => {
      const prev = r.schedules.find(x => x.passageId === ids.passageId);
      if (prev && prev.scheduledSessionId === session.id && prev.dueDate === date && prev.dueTime === schedTime) return r;
      const item = {...(prev ?? {passageId: ids.passageId, timezone: tz, intervalIndex: 0, lapses: 0, deferrals: [] as {date: string; reason: string}[]}), dueDate: date, dueTime: schedTime, scheduledSessionId: session.id, deferrals: [...(prev?.deferrals ?? []), {date, reason: 'recitation scheduled by learner'}], updatedAt: now};
      const more = tailIds.map(t => { const p = r.schedules.find(x => x.passageId === t.passageId); return {...(p ?? {passageId: t.passageId, timezone: tz, intervalIndex: 0, lapses: 0, deferrals: [] as {date: string; reason: string}[]}), dueDate: date, dueTime: schedTime, scheduledSessionId: t.sessionId, updatedAt: now}; });
      const merged = [prev ? item : item, ...more];
      const kept = r.schedules.filter(x => !merged.some(m => m.passageId === x.passageId));
      const interrupted = allIds().reduce((list, id) => { const ss = list.find(x => x.id === id.sessionId); return ss && !ss.endedAt ? upsert(list, interruptSession(ss)) : list; }, r.sessions);
      return {...r, sessions: interrupted, schedules: [...kept, ...merged], updatedAt: now};
    });
    setSchedBusy(false);
    if (!ok) { schedLock.current = false; setSchedErr(isEn ? 'Could not save the schedule on this device. Please try again.' : 'تعذر حفظ الموعد على هذا الجهاز. أعد المحاولة.'); return; }
    stopAudio();
    setSummary(isEn
      ? `Recitation scheduled for ${date} at ${schedTime}; it will appear in Today’s Revisions.`
      : `جُدول التسميع يوم ${date} الساعة ${schedTime}، وسيظهر في «مراجعة اليوم».`);
    setStarted(false); setAsk(false); setSched(false); setPhase('entry'); schedLock.current = false;
  };
  const next = () => {
    if (!session || session.endedAt || stage === 'assess') return;
    stopAudio();
    if (rec.status === 'recording') recorder.current?.stop();
    commit(r => ({...r, sessions: allIds().reduce((list, id) => { const ss = list.find(x => x.id === id.sessionId); return ss && !ss.endedAt && ss.stage === session.stage ? upsert(list, advanceStage(ss)) : list; }, r.sessions)}));
  };
  const toggleHidden = () => {
    if (hidden && stage === 'recite') helpRef.current = [...helpRef.current, {kind: 'reveal_all', surah, at: new Date().toISOString()} as RecallHelpEvent];
    setHidden(h => !h);
  };
  const openSheet = () => { setRq(''); setDraft({from, to, settings}); setSheet(true); };
  const applySheet = () => {
    const cfg = {...draft.settings, passageRepeat: Math.max(1, draft.settings.passageRepeat), ayahRepeat: Math.max(1, draft.settings.ayahRepeat)};
    setSettings(cfg);
    if (draft.from !== from || draft.to !== to) {
      if (draft.to < draft.from || draft.from < 1 || draft.to > max) { notify(isEn ? 'Invalid ayah range.' : 'النطاق غير صحيح.'); return; }
      stopAudio();
      if (session && !session.endedAt) commit(r => ({...r, sessions: upsert(r.sessions, interruptSession(session))}));
      if (!begin(mode, false, {surah, from: draft.from, to: draft.to})) return;
      setSheet(false);
      setStatus(isEn ? 'Passage updated and a new session started. Tap Play.' : 'تغيّر المقطع وبدأت جلسة جديدة له. اضغط التشغيل.');
      return;
    }
    setSheet(false);
    void play(cfg);
  };
  const stepper = (key: 'ayahRepeat' | 'passageRepeat', title: string) => <div className="hf-field"><span>{title}</span><div className="hf-stepper">
    <button type="button" aria-label={isEn ? `Increase ${title}` : `زيادة ${title}`} onClick={() => setDraft(d => ({...d, settings: {...d.settings, [key]: Math.min(50, d.settings[key] + 1)}}))}><Plus size={18}/></button>
    <b>{toLatinDigits(draft.settings[key])}</b>
    <button type="button" aria-label={isEn ? `Decrease ${title}` : `إنقاص ${title}`} onClick={() => setDraft(d => ({...d, settings: {...d.settings, [key]: Math.max(1, d.settings[key] - 1)}}))}><Minus size={18}/></button>
  </div></div>;
  const ayahOptions = Array.from({length: max}, (_, i) => i + 1);

  return <section className="hf-screen hf-reading" dir={isEn ? 'ltr' : 'rtl'} aria-label={isEn ? 'Hifz on Mushaf Page' : 'الحفظ على صفحة المصحف'}>
    <header className="hf-top">
      <button type="button" className="hf-icon-btn" aria-label={isEn ? 'Close session' : 'إغلاق الجلسة'} onClick={leave}><X size={22}/></button>
      <strong className="hf-title">{segs.length > 2
        ? (isEn
          ? `${surahDisplayName(asset, segs[0].surah, true)} → ${surahDisplayName(asset, segs[segs.length - 1].surah, true)} (${toLatinDigits(segs.length)} surahs)`
          : `${surahInfo(asset, segs[0].surah)?.name} ← ${surahInfo(asset, segs[segs.length - 1].surah)?.name} (${toLatinDigits(segs.length)} سور)`)
        : label}</strong>
      <span className="hf-top-actions">
        <button type="button" className="hf-icon-btn" aria-label={hidden ? (isEn ? 'Show text' : 'إظهار النص') : (isEn ? 'Hide text' : 'إخفاء النص')} aria-pressed={hidden} onClick={toggleHidden}>{hidden ? <Eye size={20}/> : <EyeOff size={20}/>}</button>
        {rec.status === 'recording' && (
          <span className="hf-rec-timer" dir="ltr" role="status" aria-label={isEn ? 'Recording' : 'جارٍ التسجيل'}>
            <i aria-hidden="true"/> {clockOf(recElapsedMs)}
          </span>
        )}
        <button type="button" className={`hf-icon-btn${rec.status === 'recording' ? ' rec' : ''}`} aria-label={rec.status === 'recording' ? (isEn ? 'Stop recording' : 'إيقاف التسجيل') : (isEn ? 'Record recitation' : 'تسجيل التسميع')} onClick={() => void toggleRecord()}><Mic size={20}/></button>
        <button type="button" className="hf-icon-btn" aria-label={isEn ? 'Playback settings' : 'إعدادات التشغيل'} onClick={openSheet}><Settings2 size={20}/></button>
      </span>
    </header>
    <div className="hf-pagearea">
    <article className="qm-card qm-mushaf-card hifz-page"
      onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={e => onTouchEnd(e.changedTouches[0].clientX)}>
      {activePage != null && <div className="qm-page-bar">
        <span>{isEn
          ? `Mushaf Page ${toLatinDigits(activePage)}${pageNums.length > 1 ? ` · ${toLatinDigits(safeIdx + 1)}/${toLatinDigits(pageNums.length)} of your passage` : ''}`
          : `صفحة ${toArabicNumber(activePage)} من المصحف${pageNums.length > 1 ? ` · ${toLatinDigits(safeIdx + 1)}/${toLatinDigits(pageNums.length)} من مقطعك` : ''}`}</span>
        <span className="qm-page-nav">
          <button type="button" aria-label={isEn ? 'Previous Page' : 'الصفحة السابقة'} disabled={safeIdx <= 0} onClick={() => goPage(-1)}>{isEn ? <ChevronLeft size={18}/> : <ChevronRight size={18}/>}</button>
          <button type="button" aria-label={isEn ? 'Next Page' : 'الصفحة التالية'} disabled={safeIdx >= pageNums.length - 1} onClick={() => goPage(1)}>{isEn ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}</button>
        </span>
      </div>}
      {pageLines ? <div className="qm-lines-scroll" dir="rtl" lang="ar" data-no-translate="true"><div className="qm-lines" dir="rtl" lang="ar" data-no-translate="true" ref={linesRef}>
        {pageLines.map((line, li) => {
          const f = line[0];
          const lastW = line[line.length - 1];
          const surahEnd = lastW.last && lastW.a === (surahInfo(asset, lastW.s)?.ayahs ?? -1);
          const head = f.a === 1 && f.w === 0;
          return <div key={li} className="qm-line-wrap">
            {head && <div className="qm-surah-head" dir="rtl" lang="ar" data-no-translate="true"><span className="mf-surah-band-inner">سُورَةُ {surahInfo(asset, f.s)?.name ?? ''}</span></div>}
            {head && showsBasmala(f.s) && basmala && <div className="qm-basmala-line" dir="rtl" lang="ar" data-no-translate="true">{basmala}</div>}
            <div className={`qm-line${surahEnd || activePage === 1 ? ' qm-line-center' : ''}`}>
              {line.map(word => <span key={`${word.a}:${word.w}`} className={wordClass(word.s, word.a)} onClick={() => onWordTap(word.s, word.a)}>
                <span className="qm-w-text">{word.text}</span>{word.last && <span className="quran-verse-marker">{word.marker}</span>}
              </span>)}
            </div>
          </div>;
        })}
      </div></div> : <p className="qm-mushaf-flow" dir="rtl" lang="ar" data-no-translate="true">
        {asset.verses.filter(v => v.p === activePage).map(v => <span key={`${v.s}:${v.a}`} className="qm-verse-inline">
          {verseBody(v.t).split(/\s+/).filter(Boolean).map((w, i) => <span key={i} className={wordClass(v.s, v.a)} onClick={() => onWordTap(v.s, v.a)}><span className="qm-w-text">{w}</span>{' '}</span>)}
          <span className="quran-verse-marker">{verseMarker(v.t) || `۝${toArabicNumber(v.a)}`}</span>{' '}
        </span>)}
      </p>}
    </article>
      {status && <p className="hf-status" role="status">{status}</p>}
      {rec.status === 'denied' && <p role="alert" className="qm-error">{isEn ? 'Microphone access was denied. Enable it in device settings.' : 'لم يُسمح بالميكروفون. فعّله من إعدادات الهاتف.'}</p>}
    </div>
    {tip && <button type="button" className="hf-scrim" aria-label={isEn ? 'Dismiss guide' : 'إغلاق الشرح'} onClick={dismissTip}/>}
    <footer className="hf-bottom">
      {rec.status === 'stopped' && rec.url && <div className="hf-rec">
        <audio controls src={rec.url}/>
        <div><button type="button" onClick={() => void saveLocalRecording()}>{isEn ? 'Save Recording on Device' : 'حفظ التسجيل على الجهاز'}</button><button type="button" onClick={() => recorder.current?.discard('dismissed')}>{isEn ? 'Discard' : 'حذف المؤقت'}</button></div>
      </div>}
      <div className="hf-strip">
        {stage === 'assess' ? <div className="hf-assess"><strong>{stepTitle}: {isEn ? 'How was your recall?' : 'كيف كان استرجاعك؟'}</strong><div>{ASSESSMENT_LABELS.map(l => <button key={l.value} type="button" onClick={() => finish(l.value)}>{assessmentLabel(l.value, isEn)}</button>)}</div></div> : <>
          {stage === 'understand'
            ? <button type="button" className="hf-step" onClick={() => setListSheet(true)}><BookOpen size={26}/><span>{isEn ? 'Open Tafsir' : 'الذهاب إلى التفسير'}</span></button>
            : stage === 'recite'
              ? <div className="hf-step hf-recite"><span>{stepTitle}</span><button type="button" className="hf-chip" aria-pressed={hidden} onClick={toggleHidden}>{hidden ? <Eye size={18}/> : <EyeOff size={18}/>}{hidden ? (isEn ? 'Show Ayahs' : 'إظهار الآيات') : (isEn ? 'Hide Ayahs' : 'إخفاء الآيات')}</button><button type="button" className="hf-chip" onClick={() => void toggleRecord()}><Mic size={18}/>{rec.status === 'recording' ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Record' : 'تسجيل')}</button></div>
              : stage === 'memorize'
                ? <div className="hf-step hf-counter"><button type="button" className="hf-plus" aria-label={isEn ? 'Count a repetition' : 'عدّ تكرارًا'} onClick={() => setReps(n => n + 1)}><Plus size={22}/></button><i/><span>{stepTitle} ({toLatinDigits(reps)})</span></div>
                : <button type="button" className="hf-step" aria-pressed={playing} aria-haspopup={playing ? undefined : 'dialog'} onClick={() => { if (playing) void play(); else openSheet(); }}>{playing ? <Square size={22}/> : <Play size={24}/>}<i/><span>{stepTitle}{stepCount}</span></button>}
          <button type="button" className="hf-next" onClick={next}>{isEn ? 'Next' : 'التالي'}</button>
        </>}
      </div>
      {tip && <div className="hf-tip" role="note"><i/><h3>{stage === 'understand' ? (isEn ? 'Tafsir' : 'التفسير') : activeStepLabels[stage]}</h3><p>{activeStepTips[stage]}</p><ul className="hf-legend" aria-label={isEn ? 'Button guide' : 'دليل الأزرار'}>{activeLegend.map(line => <li key={line.key}><b>{line.key}</b> {line.text}{line.extra && <span className="hf-legend-extra">{line.extra}</span>}.</li>)}</ul><button type="button" className="hf-tip-ok" onClick={dismissTip}>{isEn ? 'Got It' : 'فهمت'}</button></div>}
    </footer>

    {ask && stage === 'recite' && <div className="hf-sheet-wrap" role="dialog" aria-modal="true" aria-label={isEn ? 'Ready to recite now?' : 'هل تريد التسميع الآن؟'}>
      <div className="hf-sheet-scrim"/>
      <div className="hf-sheet hf-ask">
        {!sched ? <>
          <h3>{isEn ? 'Ready to recite now?' : 'هل تريد التسميع الآن؟'}</h3>
          <p>{isEn ? 'Recite the passage from memory now, or schedule a reminder at a time that works for you.' : 'سمّع المقطع من حفظك بعد الخطوات السابقة، أو حدّد موعدًا يناسبك.'}</p>
          <button type="button" className="hf-ok" onClick={() => setAsk(false)}>{isEn ? 'Yes, Start Reciting' : 'نعم، ابدأ التسميع'}</button>
          <button type="button" className="hf-ghost" onClick={() => { setSched(true); setSchedDate(dayKey(1)); }}>{isEn ? 'No, Schedule for Later' : 'لا، جدولة التسميع'}</button>
        </> : <>
          <h3>{isEn ? 'Schedule Recitation' : 'جدولة التسميع'}</h3>
          <p className="hf-list-sub">{label}</p>
          <div className="hf-speeds">{(isEn
            ? [['Today', 0], ['Tomorrow', 1], ['In 3 Days', 3], ['In 1 Week', 7]]
            : [['اليوم', 0], ['غدًا', 1], ['بعد 3 أيام', 3], ['بعد أسبوع', 7]]).map(([n, o]) => <button key={n as string} type="button" className={schedDate === dayKey(o as number) ? 'on' : ''} onClick={() => setSchedDate(dayKey(o as number))}>{n}</button>)}</div>
          <div className="hf-pair">
            <label className="hf-field"><span>{isEn ? 'Date' : 'اليوم'}</span><input type="date" min={dayKey(0)} value={schedDate} onChange={e => setSchedDate(e.target.value)}/></label>
            <label className="hf-field"><span>{isEn ? 'Time' : 'الوقت'}</span><input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)}/></label>
          </div>
          {schedErr && <p role="alert" className="qm-error">{schedErr}</p>}
          <button type="button" className="hf-ok" disabled={schedBusy} onClick={confirmSchedule}>{isEn ? 'Confirm Schedule' : 'تأكيد الجدولة'}</button>
          <button type="button" className="hf-ghost" onClick={() => setSched(false)}>{isEn ? 'Back' : 'رجوع'}</button>
        </>}
      </div>
    </div>}

    {sheet && <div className="hf-sheet-wrap" role="dialog" aria-modal="true" aria-label={isEn ? 'Playback Settings' : 'إعدادات التشغيل'}>
      <button type="button" className="hf-sheet-scrim" aria-label={isEn ? 'Close' : 'إغلاق'} onClick={() => setSheet(false)}/>
      <div className="hf-sheet">
        <button type="button" className="hf-icon-btn hf-sheet-x" aria-label={isEn ? 'Close' : 'إغلاق'} onClick={() => setSheet(false)}><X size={26}/></button>
        <p className="hf-sheet-surah">{surahDisplayName(asset, surah, isEn)}</p>
        <div className="hf-pair">
          <div className="hf-field"><span>{isEn ? 'From Ayah' : 'من الآية'}</span><select aria-label={isEn ? 'From Ayah' : 'من الآية'} disabled={tail.length > 0} value={draft.from} onChange={e => { const v = Number(e.target.value); setDraft(d => ({...d, from: v, to: Math.max(d.to, v)})); }}>{ayahOptions.map(n => <option key={n} value={n}>{n}</option>)}</select></div>
          <div className="hf-field"><span>{isEn ? 'To Ayah' : 'إلى الآية'}</span><select aria-label={isEn ? 'To Ayah' : 'إلى الآية'} disabled={tail.length > 0} value={draft.to} onChange={e => setDraft(d => ({...d, to: Number(e.target.value)}))}>{ayahOptions.filter(n => n >= draft.from).map(n => <option key={n} value={n}>{n}</option>)}</select></div>
        </div>
        <div className="hf-pair">{stepper('ayahRepeat', isEn ? 'Ayah Repeats' : 'تكرار الآية')}{stepper('passageRepeat', isEn ? 'Passage Repeats' : 'تكرار المقطع')}</div>
        <div className="hf-field hf-full">
          <span>{isEn ? 'Repetition & Linking Mode' : 'طريقة التكرار والربط'}</span>
          <div className="hf-seg" role="radiogroup" aria-label={isEn ? 'Repetition & Linking Mode' : 'طريقة التكرار والربط'}>
            <button type="button" role="radio" aria-checked={draft.settings.playMode === 'standard'} className={draft.settings.playMode === 'standard' ? 'on' : ''} onClick={() => setDraft(d => ({...d, settings: {...d.settings, playMode: 'standard'}}))}>{isEn ? 'Ayah by Ayah' : 'كل آية ثم التالية'}</button>
            <button type="button" role="radio" aria-checked={draft.settings.playMode === 'cumulative'} className={draft.settings.playMode === 'cumulative' ? 'on' : ''} onClick={() => setDraft(d => ({...d, settings: {...d.settings, playMode: 'cumulative'}}))}>{isEn ? 'Ayah + Cumulative Link' : 'آية ثم ربط تراكمي'}</button>
          </div>
          {draft.settings.playMode === 'cumulative' && <small className="hf-rnote">
            {formatCumulativePreview(
              tail.length > 0 ? verses.map(v => v.a) : Array.from({length: Math.max(0, draft.to - draft.from + 1)}, (_, i) => draft.from + i),
              draft.settings.ayahRepeat,
              isEn ? toLatinDigits : toArabicNumber,
            )}
          </small>}
        </div>
        <div className="hf-field hf-full hf-reciter"><span>{isEn ? `Select Reciter (${toLatinDigits(VERSE_RECITERS.length)} reciters · Hafs 'an 'Asim)` : `اختر المقرئ (${toLatinDigits(VERSE_RECITERS.length)} قارئًا · رواية حفص عن عاصم)`}</span>
          <input type="search" className="hf-rsearch" aria-label={isEn ? 'Search reciters by name' : 'ابحث عن قارئ بالاسم'} placeholder={isEn ? 'Search reciters by name' : 'ابحث عن قارئ بالاسم'} value={rq} onChange={e => setRq(e.target.value)}/>
          <select aria-label={isEn ? 'Reciter' : 'القارئ'} value={draft.settings.reciterId} onChange={e => setDraft(d => ({...d, settings: {...d.settings, reciterId: Number(e.target.value)}}))}>
            {(() => { const cur = verseReciterById(draft.settings.reciterId); const list = searchVerseReciters(rq); const shown = cur && !list.includes(cur) ? [cur, ...list] : list; return shown.length ? shown.map(r => <option key={r.id} value={r.id}>{verseReciterLabel(r)}</option>) : <option value="" disabled>{isEn ? 'No matching reciter found' : 'لا يوجد قارئ بهذا الاسم'}</option>; })()}
          </select>
          <small className="hf-rnote">{(() => { const cur = verseReciterById(draft.settings.reciterId); return cur ? (isEn ? `Verse-by-verse audio from ${cur.source === 'qurancom' ? 'Quran.com' : 'EveryAyah.com'} · ${cur.riwaya}` : `الصوت آية بآية من ${cur.source === 'qurancom' ? 'Quran.com' : 'EveryAyah.com'} · ${cur.riwaya}`) : ''; })()}{rq ? (searchVerseReciters(rq).length === 0 ? (isEn ? ' · No matching reciter' : ' · لا يوجد قارئ بهذا الاسم') : (isEn ? ` · ${toLatinDigits(searchVerseReciters(rq).length)} results` : ` · ${toLatinDigits(searchVerseReciters(rq).length)} نتيجة`)) : ''}</small>
        </div>
        <div className="hf-field hf-full"><span>{isEn ? 'Playback Speed' : 'سرعة التشغيل'}</span><div className="hf-speeds">{SPEEDS.map(v => <button key={v} type="button" aria-pressed={draft.settings.speed === v} className={draft.settings.speed === v ? 'on' : ''} onClick={() => setDraft(d => ({...d, settings: {...d.settings, speed: v}}))}>{v.toFixed(v === 1 ? 1 : v === 0.75 || v === 1.25 || v === 1.75 ? 2 : 1).replace(/0$/, v === 1 ? '0' : '')}x</button>)}</div></div>
        <label className="hf-follow"><input type="checkbox" checked={draft.settings.follow} onChange={e => setDraft(d => ({...d, settings: {...d.settings, follow: e.target.checked}}))}/> {isEn ? 'Auto-turn Mushaf pages to follow reciter' : 'تتبع القارئ بقلب الصفحات تلقائيًا'}</label>
        {passageRecordings.length > 0 && <div className="hf-saved"><h3>{isEn ? 'My Saved Recordings for This Passage' : 'تسجيلاتي المحفوظة لهذا المقطع'}</h3>
          {passageRecordings.map(meta => <div className="qm-passage" key={meta.id}>
            <span>{new Date(meta.createdAt).toLocaleString(isEn ? 'en-US' : 'ar-EG-u-nu-latn')} · {toLatinDigits(Math.round(meta.durationMs / 1000))} {isEn ? 'sec' : 'ثانية'}</span>
            <button type="button" onClick={() => void readRecording(meta.id).then(v => { if (v) setSavedUrl(URL.createObjectURL(v.blob)); else notify(isEn ? 'Recording file not found on this device.' : 'ملف التسجيل غير موجود على هذا الجهاز.'); }).catch(() => notify(isEn ? 'Could not open local recording.' : 'تعذر فتح التسجيل المحلي.'))}>{isEn ? 'Listen' : 'استماع'}</button>
            <button type="button" onClick={() => void deleteRecording(meta.id).then(() => { setSavedUrl(''); commit(r => ({...r, recordings: r.recordings.filter(x => x.id !== meta.id)})); }).catch(() => notify(isEn ? 'Could not delete recording. Please try again.' : 'تعذر حذف التسجيل. أعد المحاولة.'))}>{isEn ? 'Delete' : 'حذف'}</button>
          </div>)}
          {savedUrl && <audio controls src={savedUrl} aria-label={isEn ? 'Locally saved recording' : 'تسجيل محفوظ محليًا'}/>}
        </div>}
        <button type="button" className="hf-ok" onClick={applySheet}>{isEn ? 'Play' : 'تشغيل'}</button>
      </div>
    </div>}

    {listSheet && <div className="hf-sheet-wrap" role="dialog" aria-modal="true" aria-label={isEn ? 'Choose Tafsir or Translation' : 'اختر التفسير أو الترجمة'}>
      <button type="button" className="hf-sheet-scrim" aria-label={isEn ? 'Close' : 'إغلاق'} onClick={() => setListSheet(false)}/>
      <div className="hf-sheet hf-list">
        <h3>{isEn ? 'Choose Tafsir or Translation' : 'اختر التفسير'}</h3>
        <p className="hf-list-sub">{segs[uSeg] ? localizedRefLabel(asset, segs[uSeg].surah, segs[uSeg].from, segs[uSeg].to, isEn) : label}</p>
        {segs.length > 1 && <div className="hf-speeds">{segs.map((g, i) => <button key={i} type="button" className={uSeg === i ? 'on' : ''} onClick={() => setUSeg(i)}>{surahDisplayName(asset, g.surah, isEn)}</button>)}</div>}
        <div className="hf-list-group">{isEn ? 'Tafsir (Arabic)' : 'التفاسير (عربي)'}</div>
        {TAFSIRS.map(t => <button key={`t${t.id}`} type="button" className="hf-list-row" aria-current={source?.topic === 'tafsir' && source.id === t.id} onClick={() => { setSource({topic: 'tafsir', id: t.id}); setListSheet(false); setUnderstandAyah(segs[uSeg]?.from ?? from); }}><span>{t.name}</span>{source?.topic === 'tafsir' && source.id === t.id && <b>✓</b>}</button>)}
        <div className="hf-list-group">{isEn ? 'Translations (English)' : 'الترجمات (إنجليزي)'}</div>
        {TRANSLATIONS.map(t => <button key={`r${t.id}`} type="button" className="hf-list-row" aria-current={source?.topic === 'translation' && source.id === t.id} onClick={() => { setSource({topic: 'translation', id: t.id}); setListSheet(false); setUnderstandAyah(segs[uSeg]?.from ?? from); }}><span>{t.name}</span>{source?.topic === 'translation' && source.id === t.id && <b>✓</b>}</button>)}
      </div>
    </div>}
    {understandAyah != null && <UnderstandingSheet surah={segs[uSeg]?.surah ?? surah} surahName={surahDisplayName(asset, segs[uSeg]?.surah ?? surah, isEn)} ayahStart={understandAyah} ayahEnd={segs[uSeg]?.to ?? to}
      initialTopic={source?.topic} initialTafsirId={source?.topic === 'tafsir' ? source.id : undefined} initialTranslationId={source?.topic === 'translation' ? source.id : undefined}
      verseText={(s, a) => asset.verses.find(v => v.s === s && v.a === a)?.t ?? null} onClose={() => setUnderstandAyah(null)}/>}
  </section>;
}
