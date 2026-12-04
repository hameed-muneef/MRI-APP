// «المصحف الشريف» بترتيب صفحات المصحف (٦٠٤ صفحة): تمرير رأسي متصل،
// بحدود الصفحات وأرقامها وأسماء السور ومواضع الأجزاء والأحزاب.
// النص من أصل معتمد محلي، ولا يُعدّل حرف منه.
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark, BookmarkCheck, ChevronLeft, Copy, Loader2, Pause, Play, Search,
  Share2, Square, StickyNote, Trash2, X, WifiOff, CheckCircle2, Users, ChevronRight, MoreHorizontal,
  RotateCcw, RotateCw, ChevronsLeft, SlidersHorizontal, Minus, Plus, ChevronUp
} from 'lucide-react';
import type {QuranAsset, QuranLearningState, QuranVerse} from '../../quran/types';
import {
  arabicSurahType, showsBasmala, surahInfo, toArabicNumber, verseBody, verseMarker,
  searchVerses, basmalaText
} from '../../quran/content';
import {TRANSLATIONS, TAFSIRS, fetchTafsir, fetchTranslation, type FetchState} from '../../quran/content-api';
import {
  audioUrl, defaultMoshaf, loadReciters, moshafCategory, type Reciter, type ReciterMoshaf
} from '../../quran/audio';
import {
  DEFAULT_MP3QURAN_RECITER_ID, resolveSingleAyahUrl
} from '../../quran/ayah-audio';
import {
  downloadReciterAudioPack, getSelectedReciterPref, isSurahOfflineDownloaded, offlineTrackId, saveSelectedReciterPref
} from '../../quran/offline-audio';
import RecitersAudioLibrary from './RecitersAudioLibrary';
import {backgroundAudio, formatAudioClock} from '../../audio/background-player';
import {useBackgroundAudio} from '../../audio/useBackgroundAudio';
import type {AudioTrack} from '../../audio/types';
import {InternetBadge, useOnline} from '../../online';
import {emitAchievement, makeEntry} from '../../achievement/log';
import {dayKey} from '../../achievement/dates';
import {copyText, shareText} from './ui';
import {useBackHandler} from '../../navigation/useBackHandler';
import {toLatinDigits} from '../../lib/ui-numbers';
import {resolveQuickJumps} from '../../quran/quick-jump';


const AUTO_SCROLL_SPEEDS = [
  {value: 90, label: 'بطيء جدًا'},
  {value: 180, label: 'بطيء'},
  {value: 360, label: 'متوسط'},
  {value: 700, label: 'سريع'},
  {value: 1200, label: 'الأسرع'},
];

export function autoScrollSpeedLabel(speed: number): string {
  let closest = AUTO_SCROLL_SPEEDS[0];
  let bestDiff = Math.abs(speed - closest.value);
  for (let i = 1; i < AUTO_SCROLL_SPEEDS.length; i += 1) {
    const diff = Math.abs(speed - AUTO_SCROLL_SPEEDS[i].value);
    if (diff < bestDiff) {
      closest = AUTO_SCROLL_SPEEDS[i];
      bestDiff = diff;
    }
  }
  return closest.label;
}

/** تحويل قيمة شريط السرعة (40..1400) إلى سرعة تمرير مريحة بالبكسل/ثانية لقراءة المصحف. */
export function autoScrollPxPerSec(speed: number): number {
  const clamped = Math.max(40, Math.min(1400, Number.isFinite(speed) ? speed : 240));
  return Math.max(10, Math.round(clamped * 0.13 + 6));
}

/** الانتقال درجة للأسرع أو للأبطأ بين درجات سرعة التمرير التلقائي. */
export function stepAutoScrollSpeed(current: number, dir: -1 | 1): number {
  let closestIdx = 0;
  let bestDiff = Math.abs(current - AUTO_SCROLL_SPEEDS[0].value);
  for (let i = 1; i < AUTO_SCROLL_SPEEDS.length; i += 1) {
    const diff = Math.abs(current - AUTO_SCROLL_SPEEDS[i].value);
    if (diff < bestDiff) {
      closestIdx = i;
      bestDiff = diff;
    }
  }
  const nextIdx = Math.max(0, Math.min(AUTO_SCROLL_SPEEDS.length - 1, closestIdx + dir));
  return AUTO_SCROLL_SPEEDS[nextIdx].value;
}

const TOOLBAR_OFFSET = 92;
// نافذة الرسم (PR-12): تُرسم الصفحات القريبة من موضع القراءة فقط. ارتفاع كل صفحة
// يُقاس فعليًا ويُحفظ، وما لم يُقس بعد يأخذ تقديرًا مبدئيًا. الحاوية تحمل ارتفاع
// المصحف كله فتبقى تجربة التمرير المتصل كما هي، ويتقلّص عدد عقد DOM من ~24 ألفًا
// إلى بضع مئات.
const DEFAULT_PAGE_HEIGHT = 640;
const PAGE_GAP = 16;
const WINDOW_RADIUS = 3;

type Props = {
  asset: QuranAsset;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  notify: (text: string) => void;
  autoPlayToken?: number;
  onBack?: () => void;
};

type PageBlock = {page: number; verses: QuranVerse[]};

/**
 * نص الحقل بعد حذف ملاحظة: المسودة تفضل زي ما هي إلا لو المحذوفة على الآية المفتوحة.
 * معزولة هنا عشان تتغطى باختبار من غير تشغيل الشاشة كلها.
 */
export function noteTextAfterDelete(
  notes: {id: string; surah: number; ayahStart: number; body: string}[],
  removed: {id: string; surah: number; ayahStart: number} | undefined,
  active: {s: number; a: number} | null,
  removedId: string,
): string | null {
  if (!active || !removed) return null;
  if (removed.surah !== active.s || removed.ayahStart !== active.a) return null;
  const left = notes.find(n => n.id !== removedId && n.surah === active.s && n.ayahStart === active.a);
  return left?.body ?? '';
}
export default function MushafPages({asset, state, onState, notify, autoPlayToken = 0, onBack}: Props) {
  const online = useOnline();
  // وضع الشاشة: قراءة أو استماع. غير محفوظ، تفتح الشاشة دائمًا على القراءة.
  const [mode, setMode] = useState<'read' | 'listen'>('read');
  const modeRef = useRef<'read' | 'listen'>('read');
  modeRef.current = mode;
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchTab, setSearchTab] = useState<'search' | 'jump'>('search');

  // تجميع الآيات في صفحات المصحف المعتمدة (٦٠٤ صفحة) مرة واحدة.
  const pages = useMemo<PageBlock[]>(() => {
    const map = new Map<number, QuranVerse[]>();
    for (const verse of asset.verses) {
      const list = map.get(verse.p);
      if (list) list.push(verse); else map.set(verse.p, [verse]);
    }
    const total = asset.counts.pages || 604;
    return Array.from({length: total}, (_, index) => ({page: index + 1, verses: map.get(index + 1) ?? []}));
  }, [asset]);

  const surahFirstPage = useMemo(() => {
    const map = new Map<number, number>();
    for (const verse of asset.verses) if (!map.has(verse.s)) map.set(verse.s, verse.p);
    return map;
  }, [asset]);

  const pageMeta = useMemo(() => {
    const map = new Map<number, {juz: number; hizb: number}>();
    for (const block of pages) {
      const first = block.verses[0];
      if (first) map.set(block.page, {juz: first.j, hizb: first.h});
    }
    return map;
  }, [pages]);

  // السور التي تبدأ داخل كل صفحة (لأشرطة أسماء السور والبسملة).
  const surahStarts = useMemo(() => {
    const map = new Map<number, Set<number>>();
    let lastSurah = 0;
    for (const verse of asset.verses) {
      if (verse.s !== lastSurah) {
        lastSurah = verse.s;
        const set = map.get(verse.p);
        if (set) set.add(verse.s); else map.set(verse.p, new Set([verse.s]));
      }
    }
    return map;
  }, [asset]);

  const sajdaKeys = useMemo(() => new Set(asset.sajdas ?? []), [asset]);
  const basmala = useMemo(() => basmalaText(asset), [asset]);

  const savedPage = state.readingPosition?.page;
  const [page, setPage] = useState<number>(() =>
    savedPage && savedPage >= 1 && savedPage <= pages.length ? savedPage : 1);
  const pageRef = useRef(page);
  useEffect(() => { pageRef.current = page; }, [page]);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [heights, setHeights] = useState<number[]>(() => new Array(pages.length).fill(DEFAULT_PAGE_HEIGHT));
  const heightsRef = useRef(heights);
  heightsRef.current = heights;
  const offsets = useMemo(() => {
    const out = new Array<number>(heights.length);
    let acc = 0;
    for (let i = 0; i < heights.length; i += 1) { out[i] = acc; acc += heights[i]; }
    return out;
  }, [heights]);
  const offsetsRef = useRef(offsets);
  offsetsRef.current = offsets;
  const totalHeight = heights.length ? offsets[offsets.length - 1] + heights[heights.length - 1] : 0;
  const [range, setRange] = useState<{start: number; end: number}>(() => ({start: 1, end: Math.min(pages.length, 1 + WINDOW_RADIUS * 2)}));
  // تثبيت موضع القراءة أثناء إعادة التخطيط (تغيير حجم الخط أو اكتمال تحميل الخط):
  // نُثبّت الصفحة الحالية ونُعيد التمرير إليها مع كل تغيّر فعلي في التخطيط حتى
  // يستقر (مراقب الحجم + انتهاء تحميل الخطوط)، لا لمدة زمنية مفترضة. أي نيّة
  // تمرير من المستخدم (عجلة/لمس/مفاتيح تمرير/شريط التمرير) تُنهي التثبيت فورًا
  // فيُستأنف التتبع من الموضع الذي اختاره.
  const anchorPageRef = useRef<number | null>(null);
  const surahTargetRef = useRef<{page: number; surah: number} | null>(null);
  const anchorArmedAtRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);
  const programmaticTopRef = useRef(0);
  const [jumpKind, setJumpKind] = useState<'surah' | 'juz' | 'hizb' | 'page'>('surah');
  const [jumpValue, setJumpValue] = useState<string>('1');
  const [fontSize, setFontSize] = useState<number>(() => state.settings?.fontSize ?? 22);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<QuranVerse | null>(null);
  const [sheetTab, setSheetTab] = useState<'actions' | 'tafsir' | 'translation'>('tafsir');
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const ayahRef = useRef<QuranVerse | null>(null);
  const [tafsirId, setTafsirId] = useState<number>(TAFSIRS[0].id);
  const [translationId, setTranslationId] = useState<number>(TRANSLATIONS[0].id);
  const [content, setContent] = useState<FetchState<string>>({status: 'idle', data: null});
  const [noteText, setNoteText] = useState('');
  const [autoScroll, setAutoScroll] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolbarRef = useRef<HTMLElement | null>(null);
  const [autoSpeed, setAutoSpeed] = useState<number>(() => {
    try { const v = Number(localStorage.getItem('quran-autoscroll-speed')); return Number.isFinite(v) && v > 0 ? v : 240; } catch { return 240; }
  });
  const audioState = useBackgroundAudio();
  const [ayahLoading, setAyahLoading] = useState(false);
  const [offlineAudioNote, setOfflineAudioNote] = useState<{surah: number} | null>(null);
  const [surahDownloading, setSurahDownloading] = useState(false);
  const offlineNoteTimer = useRef<number | null>(null);
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [reciterId, setReciterId] = useState<number>(() => getSelectedReciterPref()?.reciterId ?? DEFAULT_MP3QURAN_RECITER_ID);
  const [moshafId, setMoshafId] = useState<number>(() => getSelectedReciterPref()?.moshafId ?? 0);
  const [recitersModalOpen, setRecitersModalOpen] = useState(false);
  const [playScope, setPlayScope] = useState<'surah' | 'fromHere' | 'all'>(() => {
    try { const v = localStorage.getItem('quran-play-scope-v2'); return (v === 'surah' || v === 'fromHere' || v === 'all') ? v : 'fromHere'; } catch { return 'fromHere'; }
  });

  const handledAutoPlayRef = useRef(0);

  useEffect(() => {
    let active = true;
    loadReciters({
      onNetworkUpdate: updated => {
        if (active) setReciters(updated);
      },
    })
      .then(list => {
        if (!active || list.length === 0) return;
        setReciters(list);
        const pref = getSelectedReciterPref();
        const picked = (pref ? list.find(r => r.id === pref.reciterId) : undefined)
          ?? list.find(r => r.id === DEFAULT_MP3QURAN_RECITER_ID)
          ?? list[0];
        if (picked) {
          setReciterId(picked.id);
          const matchedMoshaf = (pref?.moshafId ? picked.moshaf.find(m => m.id === pref.moshafId) : undefined)
            ?? defaultMoshaf(picked);
          if (matchedMoshaf) setMoshafId(matchedMoshaf.id);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const currentReciter = useMemo(
    () => reciters.find(r => r.id === reciterId) ?? reciters[0],
    [reciters, reciterId],
  );
  const currentMoshaf = useMemo(
    () => currentReciter?.moshaf.find(m => m.id === moshafId) ?? (currentReciter ? defaultMoshaf(currentReciter) : undefined),
    [currentReciter, moshafId],
  );
  const selectOptionsReciters = useMemo(() => {
    const famous = reciters.filter(r => r.famous);
    const list = famous.length > 0 ? [...famous] : reciters.slice(0, 45);
    if (currentReciter && !list.some(r => r.id === currentReciter.id)) {
      list.unshift(currentReciter);
    }
    return list;
  }, [reciters, currentReciter]);
  const activeQuranContinuous =
    audioState.category === 'quran' &&
    audioState.status !== 'idle' &&
    audioState.currentTrack?.meta?.mode === 'continuous';
  const playState: 'idle' | 'playing' | 'paused' = activeQuranContinuous
    ? (audioState.status === 'paused' ? 'paused' : audioState.status === 'error' ? 'idle' : 'playing')
    : 'idle';
  const currentKey = activeQuranContinuous ? String(audioState.currentTrack?.meta?.key ?? '') : '';
  const playingKey =
    audioState.category === 'quran' && (audioState.status === 'playing' || audioState.status === 'loading')
      && audioState.currentTrack?.meta?.mode==='ayah' ? String(audioState.currentTrack?.meta?.key ?? '')
      : '';
  const audioLoading = ayahLoading || (audioState.category === 'quran' && audioState.status === 'loading');

  const playStateRef = useRef<'idle' | 'playing' | 'paused'>('idle');
  playStateRef.current = playState;
  const currentIndexRef = useRef<number>(0);
  const currentStopSurahRef = useRef<number | undefined>(undefined);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [khatmahOpen, setKhatmahOpen] = useState(false);
  const [confirmKhatmahReset, setConfirmKhatmahReset] = useState(false);
  const [khatmahPace, setKhatmahPace] = useState<number>(() => {
    try { const v = Number(localStorage.getItem('quran-khatmah-pace')); return Number.isFinite(v) && v > 0 ? v : 10; } catch { return 10; }
  });
  const [maxPage, setMaxPage] = useState<number>(() => {
    try { const v = Number(localStorage.getItem('quran-khatmah-maxpage')); return Number.isFinite(v) && v >= 1 ? v : 1; } catch { return 1; }
  });

  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const autoScrollingRef = useRef<boolean>(false);
  const speedRef = useRef(autoSpeed);
  const stateRef = useRef(state);
  const onStateRef = useRef(onState);
  stateRef.current = state;
  onStateRef.current = onState;

  useEffect(() => { speedRef.current = autoSpeed; }, [autoSpeed]);
  useEffect(() => {
    try { localStorage.setItem('quran-autoscroll-speed', String(autoSpeed)); } catch { /* تجاهل */ }
  }, [autoSpeed]);

  const patch = useCallback((partial: Partial<QuranLearningState>) => {
    // دمج على أحدث حالة معروفة حتى لا تفقد إجراءات متتابعة (علامة ثم ملاحظة) بعضها.
    const next = {...stateRef.current, ...partial, updatedAt: new Date().toISOString()};
    stateRef.current = next;
    onStateRef.current(next);
  }, []);

  const registerPage = useCallback((index: number, el: HTMLDivElement | null) => {
    pageRefs.current[index] = el;
  }, []);

  const releaseAnchor = useCallback(() => {
    anchorPageRef.current = null;
    if (settleTimerRef.current !== null) { window.clearTimeout(settleTimerRef.current); settleTimerRef.current = null; }
  }, []);

  // تمرير برمجي: يُعلَّم مع موضعه المقصود كي يميّزه مستمع التمرير من تمرير
  // المستخدم. يُمسح العلم عند أول حدث تمرير: إن طابق الموضع المقصود فهو حدثنا
  // ويُتجاهل، وإن خالفه فهو تمرير حقيقي تزامن مع تمريرنا فيُتتبَّع عاديًا.
  // الصفحة الظاهرة عند موضع تمرير معيّن: بحث ثنائي على مصفوفة الإزاحات بدل
  // قياس كل صفحة في DOM (الصفحات غير المرسومة لا عنصر لها).
  const pageAtScroll = useCallback((scrollY: number) => {
    const list = offsetsRef.current;
    const hts = heightsRef.current;
    const wrap = wrapRef.current;
    const base = wrap ? wrap.getBoundingClientRect().top + window.scrollY : 0;
    const y = scrollY + TOOLBAR_OFFSET + 8 - base;
    let low = 0;
    let high = list.length - 1;
    let found = 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (list[mid] + hts[mid] > y) { found = mid + 1; high = mid - 1; } else { low = mid + 1; }
    }
    return found;
  }, []);

  const doScrollToPage = useCallback((target: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const base = wrap.getBoundingClientRect().top + window.scrollY;
    let top = Math.max(0, base + (offsetsRef.current[target - 1] ?? 0) - TOOLBAR_OFFSET);
    // انتقال لسورة: نقف على عنوان السورة نفسه (يبدأ غالبًا في منتصف الصفحة) لا على أول الصفحة.
    const st = surahTargetRef.current;
    if (st && st.page === target) {
      const band = wrap.querySelector<HTMLElement>(`.mf-page[data-page="${target}"] [data-surah-start="${st.surah}"]`);
      if (band) top = Math.max(0, band.getBoundingClientRect().top + window.scrollY - TOOLBAR_OFFSET - 8);
    }
    programmaticTopRef.current = top;
    programmaticScrollRef.current = true;
    window.scrollTo({top, behavior: 'auto'});
    setPage(target);
  }, []);

  // الاستقرار = 250ms بلا أي تغيّر في التخطيط؛ عندها تصحيح أخير وتحرير التثبيت.
  const settleAnchor = useCallback(() => {
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const anchor = anchorPageRef.current;
      if (anchor === null) return;
      anchorPageRef.current = null;
      doScrollToPage(anchor);
      surahTargetRef.current = null;
    }, 250);
  }, [doScrollToPage]);

  const reanchor = useCallback(() => {
    const anchor = anchorPageRef.current;
    if (anchor === null) return;
    if (performance.now() - anchorArmedAtRef.current > 5000) { releaseAnchor(); return; } // سقف أمان فقط
    doScrollToPage(anchor);
    settleAnchor();
  }, [doScrollToPage, releaseAnchor, settleAnchor]);

  const armAnchor = useCallback((target: number) => {
    anchorPageRef.current = target;
    anchorArmedAtRef.current = performance.now();
    doScrollToPage(target);
    settleAnchor();
    try { void document.fonts?.ready?.then(() => reanchor()); } catch { /* تجاهل */ }
  }, [doScrollToPage, reanchor, settleAnchor]);

  // الانتقالات بطلب المستخدم (سورة/جزء/صفحة/آية) تُلغي أي تثبيت قائم.
  // نثبّت الهدف حتى يستقر التخطيط: الصفحات حول الهدف تُرسم وتُقاس بعد القفزة فتتغير
  // الإزاحات (التقدير الافتراضي للارتفاع ≠ الفعلي)، وبدون التثبيت كان الانتقال يقف على
  // صفحة قبل الهدف (الكهف ← ص٢٩٢ بدل ٢٩٣). أي لمس/عجلة من المستخدم يحرّر التثبيت.
  const scrollToPage = useCallback((target: number, surah?: number) => {
    releaseAnchor();
    surahTargetRef.current = surah ? {page: target, surah} : null;
    armAnchor(target);
  }, [releaseAnchor, armAnchor]);

  // أي تغيّر في حجم حاوية الصفحات (إعادة تدفّق الخط، content-visibility) يُعيد
  // التمرير إلى الصفحة المثبّتة ويؤجّل الاستقرار حتى يهدأ التخطيط.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => reanchor());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [reanchor, mode]);

  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts || typeof fonts.addEventListener !== 'function') return;
    const onDone = () => reanchor();
    fonts.addEventListener('loadingdone', onDone);
    return () => fonts.removeEventListener('loadingdone', onDone);
  }, [reanchor]);

  // إنهاء التثبيت عند أي نيّة تمرير من المستخدم حتى لا يُفقد تمريره أثناء إعادة التخطيط.
  useEffect(() => {
    const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
    const onAny = () => { if (anchorPageRef.current !== null) { releaseAnchor(); surahTargetRef.current = null; } };
    const onKey = (e: KeyboardEvent) => { if (SCROLL_KEYS.has(e.key)) onAny(); };
    window.addEventListener('wheel', onAny, {passive: true});
    window.addEventListener('touchstart', onAny, {passive: true});
    window.addEventListener('pointerdown', onAny, {passive: true});
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', onAny);
      window.removeEventListener('touchstart', onAny);
      window.removeEventListener('pointerdown', onAny);
      window.removeEventListener('keydown', onKey);
    };
  }, [releaseAnchor]);

  // استعادة موضع القراءة المحفوظ بعد أول رسم: تثبيت حتى يستقر التخطيط والخط،
  // فيصحّح أي انزياح سببته الخطوط المتأخرة قبل تحرير التتبع.
  useEffect(() => {
    const target = savedPage && savedPage >= 1 && savedPage <= pages.length ? savedPage : 1;
    if (target <= 1) return;
    const timer = window.setTimeout(() => armAnchor(target), 0);
    return () => { window.clearTimeout(timer); releaseAnchor(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // تتبّع الصفحة الظاهرة أثناء التمرير (بحث ثنائي: الصفحات مرتبة رأسيًا).
  useEffect(() => {
    let last = 0;
    const onScroll = () => {
      if (modeRef.current !== 'read') return; // وضع الاستماع بلا صفحات مرسومة
      if (autoScrollingRef.current) return;
      if (anchorPageRef.current !== null) return; // إزاحات التخطيط أثناء التثبيت ليست نيّة مستخدم
      if (programmaticScrollRef.current) {
        programmaticScrollRef.current = false;
        if (Math.abs(window.scrollY - programmaticTopRef.current) < 8) return; // حدث من تمريرنا البرمجي
        // وإلا فتمرير حقيقي تزامن مع تمرير برمجي لم يُحدث حدثًا: يُتتبَّع عاديًا.
      }
      const now = performance.now();
      if (now - last < 200) return;
      last = now;
      const found = pageAtScroll(window.scrollY);
      setPage(current => current === found ? current : found);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, [pageAtScroll]);

  // حفظ موضع القراءة على الجهاز بعد استقرار التمرير.
  useEffect(() => {
    if (anchorPageRef.current !== null) return;
    const timer = window.setTimeout(() => {
      if (anchorPageRef.current !== null) return;
      const first = pages[page - 1]?.verses[0];
      if (!first) return;
      const current = stateRef.current.readingPosition;
      if (current && current.page === page) return;
      patch({readingPosition: {surah: first.s, ayah: first.a, juz: first.j, page, updatedAt: new Date().toISOString()}});
    }, 800);
    return () => window.clearTimeout(timer);
  }, [page, pages, patch]);

  // تسجيل الصفحة المقروءة في سجل الإنجاز بعد مكث فعلي (٣ ثوانٍ) لتجنب التمرير السريع.
  useEffect(() => {
    if (anchorPageRef.current !== null || !pages[page - 1]) return;
    const timer = window.setTimeout(() => {
      if (anchorPageRef.current !== null) return;
      emitAchievement(makeEntry('quran_page', String(page), dayKey(new Date()), `صفحة ${page}`));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [page, pages]);

  // قياس الارتفاع الفعلي للصفحات المرسومة وتصحيح التقدير، حتى يبقى موضع
  // التمرير مطابقًا للمحتوى بعد أن تُرسم صفحات جديدة.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const next = heightsRef.current.slice();
    let changed = false;
    wrap.querySelectorAll<HTMLElement>('.mf-page').forEach(el => {
      const idx = Number(el.dataset.page) - 1;
      if (!Number.isFinite(idx) || idx < 0 || idx >= next.length) return;
      const measured = el.getBoundingClientRect().height;
      if (measured > 40 && Math.abs(measured + PAGE_GAP - next[idx]) > 1) {
        next[idx] = measured + PAGE_GAP;
        changed = true;
      }
    });
    if (changed) setHeights(next);
  });

  // تغيّر الارتفاعات يُزيح كل ما بعده؛ نُصحّح التمرير بنفس المقدار كي لا يقفز
  // النص من تحت عين القارئ.
  // المقارنة تتم لنفس الصفحة فقط: لو الصفحة تغيّرت (انتقال بطلب المستخدم) فالفرق بين
  // إزاحتين لصفحتين مختلفتين ليس انزياحًا في التخطيط، وتطبيقه يضاعف التمرير.
  const prevPageTopRef = useRef<{page: number; top: number} | null>(null);
  useLayoutEffect(() => {
    const pageNow = pageRef.current;
    const current = offsets[pageNow - 1] ?? 0;
    const prev = prevPageTopRef.current;
    prevPageTopRef.current = {page: pageNow, top: current};
    if (prev === null || prev.page !== pageNow || prev.top === current) return;
    window.scrollBy(0, current - prev.top);
  }, [offsets]);

  // نطاق الرسم حول الصفحة الحالية.
  useEffect(() => {
    const start = Math.max(1, page - WINDOW_RADIUS);
    const end = Math.min(pages.length, page + WINDOW_RADIUS);
    setRange(prev => (prev.start === start && prev.end === end ? prev : {start, end}));
  }, [page, pages.length]);

  // تغيّر الأصل (نسخة نص أخرى) يُعيد التقديرات.
  useEffect(() => {
    setHeights(prev => (prev.length === pages.length ? prev : new Array(pages.length).fill(DEFAULT_PAGE_HEIGHT)));
  }, [pages.length]);

  // حفظ حجم الخط في حالة القرآن (ولا يُكتب عند أول رسم).
  // تغيير الحجم يعيد تخطيط الصفحات، فيقرأ مستمع التمرير صفحة 1 ويكتبها فوق موضع
  // القراءة. نُثبّت الصفحة الحالية حتى يستقر التخطيط والخط فعليًا (انظر armAnchor).
  const fontReady = useRef(false);
  useEffect(() => {
    if (!fontReady.current) { fontReady.current = true; return; }
    if (!autoScrollingRef.current) armAnchor(pageRef.current);
    patch({settings: {...(stateRef.current.settings ?? {fontSize, theme: 'light'}), fontSize}});
  }, [fontSize, patch, armAnchor]);

  const bookmarks = state.bookmarks ?? [];
  const isBookmarked = (verse: QuranVerse) => bookmarks.some(item => item.surah === verse.s && item.ayah === verse.a);

  const toggleBookmark = (verse: QuranVerse) => {
    const list = stateRef.current.bookmarks ?? [];
    if (list.some(item => item.surah === verse.s && item.ayah === verse.a)) {
      patch({bookmarks: list.filter(item => !(item.surah === verse.s && item.ayah === verse.a))});
      notify('أُزيلت العلامة.');
      return;
    }
    const name = surahInfo(asset, verse.s)?.name ?? `سورة ${verse.s}`;
    patch({bookmarks: [{id: `bm-${verse.s}-${verse.a}`, surah: verse.s, ayah: verse.a, label: `${name}: ${toArabicNumber(verse.a)}`, name: `${name} · ${toArabicNumber(verse.a)}`, page: verse.p, createdAt: new Date().toISOString()}, ...list]});
    notify('حُفظت علامة الآية على هذا الجهاز.');
  };

  // ملاحظات الآية المفتوحة حاليًا (ملاحظة واحدة لكل سورة/آية).
  const notes = state.notes ?? [];
  const notesForActive = active ? notes.filter(n => n.surah === active.s && n.ayahStart === active.a) : [];
  const existingNote = notesForActive[0];

  const addNote = () => {
    if (!active || noteText.trim().length < 2) { notify('اكتب ملاحظة أطول قليلًا.'); return; }
    const stamp = new Date().toISOString();
    const body = noteText.trim().slice(0, 4000);
    const list = stateRef.current.notes ?? [];
    const same = list.find(n => n.surah === active.s && n.ayahStart === active.a);
    if (same) {
      // تحديث الملاحظة الموجودة بدل إنشاء نسخة مكررة على نفس الآية.
      patch({notes: list.map(n => n.id === same.id ? {...n, body, updatedAt: stamp} : n)});
      setNoteText(body);
      notify('حُدّثت الملاحظة على هذا الجهاز.');
      return;
    }
    patch({notes: [{id: `nt-${active.s}-${active.a}-${Date.now()}`, surah: active.s, ayahStart: active.a, ayahEnd: active.a, body, createdAt: stamp, updatedAt: stamp}, ...list]});
    setNoteText(body);
    notify('حُفظت الملاحظة على هذا الجهاز.');
  };

  const deleteNote = (id: string) => {
    const list = stateRef.current.notes ?? [];
    const removed = list.find(n => n.id === id);
    patch({notes: list.filter(n => n.id !== id)});
    // المسودة اللي المستخدم بيكتبها على الآية المفتوحة تفضل زي ما هي، إلا لو اللي اتحذف
    // هو ملاحظة نفس الآية — ساعتها الحقل يعرض الملاحظة الباقية (أو يفضى).
    const nextText = noteTextAfterDelete(list, removed, active, id);
    if (nextText !== null) setNoteText(nextText);
    notify('حُذفت الملاحظة.');
  };

  const stopAudio = useCallback(() => {
    void backgroundAudio.stop();
  }, []);

  const closePopover = useCallback(() => {
    setActive(null);
  }, []);

  // الرجوع يغلق الطبقة الأعلى المفتوحة في المصحف: قائمة القراء أولًا ثم بطاقة الآية، ثم الختمة، ثم العلامات، ثم البحث، ثم المزيد، ثم أدوات التمرير.
  useBackHandler(() => {
    if (recitersModalOpen) { setRecitersModalOpen(false); return; }
    if (active) { closePopover(); return; }
    if (khatmahOpen) { setKhatmahOpen(false); setConfirmKhatmahReset(false); return; }
    if (bookmarksOpen) { setBookmarksOpen(false); return; }
    if (searchOpen) { setSearchOpen(false); return; }
    if (moreOpen) { setMoreOpen(false); return; }
    if (toolsOpen) { setToolsOpen(false); }
  }, Boolean(active || recitersModalOpen || khatmahOpen || bookmarksOpen || searchOpen || moreOpen || toolsOpen));

  const pauseContinuous = useCallback(() => {
    void backgroundAudio.pause();
  }, []);

  const resumeContinuous = useCallback(() => {
    void backgroundAudio.resume();
  }, []);

  // رسالة قصيرة (٥ ثوانٍ) عند محاولة التشغيل دون اتصال وسورة غير منزَّلة.
  const showOfflineAudioNote = useCallback((surah: number) => {
    if (offlineNoteTimer.current !== null) window.clearTimeout(offlineNoteTimer.current);
    setOfflineAudioNote({surah});
    offlineNoteTimer.current = window.setTimeout(() => {
      offlineNoteTimer.current = null;
      setOfflineAudioNote(null);
    }, 5000);
  }, []);
  useEffect(() => () => { if (offlineNoteTimer.current !== null) window.clearTimeout(offlineNoteTimer.current); }, []);

  const downloadNoteSurah = useCallback(async () => {
    if (!offlineAudioNote || !currentReciter || !currentMoshaf || surahDownloading) return;
    setSurahDownloading(true);
    try {
      const controller = new AbortController();
      await downloadReciterAudioPack({
        reciter: currentReciter,
        moshaf: currentMoshaf,
        chapters: [offlineAudioNote.surah],
        signal: controller.signal,
        onProgress: () => { /* لا شريط تقدم هنا */ },
      });
      setOfflineAudioNote(null);
      notify('نُزِّلت السورة ويمكن تشغيلها الآن دون إنترنت.');
    } catch {
      notify('تعذّر تنزيل السورة؛ أعد المحاولة عند استقرار الاتصال.');
    } finally {
      setSurahDownloading(false);
    }
  }, [offlineAudioNote, currentReciter, currentMoshaf, surahDownloading, notify]);

  const playContinuousFrom = useCallback(async (
    startIndex: number,
    stopSurah?: number,
    override?: {reciter: Reciter; moshaf: ReciterMoshaf},
  ) => {
    const verses = asset.verses;
    const startVerse = verses[Math.max(0, Math.min(startIndex, verses.length - 1))];
    const startSurah = stopSurah !== undefined ? stopSurah : (startVerse?.s ?? 1);
    const lastSurah = stopSurah !== undefined ? stopSurah : (playScope === 'surah' ? startSurah : 114);
    currentStopSurahRef.current = stopSurah;
    currentIndexRef.current = Math.max(0, verses.findIndex(v => v.s === startSurah && v.a === 1));

    const firstVerse = asset.verses.find(v => v.s === startSurah && v.a === 1);
    if (firstVerse) {
      const wrap = wrapRef.current;
      if (wrap) {
        const base = wrap.getBoundingClientRect().top + window.scrollY;
        const top = Math.max(0, base + (offsetsRef.current[firstVerse.p - 1] ?? 0) - TOOLBAR_OFFSET);
        window.scrollTo({top, behavior: 'auto'});
        setPage(firstVerse.p);
      }
    }

    const activeReciter = override?.reciter ?? currentReciter;
    const activeMoshaf = override?.moshaf ?? currentMoshaf;
    if (!activeReciter || !activeMoshaf) {
      notify('جارٍ تجهيز قائمة القراء… أعد المحاولة بعد لحظة.');
      return;
    }

    if(moshafCategory(activeMoshaf.name)!=='hafs'){notify('هذه الرواية للاستماع فقط من مكتبة القراء، ولا تُربط بنص حفص المعروض.');return;}
    const firstOfflineReady = isSurahOfflineDownloaded(activeMoshaf.id, startSurah);
    if (!online && !firstOfflineReady) {
      showOfflineAudioNote(startSurah);
      return;
    }

    const tracks: AudioTrack[] = [];
    for (let s = startSurah; s <= lastSurah; s += 1) {
      if (!activeMoshaf.surahList.includes(s)||(!online&&!isSurahOfflineDownloaded(activeMoshaf.id,s))){notify(`الصوت غير متاح للسورة ${s}؛ لن تُتجاوز في التلاوة المتتابعة.`);break;}
      const url = audioUrl(activeMoshaf, s);
      tracks.push({
        id: offlineTrackId(activeMoshaf.id, s),
        title: surahInfo(asset, s)?.name ?? `سورة ${s}`,
        subtitle: activeReciter.name,
        url,
        category: 'quran',
        meta: {mode: 'continuous', key: `${s}:1`, surah: s, reciterId: activeReciter.id, moshafId: activeMoshaf.id},
      });
    }

    if (!tracks.length) {
      notify('هذه السورة غير متوفرة لدى هذا القارئ أو الرواية.');
      return;
    }

    await backgroundAudio.playQueue(tracks, 0, 'quran');
  }, [asset, currentMoshaf, currentReciter, notify, online, playScope, showOfflineAudioNote]);

  // reciterIdRef sync
  const reciterIdRef = useRef<number>(reciterId);
  useEffect(() => { reciterIdRef.current = reciterId; }, [reciterId]);

  useEffect(() => {
    if (!autoPlayToken || handledAutoPlayRef.current === autoPlayToken) return;
    if (!currentReciter || !currentMoshaf) return;
    handledAutoPlayRef.current = autoPlayToken;
    const curSurah = pages[page - 1]?.verses[0]?.s ?? 1;
    const startIdx = Math.max(0, asset.verses.findIndex(v => v.s === curSurah && v.a === 1));
    const stopS = playScope === 'surah' ? curSurah : undefined;
    void playContinuousFrom(startIdx, stopS, {reciter: currentReciter, moshaf: currentMoshaf});
  }, [autoPlayToken, asset.verses, currentMoshaf, currentReciter, page, pages, playContinuousFrom, playScope]);

  const playAyah = async (verse: QuranVerse) => {
    const targetKey = `${verse.s}:${verse.a}`;
    if (playingKey === targetKey) { stopAudio(); return; }
    // تشغيل الآية الواحدة يجلب مقطعًا خاصًا بالآية (خارج التخزين المحلي للسور)، فيحتاج اتصالًا دائمًا.
    if (!online) { showOfflineAudioNote(verse.s); return; }
    if(!currentMoshaf||moshafCategory(currentMoshaf.name)!=='hafs'){notify('هذه الرواية للاستماع فقط في المكتبة، وليست متوافقة مع النص المعروض.');return;}
    setAyahLoading(true);
    const requestedReciter=reciterId;
    const url = await resolveSingleAyahUrl(reciterId, currentMoshaf?.name, verse.s, verse.a);
    setAyahLoading(false);
    if(requestedReciter!==reciterIdRef.current)return;
    if (!url) {
      notify('التلاوة آية بآية غير متوفرة لهذا القارئ؛ استخدم زر «تشغيل» للاستماع للسورة كاملة بصوته.');
      return;
    }
    const surahName = surahInfo(asset, verse.s)?.name ?? `سورة ${verse.s}`;
    const reciterName = currentReciter?.name ?? 'القرآن الكريم';
    await backgroundAudio.playSingle({
      id: `quran:ayah:${reciterId}:${targetKey}`,
      title: `${surahName} · آية ${toArabicNumber(verse.a)}`,
      subtitle: reciterName,
      url,
      category: 'quran',
      meta: {mode: 'ayah', key: targetKey, surah: verse.s, ayah: verse.a, reciterId},
    });
  };

  // جلب التفسير أو الترجمة عند اختيار الآية (يُخزَّن محليًا بعد أول فتح).
  useEffect(() => {
    if (!active || sheetTab === 'actions') { setContent({status: 'idle', data: null}); return; }
    const controller = new AbortController();
    setContent({status: 'loading', data: null});
    const key = `${active.s}:${active.a}`;
    const request = sheetTab === 'tafsir'
      ? fetchTafsir(key, tafsirId, controller.signal)
      : fetchTranslation(key, translationId, controller.signal);
    request.then(text => {
      if (controller.signal.aborted) return;
      setContent(text ? {status: 'success', data: text} : {status: 'empty', data: null});
    }).catch(() => {
      if (!controller.signal.aborted) setContent({status: 'error', data: null, error: 'تعذّر جلب المحتوى.'});
    });
    return () => controller.abort();
  }, [active, sheetTab, tafsirId, translationId]);

  // التمرير التلقائي: سلس، قابل لتعديل السرعة حيًّا دون توقف، يُحدّث الصفحات المعروضة تلقائيًا، ويُبقي الشاشة مستيقظة.
  useEffect(() => {
    if (!autoScroll) {
      if (autoScrollingRef.current) {
        autoScrollingRef.current = false;
        setPage(pageAtScroll(window.scrollY));
      }
      return;
    }
    autoScrollingRef.current = true;
    const root = document.documentElement;
    const prevBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    let wakeLock: {release: () => Promise<void>} | null = null;
    const acquire = async () => {
      try {
        const api = (navigator as unknown as {wakeLock?: {request: (kind: string) => Promise<{release: () => Promise<void>}>}}).wakeLock;
        if (api) wakeLock = await api.request('screen');
      } catch { /* غير مدعوم */ }
    };
    void acquire();
    let frame = 0;
    let last = performance.now();
    let lastPageSync = last;
    let acc = root.scrollTop;
    let lastWrittenTop: number | null = null;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (modeRef.current !== 'read') {
        acc = root.scrollTop;
        lastWrittenTop = null;
        frame = requestAnimationFrame(tick);
        return;
      }
      // إذا صحّحت نافذة الرسم ارتفاع صفحة جديدة فوق القارئ، نُحافظ على ثبات السطر المقروء بلا قفزة.
      if (lastWrittenTop !== null && Math.abs(root.scrollTop - lastWrittenTop) > 2) {
        acc += root.scrollTop - lastWrittenTop;
      }
      const pxPerSec = autoScrollPxPerSec(speedRef.current);
      acc += pxPerSec * dt;
      const maxScroll = root.scrollHeight - window.innerHeight;
      if (acc >= maxScroll - 2) {
        acc = maxScroll;
        root.scrollTop = acc;
        setAutoScroll(false);
        return;
      }
      root.scrollTop = acc;
      lastWrittenTop = root.scrollTop;
      // تحديث الصفحة الحالية دوريًا حتى تُرسم الصفحات التالية باستمرار عبر كامل المصحف (٦٠٤ صفحة).
      if (now - lastPageSync >= 260) {
        lastPageSync = now;
        const found = pageAtScroll(acc);
        setPage(current => (current === found ? current : found));
      }
      frame = requestAnimationFrame(tick);
    };
    const pause = (event: Event) => {
      const target = event.target as Node | null;
      // التفاعل مع أزرار شريط التمرير والسرعة لا يوقف التمرير؛ لمس نص المصحف نفسه يوقفه فورًا.
      if (target && toolbarRef.current?.contains(target)) return;
      setAutoScroll(false);
    };
    window.addEventListener('wheel', pause, {passive: true});
    window.addEventListener('touchstart', pause, {passive: true});
    window.addEventListener('rabbani:scroll-top', pause);
    frame = requestAnimationFrame(tick);
    return () => {
      autoScrollingRef.current = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', pause);
      window.removeEventListener('touchstart', pause);
      window.removeEventListener('rabbani:scroll-top', pause);
      root.style.scrollBehavior = prevBehavior;
      if (wakeLock) void wakeLock.release().catch(() => undefined);
    };
  }, [autoScroll, pageAtScroll]);

  // تتبّع أقصى صفحة وصل إليها القارئ (لتقدم الختمة).
  useEffect(() => {
    setMaxPage(current => {
      if (page <= current) return current;
      try { localStorage.setItem('quran-khatmah-maxpage', String(page)); } catch { /* تجاهل */ }
      return page;
    });
  }, [page]);

  useEffect(() => {
    try { localStorage.setItem('quran-khatmah-pace', String(khatmahPace)); } catch { /* تجاهل */ }
  }, [khatmahPace]);

  useEffect(() => {
    if (!currentReciter || !currentMoshaf) return;
    saveSelectedReciterPref({
      reciterId: currentReciter.id,
      moshafId: currentMoshaf.id,
      reciterName: currentReciter.name,
      moshafName: currentMoshaf.name,
    });
  }, [currentReciter, currentMoshaf]);

  useEffect(() => {
    try { localStorage.setItem('quran-play-scope-v2', playScope); } catch { /* تجاهل */ }
  }, [playScope]);

  // أثناء فتح لوحة: منع تمرير الصفحة (لتوسيط صحيح وتجنب شريط التمرير).
  useEffect(() => {
    const open = Boolean(active) || bookmarksOpen || khatmahOpen || recitersModalOpen || searchOpen || moreOpen;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    if (open) { document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'; }
    return () => { document.body.style.overflow = prevBody; document.documentElement.style.overflow = prevHtml; };
  }, [active, bookmarksOpen, khatmahOpen, recitersModalOpen, searchOpen, moreOpen]);

  // انتقال واحد لكل الحالات: صفحات المصحف بتتشال من DOM في الاستماع، فالانتقال
  // بيتسجّل في pendingPage وبيتنفّذ بعد ما الوضع يبقى قراءة.
  const [pendingPage, setPendingPage] = useState<number | null>(null);
  const pendingSurahRef = useRef<number | undefined>(undefined);
  const goToPage = useCallback((target: number, surah?: number) => {
    if (modeRef.current === 'read') { scrollToPage(target, surah); return; }
    pendingSurahRef.current = surah;
    setPendingPage(target);
    setMode('read');
  }, [scrollToPage]);
  useEffect(() => {
    if (mode !== 'read' || pendingPage === null) return;
    const id = requestAnimationFrame(() => { scrollToPage(pendingPage, pendingSurahRef.current); pendingSurahRef.current = undefined; setPendingPage(null); });
    return () => cancelAnimationFrame(id);
  }, [mode, pendingPage, scrollToPage]);

  const isMushafAudio = audioState.category === 'quran';
  const clockPlaying = isMushafAudio && audioState.status === 'playing';
  const clockTime = isMushafAudio ? audioState.currentTime : 0;
  const clockDuration = isMushafAudio ? audioState.duration : 0;
  const khatmaPct = Math.min(100, Math.round((maxPage / pages.length) * 100));
  const surahNow = isMushafAudio && audioState.currentTrack?.meta?.surah
    ? Number(audioState.currentTrack.meta.surah)
    : (pages[page - 1]?.verses[0]?.s ?? 1);
  const surahNowInfo = surahInfo(asset, surahNow);
  const nextSurahInfo = surahNow < asset.surahs.length ? surahInfo(asset, surahNow + 1) : undefined;
  const seekPct = clockDuration > 0 ? Math.min(100, clockTime / clockDuration * 100) : 0;
  const seekBy = (delta: number) => {
    if (!isMushafAudio || !clockDuration) return;
    void backgroundAudio.seekTo(Math.min(clockDuration, Math.max(0, clockTime + delta)));
  };

  const jump = () => {
    if (jumpKind === 'surah') {
      const target = surahFirstPage.get(Number(jumpValue));
      if (target) { goToPage(target, Number(jumpValue)); setSearchOpen(false); }
      return;
    }
    if (jumpKind === 'page') {
      const target = Number(jumpValue);
      if (target >= 1 && target <= pages.length) { goToPage(target); setSearchOpen(false); }
      return;
    }
    const value = Number(jumpValue);
    const verse = asset.verses.find(item => jumpKind === 'juz' ? item.j === value : item.h === value);
    if (verse) { goToPage(verse.p); setSearchOpen(false); }
  };

  const jumpOptions = useMemo(() => {
    if (jumpKind === 'surah') return asset.surahs.map(surah => ({value: String(surah.n), label: `${toLatinDigits(surah.n)} · ${surah.name}`}));
    if (jumpKind === 'page') return Array.from({length: pages.length}, (_, index) => ({value: String(index + 1), label: `صفحة ${toArabicNumber(index + 1)}`}));
    const total = jumpKind === 'juz' ? 30 : 60;
    return Array.from({length: total}, (_, index) => ({value: String(index + 1), label: `${jumpKind === 'juz' ? 'الجزء' : 'الحزب'} ${toLatinDigits(index + 1)}`}));
  }, [asset, jumpKind, pages.length]);

  useEffect(() => { setJumpValue('1'); }, [jumpKind]);

  // تغيير القارئ/الرواية/النطاق أثناء التشغيل: تحديث المصدر في المكان (إعادة تشغيل من الموضع الحالي).
  const prevReciterRef = useRef(`${reciterId}:${moshafId}`);
  useEffect(() => {
    const key = `${reciterId}:${moshafId}`;
    if (prevReciterRef.current === key) return;
    prevReciterRef.current = key;
    if (playStateRef.current === 'idle') return;
    const playingSurah = Number(currentKey.split(':')[0]) || (pages[page - 1]?.verses[0]?.s ?? 1);
    const idx = Math.max(0, asset.verses.findIndex(v => v.s === playingSurah && v.a === 1));
    const ss = currentStopSurahRef.current;
    const t = setTimeout(() => { void playContinuousFrom(idx, ss); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reciterId, moshafId]);

  const prevScopeRef = useRef(playScope);
  useEffect(() => {
    if (prevScopeRef.current === playScope) return;
    prevScopeRef.current = playScope;
    if (playStateRef.current === 'idle') return;
    let startIndex = 0;
    const startSurah = pages[page - 1]?.verses[0]?.s ?? 1;
    if (playScope === 'surah') {
      const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
      if (idx >= 0) startIndex = idx;
    } else if (playScope === 'fromHere') {
      const first = pages[page - 1]?.verses[0];
      const idx = first ? asset.verses.findIndex(v => v.s === first.s && v.a === first.a) : 0;
      if (idx >= 0) startIndex = idx;
    } else {
      startIndex = 0;
    }
    const stopSurah = playScope === 'surah' ? startSurah : undefined;
    currentStopSurahRef.current = stopSurah;
    const t = setTimeout(() => { void playContinuousFrom(startIndex, stopSurah); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playScope]);

  // Handler for the single Play/Pause button (shared by desktop & mobile).
  const togglePlay = () => {
    if (playState === 'idle') {
      let startIndex = 0;
      const startSurah = pages[page - 1]?.verses[0]?.s ?? 1;
      if (playScope === 'surah') {
        const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
        if (idx >= 0) startIndex = idx;
      } else if (playScope === 'fromHere') {
        const first = pages[page - 1]?.verses[0];
        const idx = first ? asset.verses.findIndex(v => v.s === first.s && v.a === first.a) : 0;
        if (idx >= 0) startIndex = idx;
      } else {
        startIndex = 0;
      }
      const stopSurah = playScope === 'surah' ? startSurah : undefined;
      setActive(null);
      void playContinuousFrom(startIndex, stopSurah);
    } else if (playState === 'playing') {
      pauseContinuous();
    } else {
      resumeContinuous();
    }
  };

  // Always render mobile sheet inside 480px shell and scroll selected ayah into view.
  useEffect(() => {
    if (!active) return;
    ayahRef.current = active;
    const ayahEl = document.querySelector(`[data-ayah="${active.s}:${active.a}"]`) as HTMLElement | null;
    if (ayahEl) {
      const rect = ayahEl.getBoundingClientRect();
      const target = window.scrollY + rect.top - window.innerHeight / 3;
      window.scrollTo({top: Math.max(0, target), behavior: 'smooth'});
    }
  }, [active]);

  const quickJumps = useMemo(() => resolveQuickJumps(asset.surahs, n => surahFirstPage.get(n), search, pages.length), [asset, surahFirstPage, search, pages.length]);
  const results = useMemo(() => (search.trim().length >= 2 ? searchVerses(asset, search, 30) : []), [asset, search]);

  // Esc / initial focus / swipe down for mobile ayah sheet.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recitersModalOpen) { setRecitersModalOpen(false); return; }
        closePopover();
      }
    };
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => {
      const pop = popoverRef.current;
      if (pop) {
        const focusable = pop.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (focusable) focusable.focus();
      }
    }, 50);
    let startY = 0;
    const handle = popoverRef.current?.querySelector('.mf-drag-handle');
    const onTouchStart = (e: Event) => { startY = (e as TouchEvent).touches[0].clientY; };
    const onTouchEnd = (e: Event) => {
      const endY = (e as TouchEvent).changedTouches[0].clientY;
      if (endY - startY > 60) { closePopover(); }
    };
    if (handle) {
      handle.addEventListener('touchstart', onTouchStart, {passive: true});
      handle.addEventListener('touchend', onTouchEnd, {passive: true});
    }
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      if (handle) {
        handle.removeEventListener('touchstart', onTouchStart);
        handle.removeEventListener('touchend', onTouchEnd);
      }
    };
  }, [active, closePopover, recitersModalOpen]);

  const meta = pageMeta.get(page);

  const selectVerse = useCallback((verse: QuranVerse) => {
    if (active && active.s === verse.s && active.a === verse.a) {
      setActive(null);
      stopAudio();
      return;
    }
    setActive(verse);
    setSheetTab('tafsir');
    // نملأ الحقل بالملاحظة المحفوظة لنفس الآية، فإعادة الحفظ تحدّثها بدل ما تكرّرها.
    const saved = (stateRef.current.notes ?? []).find(n => n.surah === verse.s && n.ayahStart === verse.a);
    setNoteText(saved?.body ?? '');
  }, [active]);

  const nextFirstPage = nextSurahInfo ? surahFirstPage.get(nextSurahInfo.n) : undefined;
  const nextJuz = nextSurahInfo ? asset.verses.find(v => v.s === nextSurahInfo.n)?.j : undefined;
  const offlineHere = currentMoshaf && isSurahOfflineDownloaded(currentMoshaf.id, pages[page - 1]?.verses[0]?.s ?? 1);

  return <div className="mf-shell" data-mode={mode}>
    <header className="mf-header">
      {onBack && <button type="button" className="mf-back" onClick={onBack} aria-label="رجوع"><ChevronRight size={22}/></button>}
      <div className="mf-header-t">
        <strong>المصحف الشريف</strong>
        <span>{mode === 'read' ? 'القراءة' : 'الاستماع'}</span>
      </div>
      <button type="button" className="mf-more" onClick={() => setMoreOpen(true)} aria-label="المزيد"><MoreHorizontal size={22}/></button>
    </header>

    <div className="mf-meta">
      <span className="mf-meta-text">{meta ? `صفحة ${toArabicNumber(page)} من ${toArabicNumber(pages.length)} · الجزء ${toLatinDigits(meta.juz)} · الحزب ${toLatinDigits(meta.hizb)}` : `صفحة ${toArabicNumber(page)}`}</span>
      <button type="button" className="mf-khatma-chip" onClick={() => setKhatmahOpen(true)}>
        <span className="mf-ring" aria-hidden="true" style={{['--mf-pct' as string]: `${khatmaPct}%`}}/>{`الختمة ${toLatinDigits(khatmaPct)}%`}
      </button>
    </div>

    {mode === 'read' ? (
      <>
        <MushafPageList
          asset={asset}
          pages={pages}
          surahStarts={surahStarts}
          sajdaKeys={sajdaKeys}
          basmala={basmala}
          fontSize={fontSize}
          activeKey={active ? `${active.s}:${active.a}` : ''}
          playingKey={playingKey}
          onSelect={selectVerse}
          registerPage={registerPage}
          rangeStart={range.start}
          rangeEnd={range.end}
          offsets={offsets}
          totalHeight={totalHeight}
          wrapRef={wrapRef}
        />

        <section
          ref={toolbarRef}
          className={`mf-toolbar mf-reading-dock${autoScroll ? ' is-scrolling' : ''}${toolsOpen ? ' is-expanded' : ''}${audioState.status !== 'idle' && audioState.currentTrack ? ' has-mini-player' : ''}`}
          aria-label="أدوات القراءة"
        >
          {toolsOpen && (
            <div className="mf-dock-drawer">
              <div className="mf-speed">
                <div className="mf-speed-head">
                  <span className="mf-tool-label">سرعة التمرير التلقائي</span>
                  <span className="mf-speed-val">{autoScrollSpeedLabel(autoSpeed)}</span>
                </div>
                <div className="mf-speed-presets" role="group" aria-label="درجات سرعة التمرير">
                  {AUTO_SCROLL_SPEEDS.map(preset => {
                    const isActive = autoScrollSpeedLabel(autoSpeed) === preset.label;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        aria-pressed={isActive}
                        className={`mf-speed-chip${isActive ? ' on' : ''}`}
                        onClick={() => setAutoSpeed(preset.value)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="range"
                  min={40}
                  max={1400}
                  step={20}
                  value={autoSpeed}
                  onChange={event => setAutoSpeed(Number(event.target.value))}
                  aria-label="سرعة التمرير التلقائي"
                  className="mf-slider"
                />
              </div>

              <div className="mf-dock-font-row">
                <span className="mf-tool-label">حجم خط المصحف</span>
                <div className="mf-stepper">
                  <button type="button" aria-label="تصغير الخط" onClick={() => setFontSize(value => Math.max(18, value - 1))}>−</button>
                  <b>{toLatinDigits(fontSize)}</b>
                  <button type="button" aria-label="تكبير الخط" onClick={() => setFontSize(value => Math.min(42, value + 1))}>+</button>
                </div>
              </div>

              {autoScroll && <p className="mf-dock-hint">المس أي موضع في نص المصحف للإيقاف المؤقت</p>}
              {offlineHere && <span className="mf-offline-pill"><CheckCircle2 size={13}/> السورة متاحة دون إنترنت</span>}
            </div>
          )}

          <div className="mf-dock-bar">
            <button
              type="button"
              role="switch"
              aria-checked={autoScroll}
              aria-label="تمرير تلقائي"
              className={`mf-as-btn${autoScroll ? ' on' : ''}`}
              onClick={() => setAutoScroll(value => !value)}
            >
              {autoScroll ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
              <span>{autoScroll ? 'إيقاف التمرير' : 'تمرير تلقائي'}</span>
              {autoScroll && <i className="mf-as-pulse" aria-hidden="true"/>}
            </button>

            <div className="mf-as-quick" aria-label="التحكم السريع بالسرعة">
              <button
                type="button"
                className="mf-as-step"
                aria-label="إبطاء التمرير"
                disabled={autoSpeed <= AUTO_SCROLL_SPEEDS[0].value}
                onClick={() => setAutoSpeed(v => stepAutoScrollSpeed(v, -1))}
              >
                <Minus size={15} aria-hidden="true"/>
              </button>
              <button
                type="button"
                className="mf-as-speed-btn"
                aria-expanded={toolsOpen}
                aria-label={`سرعة التمرير: ${autoScrollSpeedLabel(autoSpeed)}`}
                onClick={() => setToolsOpen(open => !open)}
              >
                <span className="mf-speed-val">{autoScrollSpeedLabel(autoSpeed)}</span>
              </button>
              <button
                type="button"
                className="mf-as-step"
                aria-label="تسريع التمرير"
                disabled={autoSpeed >= AUTO_SCROLL_SPEEDS[AUTO_SCROLL_SPEEDS.length - 1].value}
                onClick={() => setAutoSpeed(v => stepAutoScrollSpeed(v, 1))}
              >
                <Plus size={15} aria-hidden="true"/>
              </button>
            </div>

            <button
              type="button"
              className={`mf-dock-tools-btn${toolsOpen ? ' on' : ''}`}
              aria-expanded={toolsOpen}
              aria-label={toolsOpen ? 'إغلاق أدوات القراءة' : 'الخط وسرعة التمرير'}
              onClick={() => setToolsOpen(open => !open)}
            >
              {toolsOpen ? <ChevronUp size={17} aria-hidden="true"/> : <SlidersHorizontal size={16} aria-hidden="true"/>}
            </button>
          </div>
        </section>
      </>
    ) : (
      <>
        <section className="mf-player">
          <div className="mf-player-head">
            <h2>{surahNowInfo?.name ?? ''}</h2>
            <span className="mf-player-sub">{surahNowInfo ? `${arabicSurahType(surahNowInfo.type)} · ${toLatinDigits(surahNowInfo.ayahs)} آية · الجزء ${toLatinDigits(asset.verses.find(v => v.s === surahNowInfo.n)?.j ?? 1)}` : ''}</span>
          </div>
          <div className="mf-who">
            <b>{currentReciter?.name}</b>
            <span className="mf-dot" aria-hidden="true"/>
            <span className="mf-chip">{currentMoshaf?.name}</span>
          </div>
          <div className="mf-seek">
            <div className="mf-seek-bar"><i style={{width: `${seekPct}%`}}/></div>
            <div className="mf-seek-times" dir="ltr">
              <span>{formatAudioClock(clockTime)}</span>
              <span>{formatAudioClock(clockDuration)}</span>
            </div>
          </div>
          <div className="mf-controls">
            <button type="button" className="mf-skip" aria-label="رجوع 15 ثانية" onClick={() => seekBy(-15)} disabled={!clockDuration}><RotateCcw size={26}/><i>15</i></button>
            <button type="button" className="mf-play-big" aria-label={clockPlaying ? 'إيقاف مؤقت' : 'تشغيل'} onClick={togglePlay}>{clockPlaying ? <Pause size={30}/> : <Play size={30}/>}</button>
            <button type="button" className="mf-skip" aria-label="تقديم 15 ثانية" onClick={() => seekBy(15)} disabled={!clockDuration}><RotateCw size={26}/><i>15</i></button>
          </div>
        </section>

        <section className="mf-panel">
          <h3>إعدادات الاستماع</h3>
          <div className="mf-field">
            <label htmlFor="mf-reciter">القارئ</label>
            <div className="mf-select">
              <select id="mf-reciter" value={reciterId} aria-label="القارئ" onChange={event => {
                const id = Number(event.target.value);
                setReciterId(id);
                const picked = reciters.find(r => r.id === id);
                const m = picked ? defaultMoshaf(picked) : undefined;
                if (m) setMoshafId(m.id);
              }}>
                {selectOptionsReciters.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
          </div>
          {currentReciter && currentReciter.moshaf.length > 1 && (
            <div className="mf-field">
              <label htmlFor="mf-moshaf">الرواية</label>
              <div className="mf-select">
                <select id="mf-moshaf" value={currentMoshaf?.id ?? moshafId} aria-label="الرواية" onChange={event => setMoshafId(Number(event.target.value))}>
                  {currentReciter.moshaf.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="mf-field">
            <label>النطاق</label>
            <div className="mf-seg" role="group" aria-label="نطاق التشغيل">
              <button type="button" aria-pressed={playScope === 'surah'} className={playScope === 'surah' ? 'on' : ''} onClick={() => setPlayScope('surah')}>هذه السورة</button>
              <button type="button" aria-pressed={playScope === 'fromHere'} className={playScope === 'fromHere' ? 'on' : ''} onClick={() => setPlayScope('fromHere')}>من هنا</button>
              <button type="button" aria-pressed={playScope === 'all'} className={playScope === 'all' ? 'on' : ''} onClick={() => setPlayScope('all')}>المصحف كاملًا</button>
            </div>
          </div>
          {offlineHere && <span className="mf-offline-pill"><CheckCircle2 size={13}/> السورة متاحة دون إنترنت</span>}
          <div className="mf-audio-extra">
            <button type="button" className="mf-link-row" onClick={() => setRecitersModalOpen(true)}>
              <span><Users size={16}/> القراء والتحميل ({toLatinDigits(reciters.length || 244)}+)</span><ChevronLeft size={17} aria-hidden="true"/>
            </button>
          </div>
        </section>

        {nextSurahInfo && nextFirstPage && (
          <button type="button" className="mf-next" onClick={() => goToPage(nextFirstPage)}>
            <span className="mf-next-l">التالي</span>
            <span className="mf-next-t">
              <strong>{nextSurahInfo.name}</strong>
              <span>{toLatinDigits(nextSurahInfo.ayahs)} آية · الجزء {toLatinDigits(nextJuz ?? 1)}</span>
            </span>
            <ChevronLeft size={17} aria-hidden="true"/>
          </button>
        )}
      </>
    )}

    <nav className="mf-tabbar" aria-label="تنقل المصحف">
      <button type="button" className={mode === 'read' ? 'on' : ''} aria-current={mode === 'read' ? 'page' : undefined} onClick={() => goToPage(page)}>القراءة</button>
      <button type="button" className={mode === 'listen' ? 'on' : ''} aria-current={mode === 'listen' ? 'page' : undefined} onClick={() => setMode('listen')}>الاستماع</button>
      <button type="button" onClick={() => setSearchOpen(true)}>بحث</button>
      <button type="button" onClick={() => setBookmarksOpen(true)}>علاماتي{bookmarks.length > 0 && <span className="mf-badge">{toLatinDigits(bookmarks.length)}</span>}</button>
    </nav>

    {searchOpen && <div className="mf-sheet-backdrop" onClick={() => setSearchOpen(false)}>
      <div className="mf-sheet mf-search-sheet" role="dialog" aria-label="البحث والانتقال" onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={searchTab === 'search'} onClick={() => setSearchTab('search')}>بحث</button>
          <button type="button" role="tab" aria-selected={searchTab === 'jump'} onClick={() => setSearchTab('jump')}>انتقال</button>
          <button type="button" className="mf-icon-btn" onClick={() => setSearchOpen(false)} aria-label="إغلاق"><X size={18}/></button>
        </div>
        {searchTab === 'search' ? (
          <div className="mf-search">
            <label><Search size={15}/><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="ابحث بالكلمة (بحث إملائي منفصل عن نص المصحف)"/></label>
            {quickJumps.length > 0 && <ul className="mf-quick-jumps" aria-label="انتقال مباشر">{quickJumps.map(q => (
              <li key={q.kind === 'surah' ? `s${q.surah}` : `p${q.page}`}>
                <button type="button" className="mf-quick-jump" onClick={() => { setSearchOpen(false); setSearch(''); if (q.kind === 'surah') goToPage(q.page, q.surah); else goToPage(q.page); }}>
                  <strong>{q.kind === 'surah' ? `اذهب إلى سورة ${q.name} · صفحة ${toArabicNumber(q.page)}` : `اذهب إلى صفحة ${toArabicNumber(q.page)}`}</strong>
                </button>
              </li>
            ))}</ul>}
            {search.trim().length >= 2 && <p className="muted small">{toLatinDigits(results.length)} نتيجة{results.length >= 30 ? ' (أول 30)' : ''}</p>}
            <ul>{results.map(result => (
              <li key={`${result.verse.s}:${result.verse.a}`}>
                <button type="button" onClick={() => { setSearchOpen(false); setSearch(''); goToPage(result.verse.p); selectVerse(result.verse); }}>
                  <strong>{result.surahName} · آية {toArabicNumber(result.verse.a)} · صفحة {toArabicNumber(result.verse.p)}</strong>
                  <span>{result.body.length > 140 ? `${result.body.slice(0, 140)}…` : result.body}</span>
                </button>
              </li>
            ))}</ul>
            {search.trim().length >= 2 && results.length === 0 && <p className="muted small">لا توجد نتائج مطابقة.</p>}
          </div>
        ) : (
          <div className="mf-jump">
            <div className="mf-field">
              <label htmlFor="mf-jump-kind">النوع</label>
              <div className="mf-select">
                <select id="mf-jump-kind" value={jumpKind} onChange={event => setJumpKind(event.target.value as typeof jumpKind)} aria-label="نوع الانتقال">
                  <option value="surah">سورة</option><option value="juz">جزء</option><option value="hizb">حزب</option><option value="page">صفحة</option>
                </select>
              </div>
            </div>
            <div className="mf-field">
              <label htmlFor="mf-jump-to">الانتقال إلى</label>
              <div className="mf-select">
                <select id="mf-jump-to" value={jumpValue} onChange={event => setJumpValue(event.target.value)} aria-label="الانتقال إلى">
                  {jumpOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
            </div>
            <button type="button" className="mf-btn primary" onClick={jump} aria-label="اذهب">اذهب</button>
          </div>
        )}
      </div>
    </div>}

    {moreOpen && <div className="mf-sheet-backdrop" onClick={() => setMoreOpen(false)}>
      <div className="mf-sheet mf-more-sheet" role="dialog" aria-label="المزيد" onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <button type="button" className="mf-link-row" onClick={() => { setMoreOpen(false); setRecitersModalOpen(true); }}>
          <span><Users size={16}/> القراء والتحميل ({toLatinDigits(reciters.length || 244)}+)</span><ChevronLeft size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="mf-link-row" onClick={() => { setMoreOpen(false); setKhatmahOpen(true); }}>
          <span><ChevronsLeft size={16}/> تقدم الختمة</span><ChevronLeft size={17} aria-hidden="true"/>
        </button>
      </div>
    </div>}


    {active && <div
      className="mf-sheet-backdrop mf-scrim-light"
      onClick={e => { if (e.target === e.currentTarget) { closePopover(); } }}
    >
      <div
        ref={popoverRef}
        className="mf-sheet mf-sheet-mobile"
        role="dialog"
        aria-modal="true"
        aria-label={`${surahInfo(asset, active.s)?.name ?? `سورة ${active.s}`}: ${toArabicNumber(active.a)}`}
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-head">
          <div>
            <strong>{surahInfo(asset, active.s)?.name ?? `سورة ${active.s}`}: {toArabicNumber(active.a)}</strong>
            <small className="muted">صفحة {toArabicNumber(active.p)} · الجزء {toLatinDigits(active.j)}</small>
          </div>
          <button type="button" className="mf-icon-btn" onClick={() => { closePopover(); }} aria-label="إغلاق"><X size={18}/></button>
        </div>

        <div className="mf-sheet-reciter-bar">
          <label className="mf-sheet-reciter-select">
            <span className="mf-sheet-reciter-label"><Users size={14} aria-hidden="true"/> القارئ</span>
            <select
              value={reciterId}
              aria-label="اختيار القارئ لتلاوة الآية أو المواصلة من هنا"
              onChange={event => {
                const id = Number(event.target.value);
                setReciterId(id);
                const picked = reciters.find(r => r.id === id);
                const m = picked ? defaultMoshaf(picked) : undefined;
                if (m) setMoshafId(m.id);
              }}
            >
              {selectOptionsReciters.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="mf-btn soft mf-sheet-reciter-more"
            onClick={() => setRecitersModalOpen(true)}
            aria-label="فتح قائمة كل القراء"
          >
            <Users size={15} aria-hidden="true"/> كل القراء
          </button>
        </div>

        <div className="mf-sheet-actions">
          <button type="button" className={sheetTab === 'tafsir' ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => setSheetTab('tafsir')}>تفسير</button>
          <button type="button" className={sheetTab === 'translation' ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => setSheetTab('translation')}>ترجمة</button>
          <button type="button" className={playingKey === `${active.s}:${active.a}` ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => void playAyah(active)}>
            {audioLoading ? <Loader2 size={18} className="spin"/> : playingKey === `${active.s}:${active.a}` ? <Square size={18}/> : <Play size={18}/>} تشغيل
          </button>
          <button type="button" className="mf-btn soft" onClick={() => { if (active) { const idx = asset.verses.findIndex(v => v.s === active.s && v.a === active.a); if (idx >= 0) { setActive(null); void playContinuousFrom(idx, undefined); } } }}><Play size={18}/> متواصل من هنا</button>
          <button type="button" className="mf-btn soft" onClick={async () => { await copyText(`${verseBody(active.t)} (${surahInfo(asset, active.s)?.name ?? active.s}: ${toArabicNumber(active.a)})`); notify('نُسخت الآية مع مرجعها.'); }}><Copy size={18}/> نسخ</button>
          <button type="button" className="mf-btn soft" onClick={async () => { const result = await shareText(`${verseBody(active.t)} (${surahInfo(asset, active.s)?.name ?? active.s}: ${toArabicNumber(active.a)})`); notify(result === 'shared' ? 'فُتحت المشاركة.' : 'نُسخت الآية للمشاركة.'); }}><Share2 size={18}/> مشاركة</button>
          <button type="button" className={isBookmarked(active) ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => toggleBookmark(active)}>
            {isBookmarked(active) ? <BookmarkCheck size={18}/> : <Bookmark size={18}/>} علامة
          </button>
        </div>

        {sheetTab !== 'actions' && <div className="mf-sheet-content">
          <label className="mf-content-select">{sheetTab === 'tafsir' ? 'التفسير' : 'الترجمة'}
            <select value={sheetTab === 'tafsir' ? tafsirId : translationId} onChange={event => sheetTab === 'tafsir' ? setTafsirId(Number(event.target.value)) : setTranslationId(Number(event.target.value))}>
              {(sheetTab === 'tafsir' ? TAFSIRS : TRANSLATIONS).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {!online && <p className="mf-content-note"><WifiOff size={13}/> لا يوجد اتصال: ما فُتح سابقًا من تفسير وترجمة محفوظ على الجهاز، وغيره يحتاج إنترنت.</p>}
          {content.status === 'loading' && <p className="muted small">جارٍ التحميل…</p>}
          {content.status === 'error' && <p className="muted small" role="alert">{online ? content.error : 'غير متاح دون اتصال.'}</p>}
          {content.status === 'empty' && <p className="muted small">{sheetTab === 'tafsir' ? 'لا يوجد تفسير لهذه الآية في هذا المصدر.' : 'لا توجد ترجمة لهذه الآية في هذا المصدر.'}</p>}
          {content.status === 'success' && <p className="mf-content-text">{content.data}</p>}
        </div>}

        <div className="mf-sheet-note">
          <label>ملاحظة شخصية على هذه الآية
            <textarea aria-label="تأمل أو فائدة خاصة بك على هذه الآية" value={noteText} onChange={event => setNoteText(event.target.value)} maxLength={4000} placeholder="تأمل أو فائدة خاصة بك… تبقى على هذا الجهاز."/>
          </label>
          <button type="button" className="mf-btn primary mf-btn-full" onClick={addNote}><StickyNote size={18}/> {existingNote ? 'تحديث الملاحظة' : 'حفظ الملاحظة'}</button>
          {notesForActive.length > 0 && <ul className="mf-note-list">
            {notesForActive.map(note => (
              <li key={note.id}>
                <p>{note.body}</p>
                <button type="button" className="icon-btn" aria-label="حذف الملاحظة" onClick={() => deleteNote(note.id)}><Trash2 size={15}/></button>
              </li>
            ))}
          </ul>}
        </div>
        <p className="mf-sheet-foot"><InternetBadge compact/> التلاوة: {currentReciter?.name ?? 'مشاري العفاسي'} — تعمل مباشرة عبر الإنترنت أو دون اتصال للسور المنزَّلة؛ النص والتفسير المحفوظ لا يحتاجان.</p>
      </div>
    </div>}

    {bookmarksOpen && <div className="mf-sheet-backdrop" onClick={() => setBookmarksOpen(false)}>
      <div className="mf-sheet" role="dialog" aria-label="علاماتي" onClick={event => event.stopPropagation()}>
        <div className="mf-sheet-head">
          <div><strong>علاماتي</strong><small className="muted"> {toLatinDigits(bookmarks.length)} علامة — محفوظة على هذا الجهاز</small></div>
          <button type="button" className="icon-btn" onClick={() => setBookmarksOpen(false)} aria-label="إغلاق"><X size={18}/></button>
        </div>
        {bookmarks.length === 0 ? <p className="muted">لا توجد علامات بعد. افتح آية ثم اضغط «علامة».</p> : <ul className="mf-bookmark-list">
          {bookmarks.map(bm => (
            <li key={bm.id}>
              <div className="mf-bm-row">
                <input className="mf-bm-name" value={bm.name ?? bm.label} onChange={event => {
                  const value = event.target.value;
                  patch({bookmarks: (stateRef.current.bookmarks ?? []).map(item => item.id === bm.id ? {...item, name: value} : item)});
                }} aria-label="اسم العلامة"/>
                <small className="muted">{surahInfo(asset, bm.surah)?.name ?? `سورة ${bm.surah}`} · آية {toArabicNumber(bm.ayah)} · صفحة {toArabicNumber(bm.page ?? (asset.verses.find(v => v.s === bm.surah && v.a === bm.ayah)?.p ?? 1))}</small>
              </div>
              <div className="mf-bm-actions">
                <button type="button" className="soft-btn" onClick={() => { const target = bm.page ?? (asset.verses.find(v => v.s === bm.surah && v.a === bm.ayah)?.p ?? 1); setBookmarksOpen(false); goToPage(target); const v = asset.verses.find(x => x.s === bm.surah && x.a === bm.ayah); if (v) { setActive(v); setSheetTab('actions'); } }}>انتقال</button>
                <button type="button" className="icon-btn" aria-label="حذف العلامة" onClick={() => { patch({bookmarks: (stateRef.current.bookmarks ?? []).filter(item => item.id !== bm.id)}); notify('أُزيلت العلامة.'); }}><Trash2 size={15}/></button>
              </div>
            </li>
          ))}
        </ul>}
        <div className="mf-notes-section">
          <div className="mf-sheet-head"><div><strong>ملاحظاتي</strong><small className="muted"> {toLatinDigits(notes.length)} ملاحظة — محفوظة على هذا الجهاز</small></div></div>
          {notes.length === 0 ? <p className="muted">لا توجد ملاحظات بعد. افتح آية واكتب ملاحظتك في تبويب التفسير.</p> : <ul className="mf-note-list">
            {notes.map(note => (
              <li key={note.id}>
                <p>{note.body}</p>
                <small className="muted">{surahInfo(asset, note.surah)?.name ?? `سورة ${note.surah}`} · آية {toLatinDigits(note.ayahStart)}</small>
                <button type="button" className="icon-btn" aria-label="حذف الملاحظة" onClick={() => deleteNote(note.id)}><Trash2 size={15}/></button>
              </li>
            ))}
          </ul>}
        </div>
      </div>
    </div>}

    {khatmahOpen && <div className="mf-sheet-backdrop" onClick={() => { setKhatmahOpen(false); setConfirmKhatmahReset(false); }}>
      <div className="mf-sheet" role="dialog" aria-label="تقدم الختمة" onClick={event => event.stopPropagation()}>
        <div className="mf-sheet-head">
          <div><strong>تقدم الختمة</strong><small className="muted"> تتبّع تقدمك في المصحف (٦٠٤ صفحة)</small></div>
          <button type="button" className="icon-btn" onClick={() => { setKhatmahOpen(false); setConfirmKhatmahReset(false); }} aria-label="إغلاق"><X size={18}/></button>
        </div>
        <div className="mf-khatmah">
          <div className="mf-khatmah-bar" role="progressbar" aria-valuenow={Math.round(maxPage / 604 * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{width: `${Math.max(2, Math.round(maxPage / 604 * 100))}%`}}/>
          </div>
          <p className="mf-khatmah-stat">أقصى صفحة وصلت إليها: <strong>{toArabicNumber(maxPage)}</strong> من {toArabicNumber(604)} ({toLatinDigits(Math.round(maxPage / 604 * 100))}%)</p>
          <p className="muted small">الصفحة الحالية: {toArabicNumber(page)} · الجزء {toLatinDigits(pageMeta.get(page)?.juz ?? 1)} · الحزب {toLatinDigits(pageMeta.get(page)?.hizb ?? 1)}</p>
          <label className="mf-khatmah-pace">وتيرة القراءة (صفحات/يوم)
            <select value={khatmahPace} onChange={event => setKhatmahPace(Number(event.target.value))}>
              {[3, 5, 10, 15, 20].map(value => <option key={value} value={value}>{toLatinDigits(value)}</option>)}
            </select>
          </label>
          {maxPage < 604 && <p className="muted small">المتبقي {toArabicNumber(604 - maxPage)} صفحة ≈ {toLatinDigits(Math.ceil((604 - maxPage) / khatmahPace))} يومًا بوتيرتك.</p>}
          {maxPage >= 604 && <p className="mf-khatmah-done">أتممت ختمة — تهانينا. أعد الضبط لبدء ختمة جديدة.</p>}
          {confirmKhatmahReset ? (
            <div className="notif-confirm">
              <p>هل تريد إعادة ضبط تقدم الختمة إلى صفحة 1؟</p>
              <div style={{display: 'flex', gap: 8}}>
                <button type="button" className="primary" onClick={() => { setMaxPage(1); try { localStorage.setItem('quran-khatmah-maxpage', '1'); } catch { /* تجاهل */ } setConfirmKhatmahReset(false); notify('أُعيد ضبط التقدم.'); }}>تأكيد إعادة الضبط</button>
                <button type="button" className="soft-btn" onClick={() => setConfirmKhatmahReset(false)}>إلغاء</button>
              </div>
            </div>
          ) : (
            <button type="button" className="soft-btn" onClick={() => setConfirmKhatmahReset(true)}>إعادة ضبط</button>
          )}
        </div>
      </div>
    </div>}

    {recitersModalOpen && <div className="mf-sheet-backdrop mf-sheet-backdrop-reciters" onClick={() => setRecitersModalOpen(false)}>
      <div className="mf-sheet mf-sheet-reciters" role="dialog" aria-modal="true" aria-label="مكتبة القراء والتحميل للموبايل" onClick={event => event.stopPropagation()}>
        <div className="mf-sheet-reciters-head">
          <div className="mf-drag-handle" aria-hidden="true"/>
          <div className="mf-sheet-head">
            <div>
              <strong>مكتبة القراء والتلاوات</strong>
              <small className="muted"> استمع مباشرة أو حمّل السور للاستماع دون إنترنت</small>
            </div>
            <button type="button" className="mf-icon-btn" onClick={() => setRecitersModalOpen(false)} aria-label="إغلاق"><X size={18}/></button>
          </div>
        </div>
        <div className="mf-sheet-reciters-body">
          <RecitersAudioLibrary
            asset={asset}
            notify={notify}
            selectedReciterId={reciterId}
            selectedMoshafId={currentMoshaf?.id}
            currentSurah={active?.s ?? pages[page - 1]?.verses[0]?.s ?? 1}
            compact
            onSelectReciter={(picked, pickedMoshaf, autoPlay) => {
              setReciterId(picked.id);
              setMoshafId(pickedMoshaf.id);
              setRecitersModalOpen(false);
              if (autoPlay) {
                const curSurah = active?.s ?? pages[page - 1]?.verses[0]?.s ?? 1;
                const startIdx = active
                  ? Math.max(0, asset.verses.findIndex(v => v.s === active.s && v.a === active.a))
                  : Math.max(0, asset.verses.findIndex(v => v.s === curSurah && v.a === 1));
                const stopS = playScope === 'surah' ? curSurah : undefined;
                if (active) setActive(null);
                void playContinuousFrom(startIdx, stopS, {reciter: picked, moshaf: pickedMoshaf});
              }
            }}
          />
        </div>
      </div>
    </div>}

    {offlineAudioNote && <div className="mf-audio-offline-note" role="status">
      <p><WifiOff size={14} aria-hidden="true"/> أنت غير متصل بالإنترنت. اتصل بالإنترنت لتشغيل هذه التلاوة، أو حمّل السورة مسبقًا لتسمعها بدون إنترنت.</p>
      <div className="mf-audio-offline-actions">
        {online && <button type="button" className="primary" disabled={surahDownloading} onClick={() => void downloadNoteSurah()}>{surahDownloading ? 'جارٍ التحميل…' : 'تحميل السورة'}</button>}
        <button type="button" className="soft-btn" onClick={() => { if (offlineNoteTimer.current !== null) { window.clearTimeout(offlineNoteTimer.current); offlineNoteTimer.current = null; } setOfflineAudioNote(null); }}>حسنًا</button>
      </div>
    </div>}

  </div>;
}

type ListProps = {
  asset: QuranAsset;
  pages: PageBlock[];
  surahStarts: Map<number, Set<number>>;
  sajdaKeys: Set<string>;
  basmala: string;
  fontSize: number;
  activeKey: string;
  playingKey: string;
  onSelect: (verse: QuranVerse) => void;
  registerPage: (index: number, el: HTMLDivElement | null) => void;
  rangeStart: number;
  rangeEnd: number;
  offsets: number[];
  totalHeight: number;
  wrapRef: React.MutableRefObject<HTMLDivElement | null>;
};

// قائمة الصفحات معزولة عن تحديثات التمرير: لا تُعاد إلا عند تغيّر محتوى فعلي،
// وكل صفحة خارج الشاشة تُستبعد من التخطيط والرسم عبر content-visibility.
const MushafPageList = function MushafPageList({asset, pages, surahStarts, sajdaKeys, basmala, fontSize, activeKey, playingKey, onSelect, registerPage, rangeStart, rangeEnd, offsets, totalHeight, wrapRef}: ListProps) {
  const visible = pages.slice(rangeStart - 1, rangeEnd);
  return <>
  <div className="mf-pages" style={{fontSize: `${fontSize}px`, position: 'relative', height: `${totalHeight}px`}} dir="rtl" ref={wrapRef}>
    {visible.map(block => {
      const starts = surahStarts.get(block.page);
      return <div key={block.page} className="mf-page" data-page={block.page} ref={el => registerPage(block.page - 1, el)}
        style={{position: 'absolute', top: `${offsets[block.page - 1] ?? 0}px`, insetInlineStart: 0, insetInlineEnd: 0, marginBottom: 0, contentVisibility: 'visible'}}>
        <div className="mf-page-head">
          <span>الجزء {toLatinDigits(block.verses[0]?.j ?? 1)}</span>
          <span className="mf-page-juz">صفحة {toArabicNumber(block.page)}</span>
          <span>الحزب {toLatinDigits(block.verses[0]?.h ?? 1)}</span>
        </div>
        <p className="mf-page-text">
          {block.verses.map(verse => {
            const key = `${verse.s}:${verse.a}`;
            const startsSurah = Boolean(starts?.has(verse.s) && verse.a === 1);
            return <span key={key}>
              {startsSurah && <span className="mf-surah-band" data-surah-start={verse.s}><span className="mf-surah-band-inner">سُورَةُ {surahInfo(asset, verse.s)?.name ?? ''}</span></span>}
              {startsSurah && showsBasmala(verse.s) && <span className="mf-basmala">{basmala}</span>}
              <span
                role="button"
                tabIndex={0}
                className={`mf-ayah ${activeKey === key ? 'active' : ''} ${playingKey === key ? 'playing' : ''}`}
                data-ayah={key}
                onClick={() => onSelect(verse)}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(verse); } }}
                aria-label={`الآية ${toArabicNumber(verse.a)} من سورة ${surahInfo(asset, verse.s)?.name ?? verse.s}`}
              >
                {verseBody(verse.t)}
                <span className="mf-marker">{verseMarker(verse.t) || `﴿${toArabicNumber(verse.a)}﴾`}</span>
                {sajdaKeys.has(key) && <span className="mf-sajda" title="موضع سجدة">۩</span>}
              </span>
            </span>;
          })}
        </p>
        <div className="mf-page-foot">{toArabicNumber(block.page)}</div>
      </div>;
    })}
  </div>
  <p className="mf-source">النص العثماني من {asset.source} · رواية {asset.narration}. </p>
  </>;
                                                 }

// jump-to-page fix
