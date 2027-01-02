// «المصحف الشريف» بترتيب صفحات المصحف (٦٠٤ صفحة): تمرير رأسي متصل،
// بحدود الصفحات وأرقامها وأسماء السور ومواضع الأجزاء والأحزاب.
// النص من أصل معتمد محلي، ولا يُعدّل حرف منه.
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark, BookmarkCheck, ChevronDown, ChevronLeft, Copy, Loader2, Moon, Pause, Play, Search,
  Share2, Square, StickyNote, Trash2, X, WifiOff, CheckCircle2, Users, ChevronRight, MoreHorizontal,
  RotateCcw, RotateCw, ChevronsLeft, SlidersHorizontal, Minus, Plus, ChevronUp
} from 'lucide-react';
import './mushaf-surah-picker.css';
import './mushaf-sleep-timer.css';
import {SurahPickerSheet, resolveCurrentSurah} from './SurahPickerSheet';
import SleepTimerSheet, {
  formatMinutesLabel, formatSleepTriggerLabel, readSleepFadePreference, writeSleepFadePreference
} from './SleepTimerSheet';
import ListenSettingsSheet from './ListenSettingsSheet';
import type {QuranAsset, QuranBookmark, QuranLearningState, QuranVerse} from '../../quran/types';
import {
  arabicSurahType, surahInfo, toArabicNumber, verseBody,
  searchVerses, basmalaText
} from '../../quran/content';
import {TRANSLATIONS, TAFSIRS, WORD_MEANINGS_ATTRIBUTION, fetchTafsir, fetchTranslation, type FetchState} from '../../quran/content-api';
import {loadGharibIndex, type GharibIndex} from '../../quran/gharib';
import {
  audioUrl, defaultMoshaf, loadReciters, moshafCategory, type Reciter, type ReciterMoshaf
} from '../../quran/audio';
import {
  DEFAULT_MP3QURAN_RECITER_ID, resolveSingleAyahUrl
} from '../../quran/ayah-audio';
import {clearOpenSurah, readOpenSurah} from './open-surah';
import {
  downloadReciterAudioPack, getSelectedReciterPref, isSurahOfflineDownloaded, offlineTrackId, saveSelectedReciterPref
} from '../../quran/offline-audio';
import RecitersAudioLibrary from './RecitersAudioLibrary';
import {backgroundAudio, formatAudioClock, INITIAL_SLEEP_TIMER} from '../../audio/background-player';
import {playReadiness} from './play-readiness';
import {PlayStatusNotice} from './PlayStatusNotice';
import {useBackgroundAudio} from '../../audio/useBackgroundAudio';
import type {AudioTrack} from '../../audio/types';
import {InternetBadge, useOnline} from '../../online';
import {emitAchievement, makeEntry} from '../../achievement/log';
import {dayKey} from '../../achievement/dates';
import {copyText, shareText} from './ui';
import {useBackHandler} from '../../navigation/useBackHandler';
import {toLatinDigits} from '../../lib/ui-numbers';
import {resolveQuickJumps} from '../../quran/quick-jump';
import {AUTO_SCROLL_SPEEDS, autoScrollPxPerSec, autoScrollSpeedLabel, noteTextAfterDelete, stepAutoScrollSpeed} from './mushaf-helpers';
import {MushafPageList, type GharibSelection, type PageBlock} from './MushafPageList';
import {
  formatBookmarkTime,
  removeBookmarksOnPage,
  resolveBookmarkPage,
  sortBookmarksNewestFirst,
  upsertBookmarkAsLatest,
} from './mushaf-bookmarks';
import {readAutoScrollSpeed, readGharibHighlight, readKhatmahMaxPage, readKhatmahPace, readPlayScope, writeAutoScrollSpeed, writeGharibHighlight, writeKhatmahMaxPage, writeKhatmahPace, writePlayScope} from '../../storage/quran-prefs';
import {useLocale} from '../../i18n/locale';
// إعادة تصدير للاختبارات القائمة التي تستوردها من هنا.
export {autoScrollPxPerSec, autoScrollSpeedLabel, noteTextAfterDelete, stepAutoScrollSpeed};

const SPEED_LABEL_EN: Record<string, string> = {
  'بطيء جدًا': 'Very Slow',
  'بطيء': 'Slow',
  'متوسط': 'Medium',
  'سريع': 'Fast',
  'الأسرع': 'Fastest',
};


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


export default function MushafPages({asset, state, onState, notify, autoPlayToken = 0, onBack}: Props) {
  const isEn = useLocale() === 'en';
  const surahTitle = (n: number) => {
    const info = surahInfo(asset, n);
    if (!info) return isEn ? `Surah ${n}` : `سورة ${n}`;
    return isEn ? (info.ename || info.name) : info.name;
  };
  const speedText = (speed: number) => {
    const arLabel = autoScrollSpeedLabel(speed);
    return isEn ? (SPEED_LABEL_EN[arLabel] ?? arLabel) : arLabel;
  };
  const num = (n: number) => (isEn ? String(n) : toArabicNumber(n));
  const online = useOnline();
  // وضع الشاشة: قراءة أو استماع. غير محفوظ، تفتح الشاشة دائمًا على القراءة.
  const [mode, setMode] = useState<'read' | 'listen'>('read');
  const modeRef = useRef<'read' | 'listen'>('read');
  modeRef.current = mode;
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchTab, setSearchTab] = useState<'search' | 'jump'>('search');
  const [surahPickerOpen, setSurahPickerOpen] = useState(false);
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false);
  const [listenSettingsOpen, setListenSettingsOpen] = useState(false);
  const [preferredSurah, setPreferredSurah] = useState<number | null>(() => state.readingPosition?.surah ?? null);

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

  // طلب «افتح المصحف على سورة» (زر الكهف من المدرب): يُقرأ مرة واحدة عند الفتح ويُستهلك هنا،
  // فما يفضلش معلّقًا لأي شاشة تانية.
  const [pendingOpenSurah] = useState<number | null>(() => readOpenSurah());
  const savedPage = state.readingPosition?.page;
  const [page, setPage] = useState<number>(() => {
    const requested = pendingOpenSurah != null ? surahFirstPage.get(pendingOpenSurah) : undefined;
    if (requested) return requested;
    return savedPage && savedPage >= 1 && savedPage <= pages.length ? savedPage : 1;
  });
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
  const [gharibEnabled, setGharibEnabled] = useState<boolean>(() => readGharibHighlight());
  const [gharibIndex, setGharibIndex] = useState<GharibIndex | null>(null);
  const [gharibSelected, setGharibSelected] = useState<GharibSelection | null>(null);
  const toolbarRef = useRef<HTMLElement | null>(null);
  const [autoSpeed, setAutoSpeed] = useState<number>(() => {
    return readAutoScrollSpeed();
  });

  useEffect(() => {
    writeGharibHighlight(gharibEnabled);
    if (!gharibEnabled) {
      setGharibSelected(null);
      return;
    }
    if (gharibIndex) return;
    let cancelled = false;
    void loadGharibIndex()
      .then((idx) => { if (!cancelled) setGharibIndex(idx); })
      .catch(() => { /* fallback gracefully to plain Uthmani text */ });
    return () => { cancelled = true; };
  }, [gharibEnabled, gharibIndex]);
  const audioState = useBackgroundAudio();
  const [ayahLoading, setAyahLoading] = useState(false);
  const [offlineAudioNote, setOfflineAudioNote] = useState<{surah: number} | null>(null);
  const [surahDownloading, setSurahDownloading] = useState(false);
  const offlineNoteTimer = useRef<number | null>(null);
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [reciterId, setReciterId] = useState<number>(() => getSelectedReciterPref()?.reciterId ?? DEFAULT_MP3QURAN_RECITER_ID);
  const [moshafId, setMoshafId] = useState<number>(() => getSelectedReciterPref()?.moshafId ?? 0);
  const [recitersModalOpen, setRecitersModalOpen] = useState(false);
  // قائمة «المزيد» داخل بطاقة الآية: كل ما لا يخصّ النص يُخفى خلف مدخل واحد.
  const [sheetMoreOpen, setSheetMoreOpen] = useState(false);
  const [playScope, setPlayScope] = useState<'surah' | 'fromHere' | 'all'>(() => {
    return readPlayScope();
  });

  const handledAutoPlayRef = useRef(0);

  const loadReciterList = useCallback(() => {
    loadReciters({
      onNetworkUpdate: updated => setReciters(updated),
    })
      .then(list => {
        if (list.length === 0) return;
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
  }, []);

  useEffect(() => { loadReciterList(); }, [loadReciterList]);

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
  const pageSurah = resolveCurrentSurah(pages[page - 1]?.verses, preferredSurah);
  const playStartSurah = pageSurah;
  const readiness = playReadiness({
    hasReciter: !!currentReciter,
    hasMoshaf: !!currentMoshaf,
    surahInList: !!currentMoshaf?.surahList.includes(playStartSurah),
  });
  const audioLoading = ayahLoading || (audioState.category === 'quran' && audioState.status === 'loading');

  const playStateRef = useRef<'idle' | 'playing' | 'paused'>('idle');
  playStateRef.current = playState;
  const currentIndexRef = useRef<number>(0);
  const currentStopSurahRef = useRef<number | undefined>(undefined);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [khatmahOpen, setKhatmahOpen] = useState(false);
  const [confirmKhatmahReset, setConfirmKhatmahReset] = useState(false);
  const [khatmahPace, setKhatmahPace] = useState<number>(() => {
    return readKhatmahPace();
  });
  const [maxPage, setMaxPage] = useState<number>(() => {
    return readKhatmahMaxPage();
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
    writeAutoScrollSpeed(autoSpeed);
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
  // لو في طلب فتح سورة، هو اللي بيحدد المكان (أول السورة نفسها) والطلب بيتشال بعد التطبيق.
  useEffect(() => {
    const requested = pendingOpenSurah != null ? surahFirstPage.get(pendingOpenSurah) : undefined;
    if (pendingOpenSurah != null) {
      clearOpenSurah();
      if (requested) setPreferredSurah(pendingOpenSurah);
    }
    const target = requested ?? (savedPage && savedPage >= 1 && savedPage <= pages.length ? savedPage : 1);
    if (target <= 1) return;
    if (requested && pendingOpenSurah != null) surahTargetRef.current = {page: requested, surah: pendingOpenSurah};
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

  const bookmarks = useMemo(() => sortBookmarksNewestFirst(state.bookmarks ?? []), [state.bookmarks]);
  const latestBookmark = bookmarks[0] ?? null;
  const previousBookmarks = useMemo(() => bookmarks.slice(1), [bookmarks]);
  const latestBookmarkPage = useMemo(
    () => (latestBookmark ? resolveBookmarkPage(latestBookmark, asset) : null),
    [latestBookmark, asset],
  );
  const latestBookmarkAyahKey = latestBookmark ? `${latestBookmark.surah}:${latestBookmark.ayah}` : null;
  const bookmarkedPages = useMemo(() => {
    const set = new Set<number>();
    for (const bm of bookmarks) set.add(resolveBookmarkPage(bm, asset));
    return set;
  }, [bookmarks, asset]);
  const bookmarkedAyahKeys = useMemo(() => {
    const set = new Set<string>();
    for (const bm of bookmarks) set.add(`${bm.surah}:${bm.ayah}`);
    return set;
  }, [bookmarks]);
  const isCurrentPageBookmarked = bookmarkedPages.has(page);
  const isCurrentPageLatest = latestBookmarkPage === page;

  const [focusedAyahKey, setFocusedAyahKey] = useState<string | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
  }, []);

  useEffect(() => {
    if (!focusedAyahKey) return;
    let tries = 0;
    let rafId = 0;
    const scrollToAyah = () => {
      const ayahEl = document.querySelector(`[data-ayah="${focusedAyahKey}"]`) as HTMLElement | null;
      if (ayahEl) {
        const rect = ayahEl.getBoundingClientRect();
        const target = window.scrollY + rect.top - window.innerHeight / 3;
        window.scrollTo({top: Math.max(0, target), behavior: 'smooth'});
        return;
      }
      if (tries < 8) {
        tries += 1;
        rafId = window.requestAnimationFrame(scrollToAyah);
      }
    };
    rafId = window.requestAnimationFrame(scrollToAyah);
    return () => window.cancelAnimationFrame(rafId);
  }, [focusedAyahKey]);

  const isBookmarked = (verse: QuranVerse) => bookmarkedAyahKeys.has(`${verse.s}:${verse.a}`);

  const toggleBookmark = (verse: QuranVerse) => {
    const list = stateRef.current.bookmarks ?? [];
    if (list.some(item => item.surah === verse.s && item.ayah === verse.a)) {
      patch({bookmarks: list.filter(item => !(item.surah === verse.s && item.ayah === verse.a))});
      notify(isEn ? 'Bookmark removed.' : 'أُزيلت العلامة.');
      return;
    }
    const name = surahTitle(verse.s);
    const next = upsertBookmarkAsLatest(list, {
      surah: verse.s,
      ayah: verse.a,
      label: `${name}: ${num(verse.a)}`,
      name: `${name} · ${num(verse.a)}`,
      page: verse.p,
    });
    patch({bookmarks: next});
    notify(
      isEn
        ? `Saved as latest bookmark · ${name} (${verse.a})`
        : `حُفظت كآخر علامة · ${name} (${toArabicNumber(verse.a)})`,
    );
  };

  const savePageAsLatestBookmark = (targetPage: number) => {
    const block = pages[targetPage - 1];
    const firstVerse = block?.verses[0];
    if (!firstVerse) return;
    const list = stateRef.current.bookmarks ?? [];
    const name = surahTitle(firstVerse.s);
    const next = upsertBookmarkAsLatest(list, {
      surah: firstVerse.s,
      ayah: firstVerse.a,
      label: `${name}: ${num(firstVerse.a)}`,
      name: isEn ? `Page ${targetPage} · ${name}` : `صفحة ${toArabicNumber(targetPage)} · ${name}`,
      page: targetPage,
    });
    patch({bookmarks: next});
    notify(
      isEn
        ? `Saved as latest bookmark · Page ${targetPage}`
        : `حُفظت كآخر علامة · صفحة ${toArabicNumber(targetPage)}`,
    );
  };

  const toggleCurrentPageBookmark = () => {
    const list = stateRef.current.bookmarks ?? [];
    if (isCurrentPageBookmarked) {
      patch({bookmarks: removeBookmarksOnPage(list, page, asset)});
      notify(
        isEn
          ? `Bookmark removed from Page ${page}.`
          : `أُزيلت علامة صفحة ${toArabicNumber(page)}.`,
      );
      return;
    }
    savePageAsLatestBookmark(page);
  };

  const jumpToBookmark = (bm: QuranBookmark) => {
    const targetPage = resolveBookmarkPage(bm, asset);
    setBookmarksOpen(false);
    setActive(null);
    goToPage(targetPage, bm.surah);
    const key = `${bm.surah}:${bm.ayah}`;
    setFocusedAyahKey(key);
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      setFocusedAyahKey(curr => (curr === key ? null : curr));
    }, 2800);
  };

  // ملاحظات الآية المفتوحة حاليًا (ملاحظة واحدة لكل سورة/آية).
  const notes = state.notes ?? [];
  const notesForActive = active ? notes.filter(n => n.surah === active.s && n.ayahStart === active.a) : [];
  const existingNote = notesForActive[0];

  const addNote = () => {
    if (!active || noteText.trim().length < 2) { notify(isEn ? 'Please write a slightly longer note.' : 'اكتب ملاحظة أطول قليلًا.'); return; }
    const stamp = new Date().toISOString();
    const body = noteText.trim().slice(0, 4000);
    const list = stateRef.current.notes ?? [];
    const same = list.find(n => n.surah === active.s && n.ayahStart === active.a);
    if (same) {
      // تحديث الملاحظة الموجودة بدل إنشاء نسخة مكررة على نفس الآية.
      patch({notes: list.map(n => n.id === same.id ? {...n, body, updatedAt: stamp} : n)});
      setNoteText(body);
      notify(isEn ? 'Note updated on this device.' : 'حُدّثت الملاحظة على هذا الجهاز.');
      return;
    }
    patch({notes: [{id: `nt-${active.s}-${active.a}-${Date.now()}`, surah: active.s, ayahStart: active.a, ayahEnd: active.a, body, createdAt: stamp, updatedAt: stamp}, ...list]});
    setNoteText(body);
    notify(isEn ? 'Note saved on this device.' : 'حُفظت الملاحظة على هذا الجهاز.');
  };

  const deleteNote = (id: string) => {
    const list = stateRef.current.notes ?? [];
    const removed = list.find(n => n.id === id);
    patch({notes: list.filter(n => n.id !== id)});
    // المسودة اللي المستخدم بيكتبها على الآية المفتوحة تفضل زي ما هي، إلا لو اللي اتحذف
    // هو ملاحظة نفس الآية — ساعتها الحقل يعرض الملاحظة الباقية (أو يفضى).
    const nextText = noteTextAfterDelete(list, removed, active, id);
    if (nextText !== null) setNoteText(nextText);
    notify(isEn ? 'Note deleted.' : 'حُذفت الملاحظة.');
  };

  const stopAudio = useCallback(() => {
    void backgroundAudio.stop();
  }, []);

  const closePopover = useCallback(() => {
    setSheetMoreOpen(false);
    setActive(null);
  }, []);

  // الرجوع يغلق الطبقة الأعلى المفتوحة في المصحف: قائمة القراء أولًا ثم منتقي السور، ثم مؤقّت النوم وإعدادات التلاوة، ثم بطاقة الآية، ثم الختمة، ثم العلامات، ثم البحث، ثم المزيد، ثم أدوات التمرير.
  useBackHandler(() => {
    if (sheetMoreOpen) { setSheetMoreOpen(false); return; }
    if (recitersModalOpen) { setRecitersModalOpen(false); return; }
    if (surahPickerOpen) { setSurahPickerOpen(false); return; }
    if (sleepTimerOpen) { setSleepTimerOpen(false); return; }
    if (listenSettingsOpen) { setListenSettingsOpen(false); return; }
    if (gharibSelected) { setGharibSelected(null); return; }
    if (active) { closePopover(); return; }
    if (khatmahOpen) { setKhatmahOpen(false); setConfirmKhatmahReset(false); return; }
    if (bookmarksOpen) { setBookmarksOpen(false); return; }
    if (searchOpen) { setSearchOpen(false); return; }
    if (moreOpen) { setMoreOpen(false); return; }
    if (toolsOpen) { setToolsOpen(false); }
  }, Boolean(active || gharibSelected || sheetMoreOpen || recitersModalOpen || surahPickerOpen || sleepTimerOpen || listenSettingsOpen || khatmahOpen || bookmarksOpen || searchOpen || moreOpen || toolsOpen));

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
      notify(isEn ? 'Surah downloaded and ready for offline playback.' : 'نُزِّلت السورة ويمكن تشغيلها الآن دون إنترنت.');
    } catch {
      notify(isEn ? 'Could not download the Surah. Please try again with a stable connection.' : 'تعذّر تنزيل السورة؛ أعد المحاولة عند استقرار الاتصال.');
    } finally {
      setSurahDownloading(false);
    }
  }, [offlineAudioNote, currentReciter, currentMoshaf, surahDownloading, notify, isEn]);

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
      notify(isEn ? 'Preparing the reciters list… please try again in a moment.' : 'جارٍ تجهيز قائمة القراء… أعد المحاولة بعد لحظة.');
      return;
    }

    if(moshafCategory(activeMoshaf.name)!=='hafs'){notify(isEn ? 'This narration is for listening only in the Reciters Library and is not synced with the Hafs text.' : 'هذه الرواية للاستماع فقط من مكتبة القراء، ولا تُربط بنص حفص المعروض.');return;}
    const firstOfflineReady = isSurahOfflineDownloaded(activeMoshaf.id, startSurah);
    if (!online && !firstOfflineReady) {
      showOfflineAudioNote(startSurah);
      return;
    }

    const tracks: AudioTrack[] = [];
    for (let s = startSurah; s <= lastSurah; s += 1) {
      if (!activeMoshaf.surahList.includes(s)||(!online&&!isSurahOfflineDownloaded(activeMoshaf.id,s))){notify(isEn ? `Audio is unavailable for Surah ${s}; continuous playback will stop before it.` : `الصوت غير متاح للسورة ${s}؛ لن تُتجاوز في التلاوة المتتابعة.`);break;}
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
      notify(isEn ? 'This Surah is not available for the selected reciter or narration.' : 'هذه السورة غير متوفرة لدى هذا القارئ أو الرواية.');
      return;
    }

    await backgroundAudio.playQueue(tracks, 0, 'quran');
  }, [asset, currentMoshaf, currentReciter, isEn, notify, online, playScope, showOfflineAudioNote]);

  // reciterIdRef sync
  const reciterIdRef = useRef<number>(reciterId);
  useEffect(() => { reciterIdRef.current = reciterId; }, [reciterId]);

  useEffect(() => {
    if (!autoPlayToken || handledAutoPlayRef.current === autoPlayToken) return;
    if (!currentReciter || !currentMoshaf) return;
    handledAutoPlayRef.current = autoPlayToken;
    const curSurah = pageSurah;
    const startIdx = Math.max(0, asset.verses.findIndex(v => v.s === curSurah && v.a === 1));
    const stopS = playScope === 'surah' ? curSurah : undefined;
    void playContinuousFrom(startIdx, stopS, {reciter: currentReciter, moshaf: currentMoshaf});
  }, [autoPlayToken, asset.verses, currentMoshaf, currentReciter, pageSurah, playContinuousFrom, playScope]);

  const playAyah = async (verse: QuranVerse) => {
    const targetKey = `${verse.s}:${verse.a}`;
    if (playingKey === targetKey) { stopAudio(); return; }
    // تشغيل الآية الواحدة يجلب مقطعًا خاصًا بالآية (خارج التخزين المحلي للسور)، فيحتاج اتصالًا دائمًا.
    if (!online) { showOfflineAudioNote(verse.s); return; }
    if(!currentMoshaf||moshafCategory(currentMoshaf.name)!=='hafs'){notify(isEn ? 'This narration is for listening only in the library and does not match the displayed Hafs text.' : 'هذه الرواية للاستماع فقط في المكتبة، وليست متوافقة مع النص المعروض.');return;}
    setAyahLoading(true);
    const requestedReciter=reciterId;
    const url = await resolveSingleAyahUrl(reciterId, currentMoshaf?.name, verse.s, verse.a);
    setAyahLoading(false);
    if(requestedReciter!==reciterIdRef.current)return;
    if (!url) {
      notify(isEn ? 'Verse-by-verse recitation is unavailable for this reciter; use Play to listen to the full Surah.' : 'التلاوة آية بآية غير متوفرة لهذا القارئ؛ استخدم زر «تشغيل» للاستماع للسورة كاملة بصوته.');
      return;
    }
    const surahName = surahTitle(verse.s);
    const reciterName = currentReciter?.name ?? (isEn ? 'Noble Quran' : 'القرآن الكريم');
    await backgroundAudio.playSingle({
      id: `quran:ayah:${reciterId}:${targetKey}`,
      title: isEn ? `${surahName} · Ayah ${verse.a}` : `${surahName} · آية ${toArabicNumber(verse.a)}`,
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
      if (!controller.signal.aborted) setContent({status: 'error', data: null, error: isEn ? 'Unable to load content.' : 'تعذّر جلب المحتوى.'});
    });
    return () => controller.abort();
  }, [active, sheetTab, tafsirId, translationId, isEn]);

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
      writeKhatmahMaxPage(page);
      return page;
    });
  }, [page]);

  useEffect(() => {
    writeKhatmahPace(khatmahPace);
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
    writePlayScope(playScope);
  }, [playScope]);

  useEffect(() => {
    backgroundAudio.setSleepTimerFadeOut(readSleepFadePreference());
  }, []);

  // أثناء فتح لوحة: منع تمرير الصفحة (لتوسيط صحيح وتجنب شريط التمرير).
  useEffect(() => {
    const open = Boolean(active) || Boolean(gharibSelected) || bookmarksOpen || khatmahOpen || recitersModalOpen || surahPickerOpen || sleepTimerOpen || listenSettingsOpen || searchOpen || moreOpen || sheetMoreOpen;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    if (open) { document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'; }
    return () => { document.body.style.overflow = prevBody; document.documentElement.style.overflow = prevHtml; };
  }, [active, gharibSelected, bookmarksOpen, khatmahOpen, recitersModalOpen, surahPickerOpen, sleepTimerOpen, listenSettingsOpen, searchOpen, moreOpen, sheetMoreOpen]);

  // انتقال واحد لكل الحالات: صفحات المصحف بتتشال من DOM في الاستماع، فالانتقال
  // بيتسجّل في pendingPage وبيتنفّذ بعد ما الوضع يبقى قراءة.
  const [pendingPage, setPendingPage] = useState<number | null>(null);
  const pendingSurahRef = useRef<number | undefined>(undefined);
  const goToPage = useCallback((target: number, surah?: number) => {
    setPreferredSurah(surah ?? null);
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
  const surahNow = activeQuranContinuous && audioState.currentTrack?.meta?.surah
    ? Number(audioState.currentTrack.meta.surah)
    : pageSurah;
  const surahNowInfo = surahInfo(asset, surahNow);
  const nextSurahInfo = surahNow < asset.surahs.length ? surahInfo(asset, surahNow + 1) : undefined;
  const seekPct = clockDuration > 0 ? Math.min(100, clockTime / clockDuration * 100) : 0;
  const seekBy = (delta: number) => {
    if (!isMushafAudio || !clockDuration) return;
    void backgroundAudio.seekTo(Math.min(clockDuration, Math.max(0, clockTime + delta)));
  };

  const availableSurahSet = useMemo(
    () => (currentMoshaf ? new Set(currentMoshaf.surahList) : null),
    [currentMoshaf],
  );
  const offlineSurahSet = useMemo(() => {
    if (!surahPickerOpen || mode !== 'listen' || !currentMoshaf) return null;
    const set = new Set<number>();
    for (const s of asset.surahs) {
      if (isSurahOfflineDownloaded(currentMoshaf.id, s.n)) set.add(s.n);
    }
    return set;
  }, [surahPickerOpen, mode, currentMoshaf, asset.surahs]);

  const selectSurahForRead = useCallback((surahNum: number) => {
    setSurahPickerOpen(false);
    const target = surahFirstPage.get(surahNum);
    if (target) goToPage(target, surahNum);
  }, [goToPage, surahFirstPage]);

  const selectSurahForListen = useCallback((surahNum: number) => {
    setSurahPickerOpen(false);
    setPreferredSurah(surahNum);
    const targetPage = surahFirstPage.get(surahNum);
    if (targetPage) setPage(targetPage);
    if (currentMoshaf && !currentMoshaf.surahList.includes(surahNum)) {
      if (activeQuranContinuous) stopAudio();
      notify(isEn ? 'This Surah is not available for the selected reciter or narration.' : 'هذه السورة غير متوفرة لدى هذا القارئ أو الرواية.');
      return;
    }
    const startIdx = Math.max(0, asset.verses.findIndex(v => v.s === surahNum && v.a === 1));
    const stopS = playScope === 'surah' ? surahNum : undefined;
    setActive(null);
    void playContinuousFrom(startIdx, stopS);
  }, [activeQuranContinuous, asset.verses, currentMoshaf, isEn, notify, playContinuousFrom, playScope, stopAudio, surahFirstPage]);

  const sleepTimer = audioState.sleepTimer ?? INITIAL_SLEEP_TIMER;
  const surahNowLabel = surahNowInfo ? (isEn ? (surahNowInfo.ename || surahNowInfo.name) : surahNowInfo.name) : '';

  const handleSelectSleepMinutes = useCallback((minutes: number) => {
    void backgroundAudio.setSleepTimer(minutes, {fadeOut: sleepTimer.fadeOut});
    setSleepTimerOpen(false);
    const currentStatus = backgroundAudio.getState().status;
    const pausedSelection = currentStatus === 'paused';
    const startsOnPlay = currentStatus === 'idle' || currentStatus === 'loading';
    notify(isEn
      ? `Sleep timer set for ${formatMinutesLabel(minutes, true)}${pausedSelection ? ' — paused until playback resumes' : startsOnPlay ? ' — starts when playback begins' : ''}`
      : `تم ضبط مؤقّت النوم على ${formatMinutesLabel(minutes, false)}${pausedSelection ? ' — متوقف مؤقتًا حتى استئناف التشغيل' : startsOnPlay ? ' — سيبدأ مع التشغيل' : ''}`);
  }, [isEn, notify, sleepTimer.fadeOut]);

  const handleSelectSleepEndOfSurah = useCallback(() => {
    void backgroundAudio.setSleepTimerEndOfTrack();
    setSleepTimerOpen(false);
    notify(isEn
      ? `Playback will stop after ${surahNowLabel || 'this Surah'}`
      : `سيتوقف الصوت تلقائيًا عند نهاية سورة ${surahNowLabel}`);
  }, [isEn, notify, surahNowLabel]);

  const handleExtendSleepTimer = useCallback((extraMinutes: number) => {
    void backgroundAudio.extendSleepTimer(extraMinutes);
    notify(isEn
      ? `Added ${extraMinutes} min to sleep timer`
      : `تمت إضافة ${formatMinutesLabel(extraMinutes, false)} لمؤقّت النوم`);
  }, [isEn, notify]);

  const handleToggleSleepFade = useCallback((enabled: boolean) => {
    writeSleepFadePreference(enabled);
    backgroundAudio.setSleepTimerFadeOut(enabled);
  }, []);

  const handleCancelSleepTimer = useCallback(() => {
    void backgroundAudio.setSleepTimer(0);
    setSleepTimerOpen(false);
    notify(isEn ? 'Sleep timer turned off' : 'تم إيقاف مؤقّت النوم');
  }, [isEn, notify]);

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
    if (jumpKind === 'surah') return asset.surahs.map(surah => ({value: String(surah.n), label: `${toLatinDigits(surah.n)} · ${isEn ? (surah.ename || surah.name) : surah.name}`}));
    if (jumpKind === 'page') return Array.from({length: pages.length}, (_, index) => ({value: String(index + 1), label: isEn ? `Page ${index + 1}` : `صفحة ${toArabicNumber(index + 1)}`}));
    const total = jumpKind === 'juz' ? 30 : 60;
    return Array.from({length: total}, (_, index) => ({
      value: String(index + 1),
      label: isEn
        ? `${jumpKind === 'juz' ? 'Juz' : 'Hizb'} ${index + 1}`
        : `${jumpKind === 'juz' ? 'الجزء' : 'الحزب'} ${toLatinDigits(index + 1)}`,
    }));
  }, [asset, jumpKind, pages.length, isEn]);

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
    const startSurah = pageSurah;
    if (playScope === 'surah') {
      const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
      if (idx >= 0) startIndex = idx;
    } else if (playScope === 'fromHere') {
      const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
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
      const startSurah = pageSurah;
      if (playScope === 'surah') {
        const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
        if (idx >= 0) startIndex = idx;
      } else if (playScope === 'fromHere') {
        const idx = asset.verses.findIndex(v => v.s === startSurah && v.a === 1);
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
        if (sheetMoreOpen) { setSheetMoreOpen(false); return; }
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
  }, [active, closePopover, recitersModalOpen, sheetMoreOpen]);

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
  const offlineHere = currentMoshaf && isSurahOfflineDownloaded(currentMoshaf.id, surahNow);

  const ForwardChev = isEn ? ChevronRight : ChevronLeft;
  const BackChev = isEn ? ChevronLeft : ChevronRight;
  const surahTypeLabel = (type: string) => {
    if (!isEn) return arabicSurahType(type);
    const t = type.toLowerCase();
    if (t.includes('meccan') || t.includes('makk') || type.includes('مك')) return 'Makki';
    if (t.includes('medinan') || t.includes('madan') || type.includes('مدن')) return 'Madani';
    return type;
  };

  return <div className="mf-shell" data-mode={mode}>
    <header className="mf-header">
      {onBack && <button type="button" className="mf-back" onClick={onBack} aria-label={isEn ? 'Back' : 'رجوع'}><BackChev size={22}/></button>}
      <div className="mf-header-t">
        <strong>{isEn ? 'Noble Mushaf' : 'المصحف الشريف'}</strong>
        <span>{mode === 'read' ? (isEn ? 'Read' : 'القراءة') : (isEn ? 'Listen' : 'الاستماع')}</span>
      </div>
      <button type="button" className="mf-more" onClick={() => setMoreOpen(true)} aria-label={isEn ? 'More' : 'المزيد'}><MoreHorizontal size={22}/></button>
    </header>

    {mode === 'read' && (
      <div className="mf-meta">
        <div className="mf-meta-start">
          <button
            type="button"
            className="mf-surah-chip"
            onClick={() => setSurahPickerOpen(true)}
            aria-label={isEn ? 'Choose Surah' : 'اختيار السورة'}
          >
            <span>{surahNowInfo ? (isEn ? (surahNowInfo.ename || surahNowInfo.name) : surahNowInfo.name) : ''}</span>
            <ChevronDown size={14} aria-hidden="true"/>
          </button>
          <span className="mf-meta-text">
            <span className="mf-meta-full">
              {isEn
                ? (meta ? `Page ${page} of ${pages.length} · Juz ${meta.juz} · Hizb ${meta.hizb}` : `Page ${page}`)
                : (meta ? `صفحة ${toArabicNumber(page)} من ${toArabicNumber(pages.length)} · الجزء ${toLatinDigits(meta.juz)} · الحزب ${toLatinDigits(meta.hizb)}` : `صفحة ${toArabicNumber(page)}`)}
            </span>
            <span className="mf-meta-short">
              {isEn
                ? (meta ? `p. ${page} · J${meta.juz}` : `p. ${page}`)
                : (meta ? `ص ${toArabicNumber(page)} · ج ${toLatinDigits(meta.juz)}` : `ص ${toArabicNumber(page)}`)}
            </span>
          </span>
        </div>
        <div className="mf-meta-end">
          <button
            type="button"
            className={`mf-meta-bm${isCurrentPageBookmarked ? ' is-saved' : ''}${isCurrentPageLatest ? ' is-latest' : ''}`}
            onClick={toggleCurrentPageBookmark}
            aria-pressed={isCurrentPageBookmarked}
            aria-label={
              isCurrentPageBookmarked
                ? (isEn ? `Remove bookmark from Page ${page}` : `إزالة علامة صفحة ${toArabicNumber(page)}`)
                : (isEn ? `Bookmark Page ${page}` : `وضع علامة على صفحة ${toArabicNumber(page)}`)
            }
            title={
              isCurrentPageLatest
                ? (isEn ? 'Latest bookmark on this page (tap to remove)' : 'آخر علامة في هذه الصفحة (اضغط للإزالة)')
                : isCurrentPageBookmarked
                  ? (isEn ? 'Bookmarked page (tap to remove)' : 'صفحة محفوظة بعلامة (اضغط للإزالة)')
                  : (isEn ? 'Bookmark this page' : 'وضع علامة على هذه الصفحة')
            }
          >
            {isCurrentPageBookmarked ? <BookmarkCheck size={16} aria-hidden="true"/> : <Bookmark size={16} aria-hidden="true"/>}
            <span className="mf-meta-bm-label">
              {isCurrentPageLatest
                ? (isEn ? 'Latest' : 'آخر علامة')
                : isCurrentPageBookmarked
                  ? (isEn ? 'Saved' : 'محفوظة')
                  : (isEn ? 'Mark' : 'علامة')}
            </span>
          </button>
          <button type="button" className="mf-khatma-chip" onClick={() => setKhatmahOpen(true)}>
            <span className="mf-ring" aria-hidden="true" style={{['--mf-pct' as string]: `${khatmaPct}%`}}/>
            {isEn ? `Khatmah ${khatmaPct}%` : `الختمة ${toLatinDigits(khatmaPct)}%`}
          </button>
        </div>
      </div>
    )}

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
          bookmarkedPages={bookmarkedPages}
          latestBookmarkPage={latestBookmarkPage}
          bookmarkedAyahKeys={bookmarkedAyahKeys}
          latestBookmarkAyahKey={latestBookmarkAyahKey}
          focusedAyahKey={focusedAyahKey}
          onBookmarkRibbonClick={() => setBookmarksOpen(true)}
          onSelect={selectVerse}
          gharibIndex={gharibEnabled ? gharibIndex : null}
          onSelectGharib={sel => setGharibSelected(sel)}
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
          aria-label={isEn ? 'Reading tools' : 'أدوات القراءة'}
        >
          {toolsOpen && (
            <div className="mf-dock-drawer">
              <div className="mf-speed">
                <div className="mf-speed-head">
                  <span className="mf-tool-label">{isEn ? 'Auto-scroll speed' : 'سرعة التمرير التلقائي'}</span>
                  <span className="mf-speed-val">{speedText(autoSpeed)}</span>
                </div>
                <div className="mf-speed-presets" role="group" aria-label={isEn ? 'Scroll speed presets' : 'درجات سرعة التمرير'}>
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
                        {isEn ? (SPEED_LABEL_EN[preset.label] ?? preset.label) : preset.label}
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
                  aria-label={isEn ? 'Auto-scroll speed' : 'سرعة التمرير التلقائي'}
                  className="mf-slider"
                />
              </div>

              <div className="mf-dock-font-row">
                <span className="mf-tool-label">{isEn ? 'Mushaf font size' : 'حجم خط المصحف'}</span>
                <div className="mf-stepper">
                  <button type="button" aria-label={isEn ? 'Decrease font size' : 'تصغير الخط'} onClick={() => setFontSize(value => Math.max(18, value - 1))}>−</button>
                  <b>{toLatinDigits(fontSize)}</b>
                  <button type="button" aria-label={isEn ? 'Increase font size' : 'تكبير الخط'} onClick={() => setFontSize(value => Math.min(42, value + 1))}>+</button>
                </div>
              </div>

              <div className="mf-dock-toggle-row">
                <span className="mf-tool-label">{isEn ? 'Gharib words highlight' : 'تلوين غريب القرآن'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gharibEnabled}
                  className={`mf-speed-chip${gharibEnabled ? ' on' : ''}`}
                  onClick={() => setGharibEnabled(v => !v)}
                >
                  {gharibEnabled ? (isEn ? 'On' : 'مفعّل') : (isEn ? 'Off' : 'متوقف')}
                </button>
              </div>

              {autoScroll && <p className="mf-dock-hint">{isEn ? 'Tap anywhere on the Mushaf text to pause' : 'المس أي موضع في نص المصحف للإيقاف المؤقت'}</p>}
              {offlineHere && <span className="mf-offline-pill"><CheckCircle2 size={13}/> {isEn ? 'Surah available offline' : 'السورة متاحة دون إنترنت'}</span>}
            </div>
          )}

          <div className="mf-dock-bar">
            <button
              type="button"
              role="switch"
              aria-checked={autoScroll}
              aria-label={isEn ? 'Auto-scroll' : 'تمرير تلقائي'}
              className={`mf-as-btn${autoScroll ? ' on' : ''}`}
              onClick={() => setAutoScroll(value => !value)}
            >
              {autoScroll ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
              <span>{autoScroll ? (isEn ? 'Pause scroll' : 'إيقاف التمرير') : (isEn ? 'Auto-scroll' : 'تمرير تلقائي')}</span>
              {autoScroll && <i className="mf-as-pulse" aria-hidden="true"/>}
            </button>

            <div className="mf-as-quick" aria-label={isEn ? 'Quick speed controls' : 'التحكم السريع بالسرعة'}>
              <button
                type="button"
                className="mf-as-step"
                aria-label={isEn ? 'Slower' : 'إبطاء التمرير'}
                disabled={autoSpeed <= AUTO_SCROLL_SPEEDS[0].value}
                onClick={() => setAutoSpeed(v => stepAutoScrollSpeed(v, -1))}
              >
                <Minus size={15} aria-hidden="true"/>
              </button>
              <button
                type="button"
                className="mf-as-speed-btn"
                aria-expanded={toolsOpen}
                aria-label={isEn ? `Scroll speed: ${speedText(autoSpeed)}` : `سرعة التمرير: ${autoScrollSpeedLabel(autoSpeed)}`}
                onClick={() => setToolsOpen(open => !open)}
              >
                <span className="mf-speed-val">{speedText(autoSpeed)}</span>
              </button>
              <button
                type="button"
                className="mf-as-step"
                aria-label={isEn ? 'Faster' : 'تسريع التمرير'}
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
              aria-label={toolsOpen ? (isEn ? 'Close reading tools' : 'إغلاق أدوات القراءة') : (isEn ? 'Font & scroll speed' : 'الخط وسرعة التمرير')}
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
            <button
              type="button"
              className="mf-player-surah-btn"
              onClick={() => setSurahPickerOpen(true)}
              aria-label={isEn ? 'Choose Surah to listen' : 'اختيار السورة للاستماع'}
            >
              <h2>{surahNowInfo ? (isEn ? (surahNowInfo.ename || surahNowInfo.name) : surahNowInfo.name) : ''}</h2>
              <ChevronDown size={20} aria-hidden="true"/>
            </button>
            <span className="mf-player-sub">
              {surahNowInfo
                ? (isEn
                    ? `${surahTypeLabel(surahNowInfo.type)} · ${surahNowInfo.ayahs} Ayahs · Juz ${asset.verses.find(v => v.s === surahNowInfo.n)?.j ?? 1}`
                    : `${arabicSurahType(surahNowInfo.type)} · ${toLatinDigits(surahNowInfo.ayahs)} آية · الجزء ${toLatinDigits(asset.verses.find(v => v.s === surahNowInfo.n)?.j ?? 1)}`)
                : ''}
              {offlineHere && (
                <span className="mf-player-offline-inline">
                  {isEn ? ' · Offline ready' : ' · متاحة دون إنترنت'}
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            className="mf-who-btn"
            onClick={() => setListenSettingsOpen(true)}
            aria-label={isEn ? 'Change reciter or recitation settings' : 'تغيير القارئ أو إعدادات التلاوة'}
          >
            <b>{currentReciter?.name}</b>
            <span className="mf-dot" aria-hidden="true"/>
            <span className="mf-chip">{currentMoshaf?.name}</span>
            <ChevronDown size={15} className="mf-who-btn-chev" aria-hidden="true"/>
          </button>
          <div className="mf-seek">
            <div className="mf-seek-bar"><i style={{width: `${seekPct}%`}}/></div>
            <div className="mf-seek-times" dir="ltr">
              <span>{formatAudioClock(clockTime)}</span>
              <span>{formatAudioClock(clockDuration)}</span>
            </div>
          </div>
          <div className="mf-controls">
            <button type="button" className="mf-skip" aria-label={isEn ? 'Back 15 seconds' : 'رجوع 15 ثانية'} onClick={() => seekBy(-15)} disabled={!clockDuration}><RotateCcw size={26}/><i>15</i></button>
            <button
              type="button"
              className={`mf-play-big${readiness.ready || playState !== 'idle' ? '' : ' is-unavailable'}`}
              aria-label={clockPlaying
                ? (isEn ? 'Pause' : 'إيقاف مؤقت')
                : (isEn ? 'Play' : 'تشغيل')}
              aria-disabled={playState === 'idle' && !readiness.ready}
              disabled={playState === 'idle' && !readiness.ready}
              onClick={togglePlay}
            >{clockPlaying ? <Pause size={30}/> : <Play size={30}/>}</button>
            <button type="button" className="mf-skip" aria-label={isEn ? 'Forward 15 seconds' : 'تقديم 15 ثانية'} onClick={() => seekBy(15)} disabled={!clockDuration}><RotateCw size={26}/><i>15</i></button>
          </div>
          <div className={`mf-player-actions${sleepTimer.mode !== 'off' ? ' is-timer-active' : ''}`}>
            <button
              type="button"
              className={`mf-sleep-trigger${sleepTimer.mode !== 'off' ? ' is-active' : ''}`}
              onClick={() => setSleepTimerOpen(true)}
              aria-label={isEn ? 'Sleep timer' : 'مؤقّت النوم'}
            >
              <Moon size={16} aria-hidden="true"/>
              <span>{formatSleepTriggerLabel(sleepTimer, isEn)}</span>
            </button>
            {sleepTimer.mode === 'timed' && (
              <button
                type="button"
                className="mf-sleep-quick-btn"
                onClick={() => handleExtendSleepTimer(5)}
                aria-label={isEn ? 'Add 5 minutes' : 'إضافة ٥ دقائق'}
              >
                <Plus size={14} aria-hidden="true"/>
                <span>{isEn ? '5m' : '٥ د'}</span>
              </button>
            )}
            {sleepTimer.mode !== 'off' && (
              <button
                type="button"
                className="mf-sleep-quick-btn"
                onClick={handleCancelSleepTimer}
                aria-label={isEn ? 'Cancel sleep timer' : 'إلغاء مؤقّت النوم'}
              >
                <X size={14} aria-hidden="true"/>
                <span>{isEn ? 'Off' : 'إلغاء'}</span>
              </button>
            )}
            <button
              type="button"
              className="mf-settings-trigger"
              onClick={() => setListenSettingsOpen(true)}
              aria-label={isEn ? 'Recitation settings' : 'إعدادات التلاوة'}
            >
              <SlidersHorizontal size={15} aria-hidden="true"/>
              <span>{isEn ? 'Recitation Settings' : 'إعدادات التلاوة'}</span>
            </button>
          </div>
          {playState === 'idle' && !readiness.ready && readiness.reason && (
            <PlayStatusNotice
              reason={readiness.reason}
              isEn={isEn}
              onRetry={loadReciterList}
              onChooseReciter={() => setRecitersModalOpen(true)}
            />
          )}
        </section>

        {nextSurahInfo && nextFirstPage && (
          <button type="button" className="mf-next" onClick={() => selectSurahForListen(nextSurahInfo.n)}>
            <span className="mf-next-l">{isEn ? 'Next' : 'التالي'}</span>
            <span className="mf-next-t">
              <strong>{isEn ? (nextSurahInfo.ename || nextSurahInfo.name) : nextSurahInfo.name}</strong>
              <span>{isEn ? `${nextSurahInfo.ayahs} Ayahs · Juz ${nextJuz ?? 1}` : `${toLatinDigits(nextSurahInfo.ayahs)} آية · الجزء ${toLatinDigits(nextJuz ?? 1)}`}</span>
            </span>
            <ForwardChev size={17} aria-hidden="true"/>
          </button>
        )}
      </>
    )}

    <nav className="mf-tabbar" aria-label={isEn ? 'Mushaf navigation' : 'تنقل المصحف'}>
      <button type="button" className={mode === 'read' ? 'on' : ''} aria-current={mode === 'read' ? 'page' : undefined} onClick={() => goToPage(page, surahNow)}>{isEn ? 'Read' : 'القراءة'}</button>
      <button type="button" className={mode === 'listen' ? 'on' : ''} aria-current={mode === 'listen' ? 'page' : undefined} onClick={() => { setMode('listen'); window.scrollTo({top: 0, behavior: 'auto'}); }}>{isEn ? 'Listen' : 'الاستماع'}</button>
      <button type="button" onClick={() => setSearchOpen(true)}>{isEn ? 'Search' : 'بحث'}</button>
      <button type="button" onClick={() => setBookmarksOpen(true)}>{isEn ? 'Bookmarks' : 'علاماتي'}{bookmarks.length > 0 && <span className="mf-badge">{toLatinDigits(bookmarks.length)}</span>}</button>
    </nav>

    {searchOpen && <div className="mf-sheet-backdrop" onClick={() => setSearchOpen(false)}>
      <div className="mf-sheet mf-search-sheet" role="dialog" aria-modal="true" aria-label={isEn ? 'Search & Jump' : 'البحث والانتقال'} onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={searchTab === 'search'} onClick={() => setSearchTab('search')}>{isEn ? 'Search' : 'بحث'}</button>
          <button type="button" role="tab" aria-selected={searchTab === 'jump'} onClick={() => setSearchTab('jump')}>{isEn ? 'Jump' : 'انتقال'}</button>
          <button type="button" className="mf-icon-btn" onClick={() => setSearchOpen(false)} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
        </div>
        {searchTab === 'search' ? (
          <div className="mf-search">
            <label><Search size={15}/><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder={isEn ? 'Search by Arabic word, Surah name, or page number…' : 'ابحث بالكلمة (بحث إملائي منفصل عن نص المصحف)'}/></label>
            {quickJumps.length > 0 && <ul className="mf-quick-jumps" aria-label={isEn ? 'Quick jump' : 'انتقال مباشر'}>{quickJumps.map(q => (
              <li key={q.kind === 'surah' ? `s${q.surah}` : `p${q.page}`}>
                <button type="button" className="mf-quick-jump" onClick={() => { setSearchOpen(false); setSearch(''); if (q.kind === 'surah') goToPage(q.page, q.surah); else goToPage(q.page); }}>
                  <strong>
                    {q.kind === 'surah'
                      ? (isEn ? `Go to Surah ${surahTitle(q.surah)} · Page ${q.page}` : `اذهب إلى سورة ${q.name} · صفحة ${toArabicNumber(q.page)}`)
                      : (isEn ? `Go to Page ${q.page}` : `اذهب إلى صفحة ${toArabicNumber(q.page)}`)}
                  </strong>
                </button>
              </li>
            ))}</ul>}
            {search.trim().length >= 2 && (
              <p className="muted small">
                {isEn
                  ? `${results.length} results${results.length >= 30 ? ' (first 30)' : ''}`
                  : `${toLatinDigits(results.length)} نتيجة${results.length >= 30 ? ' (أول 30)' : ''}`}
              </p>
            )}
            <ul>{results.map(result => (
              <li key={`${result.verse.s}:${result.verse.a}`}>
                <button type="button" onClick={() => { setSearchOpen(false); setSearch(''); goToPage(result.verse.p); selectVerse(result.verse); }}>
                  <strong>{isEn ? `${surahTitle(result.verse.s)} · Ayah ${result.verse.a} · Page ${result.verse.p}` : `${result.surahName} · آية ${toArabicNumber(result.verse.a)} · صفحة ${toArabicNumber(result.verse.p)}`}</strong>
                  <span dir="rtl" lang="ar">{result.body.length > 140 ? `${result.body.slice(0, 140)}…` : result.body}</span>
                </button>
              </li>
            ))}</ul>
            {search.trim().length >= 2 && results.length === 0 && <p className="muted small">{isEn ? 'No matching results.' : 'لا توجد نتائج مطابقة.'}</p>}
          </div>
        ) : (
          <div className="mf-jump">
            <div className="mf-field">
              <label htmlFor="mf-jump-kind">{isEn ? 'Type' : 'النوع'}</label>
              <div className="mf-select">
                <select id="mf-jump-kind" value={jumpKind} onChange={event => setJumpKind(event.target.value as typeof jumpKind)} aria-label={isEn ? 'Jump type' : 'نوع الانتقال'}>
                  <option value="surah">{isEn ? 'Surah' : 'سورة'}</option>
                  <option value="juz">{isEn ? 'Juz' : 'جزء'}</option>
                  <option value="hizb">{isEn ? 'Hizb' : 'حزب'}</option>
                  <option value="page">{isEn ? 'Page' : 'صفحة'}</option>
                </select>
              </div>
            </div>
            <div className="mf-field">
              <label htmlFor="mf-jump-to">{isEn ? 'Jump to' : 'الانتقال إلى'}</label>
              <div className="mf-select">
                <select id="mf-jump-to" value={jumpValue} onChange={event => setJumpValue(event.target.value)} aria-label={isEn ? 'Jump to' : 'الانتقال إلى'}>
                  {jumpOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
            </div>
            <button type="button" className="mf-btn primary" onClick={jump} aria-label={isEn ? 'Go' : 'اذهب'}>{isEn ? 'Go' : 'اذهب'}</button>
          </div>
        )}
      </div>
    </div>}

    {moreOpen && <div className="mf-sheet-backdrop" onClick={() => setMoreOpen(false)}>
      <div className="mf-sheet mf-more-sheet" role="dialog" aria-modal="true" aria-label={isEn ? 'More' : 'المزيد'} onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <button type="button" className="mf-link-row" onClick={() => { setMoreOpen(false); setRecitersModalOpen(true); }}>
          <span><Users size={16}/> {isEn ? `Reciters & Downloads (${reciters.length || 244}+)` : `القراء والتحميل (${toLatinDigits(reciters.length || 244)}+)`}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="mf-link-row" onClick={() => { setMoreOpen(false); setKhatmahOpen(true); }}>
          <span><ChevronsLeft size={16}/> {isEn ? 'Khatmah Progress' : 'تقدم الختمة'}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
      </div>
    </div>}


    {gharibSelected && <div
      className="mf-sheet-backdrop mf-scrim-light"
      onClick={e => { if (e.target === e.currentTarget) setGharibSelected(null); }}
    >
      <div
        className="mf-sheet mf-gharib-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? `Word meaning: ${gharibSelected.word}` : `معنى كلمة ${gharibSelected.word}`}
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-head">
          <div>
            <strong className="mf-gharib-head-word" dir="rtl" lang="ar">{gharibSelected.token}</strong>
            <small className="muted">
              {isEn
                ? `${surahTitle(gharibSelected.verse.s)} · Ayah ${gharibSelected.verse.a}`
                : `${surahTitle(gharibSelected.verse.s)} · الآية ${toArabicNumber(gharibSelected.verse.a)}`}
            </small>
          </div>
          <button type="button" className="mf-icon-btn" onClick={() => setGharibSelected(null)} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
        </div>
        <p className="mf-gharib-meaning" dir="rtl" lang="ar">{gharibSelected.meaning}</p>
        <div className="mf-gharib-actions">
          <button
            type="button"
            className="mf-btn soft"
            onClick={() => {
              const targetVerse = gharibSelected.verse;
              setGharibSelected(null);
              selectVerse(targetVerse);
            }}
          >
            {isEn ? 'Open full Ayah & Tafsir' : 'عرض الآية والتفسير الكامل'}
          </button>
        </div>
        <p className="mf-sheet-foot">{WORD_MEANINGS_ATTRIBUTION}</p>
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
        aria-label={`${surahTitle(active.s)}: ${num(active.a)}`}
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-head">
          <div>
            <strong>{surahTitle(active.s)}: {num(active.a)}</strong>{' '}
            <small className="muted">
              {isEn
                ? `Page ${active.p} · Juz ${active.j}`
                : `صفحة ${toArabicNumber(active.p)} · الجزء ${toLatinDigits(active.j)}`}
            </small>
          </div>
          <button type="button" className="mf-icon-btn" onClick={() => { closePopover(); }} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
        </div>

        <div className="mf-sheet-actions">
          <button type="button" className={sheetTab === 'tafsir' ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => setSheetTab('tafsir')}>{isEn ? 'Tafsir' : 'تفسير'}</button>
          <button type="button" className={sheetTab === 'translation' ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => setSheetTab('translation')}>{isEn ? 'Translation' : 'ترجمة'}</button>
          <button type="button" className={playingKey === `${active.s}:${active.a}` ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => void playAyah(active)}>
            {audioLoading ? <Loader2 size={18} className="spin"/> : playingKey === `${active.s}:${active.a}` ? <Square size={18}/> : <Play size={18}/>} {isEn ? (playingKey === `${active.s}:${active.a}` ? 'Stop' : 'Play') : 'تشغيل'}
          </button>
          <button
            type="button"
            className={isBookmarked(active) ? 'mf-btn selected' : 'mf-btn soft'}
            aria-pressed={isBookmarked(active)}
            onClick={() => toggleBookmark(active)}
          >
            {isBookmarked(active) ? <BookmarkCheck size={18}/> : <Bookmark size={18}/>} {isBookmarked(active) ? (isEn ? 'Bookmarked' : 'محفوظة') : (isEn ? 'Bookmark' : 'علامة')}
          </button>
          <button type="button" className={sheetMoreOpen ? 'mf-btn selected' : 'mf-btn soft'} onClick={() => setSheetMoreOpen(true)} aria-haspopup="dialog" aria-label={isEn ? 'More actions for this Ayah' : 'أفعال أخرى لهذه الآية'}>
            <MoreHorizontal size={18}/> {isEn ? 'More' : 'المزيد'}
          </button>
        </div>

        {sheetTab !== 'actions' && <div className="mf-sheet-content">
          <label className="mf-content-select">{sheetTab === 'tafsir' ? (isEn ? 'Tafsir' : 'التفسير') : (isEn ? 'Translation' : 'الترجمة')}
            <select value={sheetTab === 'tafsir' ? tafsirId : translationId} onChange={event => sheetTab === 'tafsir' ? setTafsirId(Number(event.target.value)) : setTranslationId(Number(event.target.value))}>
              {(sheetTab === 'tafsir' ? TAFSIRS : TRANSLATIONS).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {!online && <p className="mf-content-note"><WifiOff size={13}/> {isEn ? 'Offline: previously opened Tafsir and translations are saved on this device; others require internet.' : 'لا يوجد اتصال: ما فُتح سابقًا من تفسير وترجمة محفوظ على الجهاز، وغيره يحتاج إنترنت.'}</p>}
          {content.status === 'loading' && <p className="muted small">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>}
          {content.status === 'error' && <p className="muted small" role="alert">{online ? content.error : (isEn ? 'Unavailable offline.' : 'غير متاح دون اتصال.')}</p>}
          {content.status === 'empty' && <p className="muted small">{sheetTab === 'tafsir' ? (isEn ? 'No Tafsir available for this Ayah in this source.' : 'لا يوجد تفسير لهذه الآية في هذا المصدر.') : (isEn ? 'No translation available for this Ayah in this source.' : 'لا توجد ترجمة لهذه الآية في هذا المصدر.')}</p>}
          {content.status === 'success' && <p className="mf-content-text" dir={sheetTab === 'translation' ? 'ltr' : 'rtl'}>{content.data}</p>}
        </div>}

        <div className="mf-sheet-note">
          <label>{isEn ? 'Personal note on this Ayah' : 'ملاحظة شخصية على هذه الآية'}
            <textarea aria-label={isEn ? 'Personal reflection or takeaway on this Ayah' : 'تأمل أو فائدة خاصة بك على هذه الآية'} value={noteText} onChange={event => setNoteText(event.target.value)} maxLength={4000} placeholder={isEn ? 'Your reflection or takeaway… stays private on this device.' : 'تأمل أو فائدة خاصة بك… تبقى على هذا الجهاز.'}/>
          </label>
          <button type="button" className="mf-btn primary mf-btn-full" onClick={addNote}><StickyNote size={18}/> {existingNote ? (isEn ? 'Update Note' : 'تحديث الملاحظة') : (isEn ? 'Save Note' : 'حفظ الملاحظة')}</button>
          {notesForActive.length > 0 && <ul className="mf-note-list">
            {notesForActive.map(note => (
              <li key={note.id}>
                <p>{note.body}</p>
                <button type="button" className="icon-btn" aria-label={isEn ? 'Delete note' : 'حذف الملاحظة'} onClick={() => deleteNote(note.id)}><Trash2 size={15}/></button>
              </li>
            ))}
          </ul>}
        </div>
        <p className="mf-sheet-foot">
          <InternetBadge compact/>{' '}
          {isEn
            ? 'Recitation and Tafsir work offline for what is saved on this device.'
            : 'التلاوة والتفسير يعملان دون إنترنت لما هو محفوظ على الجهاز.'}
        </p>
      </div>
    </div>}

    {sheetMoreOpen && active && <div className="mf-sheet-backdrop mf-scrim-light" onClick={() => setSheetMoreOpen(false)}>
      <div className="mf-sheet mf-more-sheet" role="dialog" aria-modal="true" aria-label={isEn ? 'More' : 'المزيد'} onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <button type="button" className="mf-link-row" onClick={() => { setSheetMoreOpen(false); setRecitersModalOpen(true); }}>
          <span><Users size={16}/> {isEn ? `Reciter · ${currentReciter?.name ?? 'Mishary Al-Afasy'}` : `القارئ · ${currentReciter?.name ?? 'مشاري العفاسي'}`}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="mf-link-row" onClick={() => { const idx = asset.verses.findIndex(v => v.s === active.s && v.a === active.a); if (idx >= 0) { setSheetMoreOpen(false); setActive(null); void playContinuousFrom(idx, undefined); } }}>
          <span><Play size={16}/> {isEn ? 'Play from here' : 'متواصل من هنا'}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="mf-link-row" onClick={async () => { setSheetMoreOpen(false); await copyText(`${verseBody(active.t)} (${surahTitle(active.s)}: ${num(active.a)})`); notify(isEn ? 'Ayah copied with reference.' : 'نُسخت الآية مع مرجعها.'); }}>
          <span><Copy size={16}/> {isEn ? 'Copy Ayah' : 'نسخ الآية'}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
        <button type="button" className="mf-link-row" onClick={async () => { setSheetMoreOpen(false); const result = await shareText(`${verseBody(active.t)} (${surahTitle(active.s)}: ${num(active.a)})`); notify(result === 'shared' ? (isEn ? 'Share opened.' : 'فُتحت المشاركة.') : (isEn ? 'Ayah copied for sharing.' : 'نُسخت الآية للمشاركة.')); }}>
          <span><Share2 size={16}/> {isEn ? 'Share Ayah' : 'مشاركة الآية'}</span><ForwardChev size={17} aria-hidden="true"/>
        </button>
      </div>
    </div>}

    {bookmarksOpen && <div className="mf-sheet-backdrop" onClick={() => setBookmarksOpen(false)}>
      <div className="mf-sheet mf-bm-sheet" role="dialog" aria-modal="true" aria-label={isEn ? 'My Bookmarks' : 'علاماتي'} onClick={event => event.stopPropagation()}>
        <div className="mf-drag-handle" aria-hidden="true"/>
        <div className="mf-sheet-head">
          <div>
            <strong>{isEn ? 'My Bookmarks' : 'علاماتي'}</strong>
            <small className="muted"> {isEn ? `${bookmarks.length} bookmarks · newest first` : `${toLatinDigits(bookmarks.length)} علامة · الأحدث أولًا`}</small>
          </div>
          <button type="button" className="icon-btn" onClick={() => setBookmarksOpen(false)} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
        </div>

        <div className="mf-bm-quick-bar">
          {isCurrentPageLatest ? (
            <p className="mf-bm-current-saved">
              <BookmarkCheck size={16} aria-hidden="true"/>
              <span>
                {isEn
                  ? `Page ${page} is saved as your latest bookmark`
                  : `صفحة ${toArabicNumber(page)} محفوظة كآخر علامة`}
              </span>
            </p>
          ) : (
            <button
              type="button"
              className="mf-btn soft mf-bm-quick-save"
              onClick={() => savePageAsLatestBookmark(page)}
            >
              <Bookmark size={16} aria-hidden="true"/>
              <span>
                {isEn
                  ? `Save current page (${page}) as latest`
                  : `حفظ الصفحة الحالية (${toArabicNumber(page)}) كآخر علامة`}
              </span>
            </button>
          )}
        </div>

        {!latestBookmark ? (
          <p className="muted mf-bm-empty">
            {isEn
              ? 'No bookmarks yet. Tap the bookmark icon at the top of the page or tap any Ayah and press "Bookmark".'
              : 'لا توجد علامات بعد. اضغط أيقونة العلامة أعلى الصفحة لحفظ موضعك فورًا، أو المس أي آية واضغط «علامة».'}
          </p>
        ) : (
          <div className="mf-bm-body">
            <div className="mf-bm-latest-card" role="region" aria-label={isEn ? 'Latest bookmark' : 'آخر علامة'}>
              <div className="mf-bm-latest-head">
                <span className="mf-bm-latest-kicker">
                  <BookmarkCheck size={15} aria-hidden="true"/>
                  <span>{isEn ? 'Latest Bookmark' : 'آخر علامة'}</span>
                </span>
                {formatBookmarkTime(latestBookmark.createdAt, isEn) && (
                  <span className="mf-bm-time">{formatBookmarkTime(latestBookmark.createdAt, isEn)}</span>
                )}
              </div>
              <div className="mf-bm-row">
                <input
                  className="mf-bm-name"
                  value={latestBookmark.name ?? latestBookmark.label}
                  onChange={event => {
                    const value = event.target.value;
                    patch({bookmarks: (stateRef.current.bookmarks ?? []).map(item => item.id === latestBookmark.id ? {...item, name: value} : item)});
                  }}
                  aria-label={isEn ? 'Latest bookmark label' : 'اسم آخر علامة'}
                />
                <small className="mf-bm-meta muted">
                  {isEn
                    ? `${surahTitle(latestBookmark.surah)} · Ayah ${latestBookmark.ayah} · Page ${resolveBookmarkPage(latestBookmark, asset)}`
                    : `${surahInfo(asset, latestBookmark.surah)?.name ?? `سورة ${latestBookmark.surah}`} · آية ${toArabicNumber(latestBookmark.ayah)} · صفحة ${toArabicNumber(resolveBookmarkPage(latestBookmark, asset))}`}
                </small>
              </div>
              <div className="mf-bm-latest-actions">
                <button
                  type="button"
                  className="mf-btn primary mf-bm-go-latest"
                  onClick={() => jumpToBookmark(latestBookmark)}
                >
                  {isEn ? 'Go to Latest Bookmark' : 'الذهاب لآخر علامة'}
                </button>
                <button
                  type="button"
                  className="icon-btn mf-bm-del-btn"
                  aria-label={isEn ? 'Delete latest bookmark' : 'حذف آخر علامة'}
                  onClick={() => {
                    patch({bookmarks: (stateRef.current.bookmarks ?? []).filter(item => item.id !== latestBookmark.id)});
                    notify(isEn ? 'Bookmark removed.' : 'أُزيلت العلامة.');
                  }}
                >
                  <Trash2 size={15}/>
                </button>
              </div>
            </div>

            {previousBookmarks.length > 0 && (
              <div className="mf-bm-prev-wrap">
                <p className="mf-bm-section-label">
                  {isEn
                    ? `Previous bookmarks · ${previousBookmarks.length}`
                    : `العلامات السابقة · ${toLatinDigits(previousBookmarks.length)}`}
                </p>
                <ul className="mf-bookmark-list">
                  {previousBookmarks.map(bm => {
                    const bmPage = resolveBookmarkPage(bm, asset);
                    const bmTime = formatBookmarkTime(bm.createdAt, isEn);
                    return (
                      <li key={bm.id}>
                        <div className="mf-bm-row">
                          <input
                            className="mf-bm-name"
                            value={bm.name ?? bm.label}
                            onChange={event => {
                              const value = event.target.value;
                              patch({bookmarks: (stateRef.current.bookmarks ?? []).map(item => item.id === bm.id ? {...item, name: value} : item)});
                            }}
                            aria-label={isEn ? 'Bookmark label' : 'اسم العلامة'}
                          />
                          <small className="mf-bm-meta muted">
                            {isEn
                              ? `${surahTitle(bm.surah)} · Ayah ${bm.ayah} · Page ${bmPage}${bmTime ? ` · ${bmTime}` : ''}`
                              : `${surahInfo(asset, bm.surah)?.name ?? `سورة ${bm.surah}`} · آية ${toArabicNumber(bm.ayah)} · صفحة ${toArabicNumber(bmPage)}${bmTime ? ` · ${bmTime}` : ''}`}
                          </small>
                        </div>
                        <div className="mf-bm-actions">
                          <button type="button" className="soft-btn" onClick={() => jumpToBookmark(bm)}>{isEn ? 'Go' : 'انتقال'}</button>
                          <button type="button" className="icon-btn" aria-label={isEn ? 'Delete bookmark' : 'حذف العلامة'} onClick={() => { patch({bookmarks: (stateRef.current.bookmarks ?? []).filter(item => item.id !== bm.id)}); notify(isEn ? 'Bookmark removed.' : 'أُزيلت العلامة.'); }}><Trash2 size={15}/></button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
        <div className="mf-notes-section">
          <div className="mf-sheet-head"><div><strong>{isEn ? 'My Notes' : 'ملاحظاتي'}</strong><small className="muted"> {isEn ? `${notes.length} notes — saved on this device` : `${toLatinDigits(notes.length)} ملاحظة — محفوظة على هذا الجهاز`}</small></div></div>
          {notes.length === 0 ? <p className="muted">{isEn ? 'No notes yet. Tap an Ayah to write a personal note.' : 'لا توجد ملاحظات بعد. افتح آية واكتب ملاحظتك في تبويب التفسير.'}</p> : <ul className="mf-note-list">
            {notes.map(note => (
              <li key={note.id}>
                <p>{note.body}</p>
                <small className="muted">{isEn ? `${surahTitle(note.surah)} · Ayah ${note.ayahStart}` : `${surahInfo(asset, note.surah)?.name ?? `سورة ${note.surah}`} · آية ${toLatinDigits(note.ayahStart)}`}</small>
                <button type="button" className="icon-btn" aria-label={isEn ? 'Delete note' : 'حذف الملاحظة'} onClick={() => deleteNote(note.id)}><Trash2 size={15}/></button>
              </li>
            ))}
          </ul>}
        </div>
      </div>
    </div>}

    {khatmahOpen && <div className="mf-sheet-backdrop" onClick={() => { setKhatmahOpen(false); setConfirmKhatmahReset(false); }}>
      <div className="mf-sheet" role="dialog" aria-modal="true" aria-label={isEn ? 'Khatmah Progress' : 'تقدم الختمة'} onClick={event => event.stopPropagation()}>
        <div className="mf-sheet-head">
          <div>
            <strong>{isEn ? 'Khatmah Progress' : 'تقدم الختمة'}</strong>
            <small className="muted"> {isEn ? 'Track your progress across the Mushaf (604 pages)' : 'تتبّع تقدمك في المصحف (٦٠٤ صفحة)'}</small>
          </div>
          <button type="button" className="icon-btn" onClick={() => { setKhatmahOpen(false); setConfirmKhatmahReset(false); }} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
        </div>
        <div className="mf-khatmah">
          <div className="mf-khatmah-bar" role="progressbar" aria-valuenow={Math.round(maxPage / 604 * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{width: `${Math.max(2, Math.round(maxPage / 604 * 100))}%`}}/>
          </div>
          <p className="mf-khatmah-stat">
            {isEn
              ? <>Furthest page reached: <strong>{maxPage}</strong> of 604 ({Math.round(maxPage / 604 * 100)}%)</>
              : <>أقصى صفحة وصلت إليها: <strong>{toArabicNumber(maxPage)}</strong> من {toArabicNumber(604)} ({toLatinDigits(Math.round(maxPage / 604 * 100))}%)</>}
          </p>
          <p className="muted small">
            {isEn
              ? `Current page: ${page} · Juz ${pageMeta.get(page)?.juz ?? 1} · Hizb ${pageMeta.get(page)?.hizb ?? 1}`
              : `الصفحة الحالية: ${toArabicNumber(page)} · الجزء ${toLatinDigits(pageMeta.get(page)?.juz ?? 1)} · الحزب ${toLatinDigits(pageMeta.get(page)?.hizb ?? 1)}`}
          </p>
          <label className="mf-khatmah-pace">{isEn ? 'Reading pace (pages/day)' : 'وتيرة القراءة (صفحات/يوم)'}
            <select value={khatmahPace} onChange={event => setKhatmahPace(Number(event.target.value))}>
              {[3, 5, 10, 15, 20].map(value => <option key={value} value={value}>{toLatinDigits(value)}</option>)}
            </select>
          </label>
          {maxPage < 604 && (
            <p className="muted small">
              {isEn
                ? `${604 - maxPage} pages remaining ≈ ${Math.ceil((604 - maxPage) / khatmahPace)} days at your pace.`
                : `المتبقي ${toArabicNumber(604 - maxPage)} صفحة ≈ ${toLatinDigits(Math.ceil((604 - maxPage) / khatmahPace))} يومًا بوتيرتك.`}
            </p>
          )}
          {maxPage >= 604 && <p className="mf-khatmah-done">{isEn ? 'You completed a Khatmah — MashaAllah! Reset to begin a new one.' : 'أتممت ختمة — تهانينا. أعد الضبط لبدء ختمة جديدة.'}</p>}
          {confirmKhatmahReset ? (
            <div className="notif-confirm">
              <p>{isEn ? 'Reset Khatmah progress back to page 1?' : 'هل تريد إعادة ضبط تقدم الختمة إلى صفحة 1؟'}</p>
              <div style={{display: 'flex', gap: 8}}>
                <button type="button" className="primary" onClick={() => { setMaxPage(1); writeKhatmahMaxPage(1); setConfirmKhatmahReset(false); notify(isEn ? 'Progress reset.' : 'أُعيد ضبط التقدم.'); }}>{isEn ? 'Confirm Reset' : 'تأكيد إعادة الضبط'}</button>
                <button type="button" className="soft-btn" onClick={() => setConfirmKhatmahReset(false)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="soft-btn" onClick={() => setConfirmKhatmahReset(true)}>{isEn ? 'Reset' : 'إعادة ضبط'}</button>
          )}
        </div>
      </div>
    </div>}

    {recitersModalOpen && <div className="mf-sheet-backdrop mf-sheet-backdrop-reciters" onClick={() => setRecitersModalOpen(false)}>
      <div className="mf-sheet mf-sheet-reciters" role="dialog" aria-modal="true" aria-label={isEn ? 'Reciters & Offline Downloads' : 'مكتبة القراء والتحميل للموبايل'} onClick={event => event.stopPropagation()}>
        <div className="mf-sheet-reciters-head">
          <div className="mf-drag-handle" aria-hidden="true"/>
          <div className="mf-sheet-head">
            <div>
              <strong>{isEn ? 'Reciters & Recitations' : 'مكتبة القراء والتلاوات'}</strong>
              <small className="muted"> {isEn ? 'Stream online or download Surahs for offline listening' : 'استمع مباشرة أو حمّل السور للاستماع دون إنترنت'}</small>
            </div>
            <button type="button" className="mf-icon-btn" onClick={() => setRecitersModalOpen(false)} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={18}/></button>
          </div>
        </div>
        <div className="mf-sheet-reciters-body">
          <RecitersAudioLibrary
            asset={asset}
            notify={notify}
            selectedReciterId={reciterId}
            selectedMoshafId={currentMoshaf?.id}
            currentSurah={active?.s ?? surahNow}
            compact
            onSelectReciter={(picked, pickedMoshaf, autoPlay) => {
              setReciterId(picked.id);
              setMoshafId(pickedMoshaf.id);
              setRecitersModalOpen(false);
              if (autoPlay) {
                const curSurah = active?.s ?? surahNow;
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

    <SurahPickerSheet
      open={surahPickerOpen}
      mode={mode}
      isEn={isEn}
      surahs={asset.surahs}
      currentSurah={surahNow}
      surahFirstPage={surahFirstPage}
      availableSurahs={availableSurahSet}
      offlineSurahs={offlineSurahSet}
      onSelect={mode === 'listen' ? selectSurahForListen : selectSurahForRead}
      onClose={() => setSurahPickerOpen(false)}
    />

    <SleepTimerSheet
      open={sleepTimerOpen}
      timer={sleepTimer}
      surahLabel={surahNowLabel}
      isEn={isEn}
      onSelectMinutes={handleSelectSleepMinutes}
      onSelectEndOfSurah={handleSelectSleepEndOfSurah}
      onExtendMinutes={handleExtendSleepTimer}
      onToggleFadeOut={handleToggleSleepFade}
      onCancel={handleCancelSleepTimer}
      onClose={() => setSleepTimerOpen(false)}
    />

    <ListenSettingsSheet
      open={listenSettingsOpen}
      isEn={isEn}
      reciterId={reciterId}
      moshafId={moshafId}
      currentReciter={currentReciter}
      currentMoshaf={currentMoshaf}
      selectOptionsReciters={selectOptionsReciters}
      totalRecitersCount={reciters.length}
      playScope={playScope}
      offlineHere={Boolean(offlineHere)}
      onChangeReciter={id => {
        setReciterId(id);
        const picked = reciters.find(r => r.id === id);
        const m = picked ? defaultMoshaf(picked) : undefined;
        if (m) setMoshafId(m.id);
      }}
      onChangeMoshaf={setMoshafId}
      onChangeScope={setPlayScope}
      onOpenRecitersLibrary={() => setRecitersModalOpen(true)}
      onClose={() => setListenSettingsOpen(false)}
    />

    {offlineAudioNote && <div className="mf-audio-offline-note" role="status">
      <p><WifiOff size={14} aria-hidden="true"/> {isEn ? 'You are offline. Connect to play this recitation, or download the Surah to listen offline.' : 'أنت غير متصل بالإنترنت. اتصل بالإنترنت لتشغيل هذه التلاوة، أو حمّل السورة مسبقًا لتسمعها بدون إنترنت.'}</p>
      <div className="mf-audio-offline-actions">
        {online && <button type="button" className="primary" disabled={surahDownloading} onClick={() => void downloadNoteSurah()}>{surahDownloading ? (isEn ? 'Downloading…' : 'جارٍ التحميل…') : (isEn ? 'Download Surah' : 'تحميل السورة')}</button>}
        <button type="button" className="soft-btn" onClick={() => { if (offlineNoteTimer.current !== null) { window.clearTimeout(offlineNoteTimer.current); offlineNoteTimer.current = null; } setOfflineAudioNote(null); }}>{isEn ? 'OK' : 'حسنًا'}</button>
      </div>
    </div>}

  </div>;
}

// jump-to-page fix
