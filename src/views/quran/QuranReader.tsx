import {useEffect,useMemo,useRef,useState} from 'react';
import {readAutoScrollSpeed, readReadingMode, writeAutoScrollSpeed, writeReadingMode} from '../../storage/quran-prefs';
import {
  Bookmark, BookmarkCheck, Copy, Share2, Search, StickyNote, Plus, Trash2,
  ChevronRight, ChevronLeft, Save, ListChecks, Play, Pause, Square, Loader2,
  Repeat
} from 'lucide-react';
import type {QuranAsset} from '../../quran/types';
import {useBackHandler} from '../../navigation/useBackHandler';
import type {QuranLearningState, QuranReflection} from '../../quran/types';
import {
  basmalaText, findVerse, navigationTarget, referenceLabel, searchVerses,
  showsBasmala, surahInfo, surahVerses, toArabicNumber, verseBody, verseMarker
} from '../../quran/content';
import {dateKey} from '../../quran/learning';
import {uid} from '../../id';
import {EmptyNote, QuranVerseText, ReferenceBadge, copyText, shareText} from './ui';
import {fetchTranslation, fetchTafsir, TRANSLATIONS, TAFSIRS, type FetchState} from '../../quran/content-api';
import {buildSequentialQueue} from '../../quran/audio-adapter';
import {loadReciters, audioUrl, defaultMoshaf, moshafCategory, type Reciter} from '../../quran/audio';
import {fetchAyahAudioUrl, fetchSurahAyahAudioUrls} from '../../quran/ayah-audio';
import {backgroundAudio} from '../../audio/background-player';
import {useBackgroundAudio} from '../../audio/useBackgroundAudio';

import {InternetBadge, useOnline} from '../../online';
import {passageAyahs, progressLabel, clampRepeat, type MemorizationProgress} from '../../quran/memorization-audio';
import {useLocale} from '../../i18n/locale';

const AUTO_SCROLL_SPEEDS = [
  {value: 120, label: 'بطيء جدًا'},
  {value: 240, label: 'بطيء'},
  {value: 450, label: 'متوسط'},
  {value: 800, label: 'سريع'},
  {value: 1400, label: 'الأسرع'},
];

type Props = {
  asset: QuranAsset;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  notify: (text: string) => void;
};

const emptyReflection = (): Omit<QuranReflection, 'id' | 'createdAt' | 'updatedAt'> => ({
  sourceType: 'quran', learned: '', meaning: '', action: '', trait: '', intention: '', isPrivate: true
});

export default function QuranReader({asset, state, onState, notify}: Props) {
  const isEn = useLocale() === 'en';
  const online = useOnline();
  const start = state.readingPosition;
  const [surahNumber, setSurahNumber] = useState(start?.surah ?? 1);
  const [focusAyah, setFocusAyah] = useState(start?.ayah ?? 1);
  const [surahFilter, setSurahFilter] = useState('');
  const [readingMode, setReadingMode] = useState<'continuous' | 'verse'>(() => {
    return readReadingMode();
  });
  useEffect(() => {
    writeReadingMode(readingMode);
  }, [readingMode]);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(1);
  const [noteText, setNoteText] = useState('');
  const [noteAyah, setNoteAyah] = useState<number | null>(null);
  const [contentAyah, setContentAyah] = useState<number | null>(null);
  const [contentTab, setContentTab] = useState<'translation' | 'tafsir'>('tafsir');
  const [translationId, setTranslationId] = useState<number>(TRANSLATIONS[0].id);
  const [tafsirId, setTafsirId] = useState<number>(TAFSIRS[0].id);
  const [contentState, setContentState] = useState<FetchState<string>>({ status: 'idle', data: null });

  useEffect(() => {
    if (contentAyah == null) { setContentState({ status: 'idle', data: null }); return; }
    const key = `${surahNumber}:${contentAyah}`;
    const controller = new AbortController();
    setContentState({ status: 'loading', data: null });
    const run = async () => {
      try {
        let text: string | null = null;
        if (contentTab === 'translation') text = await fetchTranslation(key, translationId, controller.signal);
        else text = await fetchTafsir(key, tafsirId, controller.signal);
        if (controller.signal.aborted) return;
        setContentState(text ? { status: 'success', data: text } : { status: 'empty', data: null });
      } catch (e) {
        if (controller.signal.aborted) return;
        setContentState({ status: 'error', data: null, error: 'تعذّر جلب البيانات. تحقق من الاتصال.' });
      }
    };
    void run();
    return () => controller.abort();
  }, [contentAyah, contentTab, translationId, tafsirId, surahNumber]);
  const [reflectAyah, setReflectAyah] = useState<number | null>(null);
  const [reflection, setReflection] = useState(emptyReflection);
  const [jumpKind, setJumpKind] = useState<'juz' | 'hizb' | 'page'>('juz');
  const [jumpValue, setJumpValue] = useState(1);
  const [autoScroll, setAutoScroll] = useState(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<number>(() => {
    return readAutoScrollSpeed();
  });
  const [scrollMenu, setScrollMenu] = useState<{x:number;y:number}|null>(null);
  useBackHandler(() => setScrollMenu(null), Boolean(scrollMenu));
  const autoScrollSpeedRef = useRef(autoScrollSpeed);

  // Audio recitation backed by backgroundAudio (persists across tabs & screen lock)
  const audioState = useBackgroundAudio();
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [reciterId, setReciterId] = useState<number | null>(null);
  const [moshafId, setMoshafId] = useState<number | null>(null);
  const [memoPreparing, setMemoPreparing] = useState(false);

  // التشغيل المتصل: قائمة من السورة الحالية لآخر المصحف، فالمؤشر يفضل شغّال بعد انتقال السورة
  const isReaderSurahActive =
    audioState.category === 'quran' &&
    audioState.status !== 'idle' &&
    audioState.currentTrack?.meta?.mode === 'reader-surah';
  const isPlaying = isReaderSurahActive && audioState.status === 'playing';
  const audioLoading = memoPreparing || (isReaderSurahActive && audioState.status === 'loading');
  const audioError = isReaderSurahActive && audioState.status === 'error' ? (audioState.error ?? 'تعذر تشغيل التلاوة.') : '';

  useEffect(() => {
    let active = true;
    loadReciters().then(list => {
      if (!active) return;
      setReciters(list);
      const defaultReciter = list.find(r => r.name.includes('عبد الباسط')) || list[0];
      if (defaultReciter) {
        setReciterId(defaultReciter.id);
        const m = defaultMoshaf(defaultReciter);
        if (m) setMoshafId(m.id);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const currentReciter = reciters.find(r => r.id === reciterId);
  const currentMoshaf = currentReciter?.moshaf.find(m => m.id === moshafId);

  const playSurah = () => {
    if (!currentMoshaf) return;
    if(moshafCategory(currentMoshaf.name)!=='hafs'){notify('الرواية غير حفص متاحة للاستماع فقط من مكتبة القراء، ولا تُربط بنص حفص المعروض.');return;}
    // من موضعك لآخر المصحف: طابور متصل ينتقل للسورة التالية تلقائيًا
    const from = Math.min(114, Math.max(1, surahNumber));
    const available = (currentMoshaf.surahList ?? []).filter(n => n >= from).sort((a, b) => a - b);
    const surahs = available.length ? available : [from];
    const tracks = surahs.map(n => {
      const info = surahInfo(asset, n);
      return {
        id: `quran:reader-surah:${reciterId ?? 0}:${n}`,
        title: info?.name ?? `سورة ${n}`,
        subtitle: currentReciter?.name ?? 'تلاوة القرآن الكريم',
        url: audioUrl(currentMoshaf, n),
        category: 'quran' as const,
        meta: {mode: 'reader-surah', surah: n},
      };
    });
    void backgroundAudio.playQueue(tracks, 0, 'quran');
  };

  const togglePlay = () => {
    if (!isReaderSurahActive) { playSurah(); return; }
    if (audioState.status === 'playing' || audioState.status === 'loading') {
      void backgroundAudio.pause();
    } else {
      void backgroundAudio.resume();
    }
  };

  const stopAudio = () => {
    if (audioState.category === 'quran') {
      void backgroundAudio.stop();
    }
  };

  // Per-ayah audio (Quran.com)
  const [ayahReciterId] = useState<number>(7); // Mishary Alafasy default
  const [ayahAudioUrls, setAyahAudioUrls] = useState<Map<number, string>>(new Map());
  const playingAyah =
    audioState.category === 'quran' &&
    (audioState.status === 'playing' || audioState.status === 'loading') &&
    audioState.currentTrack?.meta?.mode === 'reader-ayah' &&
    Number(audioState.currentTrack?.meta?.surah) === surahNumber
      ? Number(audioState.currentTrack.meta.ayah)
      : null;

  const stopAyahAudio = () => {
    if (audioState.category === 'quran' && audioState.currentTrack?.meta?.mode === 'reader-ayah') {
      void backgroundAudio.stop();
    }
  };

  const readerRequest=useRef(0);
  useEffect(()=>{readerRequest.current++;return()=>{readerRequest.current++;};},[surahNumber,ayahReciterId,reciterId,moshafId]);
  const playAyah = async (ayah: number) => {
    const request=++readerRequest.current;
    if (playingAyah === ayah) {
      void backgroundAudio.stop();
      return;
    }
    const startIdx = verses.findIndex(v => v.a === ayah);
    if (startIdx < 0) return;

    let urlMap = new Map(ayahAudioUrls);
    if (!urlMap.has(ayah)) {
      const fetched = await fetchSurahAyahAudioUrls(ayahReciterId, surahNumber, verses.map(v => v.a));
      if (fetched.size > 0) {
        urlMap = fetched;
        setAyahAudioUrls(fetched);
      } else {
        const single = await fetchAyahAudioUrl(ayahReciterId, surahNumber, ayah);
        if (single) urlMap.set(ayah, single);
      }
    }

    if(request!==readerRequest.current)return;
    const info = surahInfo(asset, surahNumber);
    // لا تجاوز صامت: تتوقف القائمة عند أول آية بلا صوت وتُذكر صراحة.
    const {tracks, firstMissingAyah} = buildSequentialQueue({
      surah: surahNumber,
      surahName: info?.name ?? `سورة ${surahNumber}`,
      ayahs: verses.slice(startIdx).map(v => v.a),
      urlFor: (a) => urlMap.get(a),
      owner: 'reader-ayah',
      titleFor: (a) => `${info?.name ?? `سورة ${surahNumber}`} · آية ${toArabicNumber(a)}`,
    });
    if (!tracks.length) {
      notify('تعذر جلب تلاوة الآية. تحقق من الاتصال بالإنترنت وأعد المحاولة.');
      return;
    }
    if (firstMissingAyah !== null) {
      notify(`توقف التشغيل قبل الآية ${toArabicNumber(firstMissingAyah)} لتعذر جلب صوتها؛ لم يتم تجاوزها.`);
    }
    await backgroundAudio.playQueue(tracks, 0, 'quran');
  };

  // Stop reader audio only when user switches to a different surah (not on initial mount or unmount).
  const prevSurahAudioRef = useRef(surahNumber);
  useEffect(() => {
    if (prevSurahAudioRef.current === surahNumber) return;
    prevSurahAudioRef.current = surahNumber;
    const cur = backgroundAudio.getState();
    if (cur.category === 'quran' && String(cur.currentTrack?.meta?.mode ?? '').startsWith('reader-')) {
      void backgroundAudio.stop();
    }
  }, [surahNumber]);

  useEffect(()=>{autoScrollSpeedRef.current=autoScrollSpeed},[autoScrollSpeed]);
useEffect(() => { writeAutoScrollSpeed(autoScrollSpeed); }, [autoScrollSpeed]);
  useEffect(()=>{
    if(!autoScroll) return;
    let frame=0;
    let last=performance.now();
    const root=document.documentElement;
    root.style.scrollBehavior='auto';
    // Keep screen awake while auto-scrolling (best-effort, supported browsers only).
    let wakeLock: any = null;
    const acquireWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) wakeLock = await (navigator as any).wakeLock.request('screen');
      } catch { /* ignore unsupported / denied */ }
    };
    void acquireWakeLock();
    const tick=(now:number)=>{
      const delta=Math.max(0,(now-last)/1000);
      last=now;
      root.scrollTop += autoScrollSpeedRef.current*delta;
      const maxScroll=document.documentElement.scrollHeight-window.innerHeight;
      if(window.scrollY>=maxScroll-4){setAutoScroll(false);return}
      frame=requestAnimationFrame(tick);
    };
    const pauseOnManualScroll=()=>setAutoScroll(false);
    window.addEventListener('wheel',pauseOnManualScroll,{passive:true});
    window.addEventListener('touchstart',pauseOnManualScroll,{passive:true});
    window.addEventListener('rabbani:scroll-top',pauseOnManualScroll);
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('wheel',pauseOnManualScroll);window.removeEventListener('touchstart',pauseOnManualScroll);window.removeEventListener('rabbani:scroll-top',pauseOnManualScroll);root.style.scrollBehavior='smooth'; if (wakeLock) try { wakeLock.release(); } catch {}};
  },[autoScroll]);
  useEffect(()=>{setAutoScroll(false)},[surahNumber]);

  // ---- Memorization mode state ----
  const [memoMode, setMemoMode] = useState(false);
  const [memoStart, setMemoStart] = useState(1);
  const [memoEnd, setMemoEnd] = useState(1);
  const [memoAyahRepeat, setMemoAyahRepeat] = useState(3);
  const [memoPassageRepeat, setMemoPassageRepeat] = useState(1);

  const memoAyahs = useMemo(() => passageAyahs(memoStart, memoEnd), [memoStart, memoEnd]);

  const isMemoTrack =
    audioState.category === 'quran' &&
    audioState.status !== 'idle' &&
    audioState.currentTrack?.meta?.mode === 'reader-memo' &&
    Number(audioState.currentTrack?.meta?.surah) === surahNumber;

  const memoStatus: 'idle' | 'playing' | 'paused' | 'complete' = isMemoTrack
    ? (audioState.status === 'paused' ? 'paused' : 'playing')
    : 'idle';

  const memoProgress: MemorizationProgress | null = isMemoTrack && audioState.currentTrack?.meta
    ? {
        currentAyah: Number(audioState.currentTrack.meta.ayah ?? memoStart),
        ayahIndex: Number(audioState.currentTrack.meta.ayahIndex ?? 0),
        ayahRepeatCurrent: Number(audioState.currentTrack.meta.ayahRepeatCurrent ?? 1),
        ayahRepeatTotal: Number(audioState.currentTrack.meta.ayahRepeatTotal ?? memoAyahRepeat),
        passageRepeatCurrent: Number(audioState.currentTrack.meta.passageRepeatCurrent ?? 1),
        passageRepeatTotal: Number(audioState.currentTrack.meta.passageRepeatTotal ?? memoPassageRepeat),
        totalAyahs: Number(audioState.currentTrack.meta.totalAyahs ?? memoAyahs.length),
        isPlaying: audioState.status === 'playing' || audioState.status === 'loading',
        isPaused: audioState.status === 'paused',
        isComplete: false,
      }
    : null;

  const runMemo = async () => {
    const request=++readerRequest.current;
    const info=surahInfo(asset,surahNumber),totalAyahs=memoAyahs.length;
    const size=memoPassageRepeat*totalAyahs*memoAyahRepeat;
    setMemoPreparing(true);
    await backgroundAudio.playLazy(size,async index=>{
      if(request!==readerRequest.current)return null;
      const pr=Math.floor(index/(totalAyahs*memoAyahRepeat));
      const ai=Math.floor(index/memoAyahRepeat)%totalAyahs,ar=index%memoAyahRepeat;
      const ayah=memoAyahs[ai];
      const url=ayahAudioUrls.get(ayah)??await fetchAyahAudioUrl(ayahReciterId,surahNumber,ayah);
      if(request!==readerRequest.current||!url)return null;
      return {id:`quran:memo:${surahNumber}:${ayah}:p${pr+1}:r${ar+1}`,title:`${info?.name??String(surahNumber)} · آية ${toArabicNumber(ayah)}`,
        subtitle:`تكرار ${toArabicNumber(ar+1)}/${toArabicNumber(memoAyahRepeat)} · مقطع ${toArabicNumber(pr+1)}/${toArabicNumber(memoPassageRepeat)}`,
        url,category:'quran',meta:{mode:'reader-memo',surah:surahNumber,ayah,ayahIndex:ai,ayahRepeatCurrent:ar+1,ayahRepeatTotal:memoAyahRepeat,passageRepeatCurrent:pr+1,passageRepeatTotal:memoPassageRepeat,totalAyahs}};
    },index=>{if(request===readerRequest.current)notify(`توقف تكرار المقطع عند الآية ${toArabicNumber(memoAyahs[Math.floor(index/memoAyahRepeat)%totalAyahs])} لتعذر جلب صوتها؛ لن تُتجاوز.`);});
    setMemoPreparing(false);
  };

  const pauseMemo = () => {
    void backgroundAudio.pause();
  };

  const resumeMemo = () => {
    void backgroundAudio.resume();
  };

  const stopMemo = () => {
    if (isMemoTrack) void backgroundAudio.stop();
  };

  const surah = surahInfo(asset, surahNumber);
  const verses = useMemo(() => surahVerses(asset, surahNumber), [asset, surahNumber]);
  const results = useMemo(() => searchVerses(asset, search), [asset, search]);
  const surahBookmarks = state.bookmarks.filter(bookmark => bookmark.surah === surahNumber);
  const surahNotes = state.notes.filter(note => note.surah === surahNumber);

  // Load per-ayah audio URLs when surah changes
  useEffect(() => {
    let active = true;
    setAyahAudioUrls(new Map());
    fetchSurahAyahAudioUrls(ayahReciterId, surahNumber, verses.map(v => v.a)).then(urls => {
      if (active) setAyahAudioUrls(urls);
    });
    return () => { active = false; };
  }, [surahNumber, ayahReciterId, verses]);

  const patch = (partial: Partial<QuranLearningState>) =>
    onState({...state, ...partial, updatedAt: new Date().toISOString()});

  const savePosition = (ayah: number) => {
    const verse = findVerse(asset, surahNumber, ayah);
    patch({readingPosition: {surah: surahNumber, ayah, juz: verse?.j, page: verse?.p, updatedAt: new Date().toISOString()}});
  };

  useEffect(() => {
    if (!surah) return;
    setRangeStart(1);
    setRangeEnd(surah.ayahs);
    setNoteAyah(null);
    setReflectAyah(null);
    savePosition(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surahNumber]);

  if (!surah) return <EmptyNote>السورة غير موجودة.</EmptyNote>;

  const goTo = (surahTarget: number, ayahTarget: number) => {
    setSurahNumber(surahTarget);
    setFocusAyah(ayahTarget);
    const verse = findVerse(asset, surahTarget, ayahTarget);
    if (verse) {
      setJumpKind('juz');
      setJumpValue(verse.j);
    }
    window.setTimeout(() => {
      const node = document.querySelector<HTMLElement>(`[data-surah="${surahTarget}"][data-ayah="${ayahTarget}"]`);
      node?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 60);
  };

  const jump = () => {
    const target = navigationTarget(asset, jumpKind, jumpValue);
    if (target) goTo(target.s, target.a);
    else notify('لم يُعثر على الموضع المطلوب.');
  };

  const toggleBookmark = (ayah: number) => {
    const existing = state.bookmarks.find(item => item.surah === surahNumber && item.ayah === ayah);
    if (existing) {
      patch({bookmarks: state.bookmarks.filter(item => item.id !== existing.id)});
      notify('أُزيلت العلامة.');
      return;
    }
    patch({bookmarks: [{id: uid(), surah: surahNumber, ayah, label: 'علامة قراءة', createdAt: new Date().toISOString()}, ...state.bookmarks]});
    notify('حُفظت العلامة.');
  };

  const recordRange = (ayahStart: number, ayahEnd: number, label: string) => {
    const from = Math.min(ayahStart, ayahEnd);
    const to = Math.max(ayahStart, ayahEnd);
    patch({history: [{id: uid(), surah: surahNumber, ayahStart: from, ayahEnd: to, readAt: new Date().toISOString()}, ...state.history].slice(0, 500)});
    notify(label);
  };

  const rangeText = () => {
    const from = Math.min(rangeStart, rangeEnd);
    const to = Math.max(rangeStart, rangeEnd);
    return verses.filter(verse => verse.a >= from && verse.a <= to)
      .map(verse => `${verseBody(verse.t)} (${referenceLabel(asset, surahNumber, verse.a)})`)
      .join('\n');
  };

  const addNote = () => {
    if (!noteAyah || noteText.trim().length < 2) { notify('اكتب ملاحظة قبل الحفظ.'); return; }
    const stamp = new Date().toISOString();
    patch({notes: [{id: uid(), surah: surahNumber, ayahStart: noteAyah, ayahEnd: noteAyah, body: noteText.trim().slice(0, 4000), createdAt: stamp, updatedAt: stamp}, ...state.notes]});
    setNoteText('');
    setNoteAyah(null);
    notify('حُفظت الملاحظة الشخصية.');
  };

  const saveReflection = () => {
    if (!reflectAyah) return;
    if (!reflection.learned.trim() && !reflection.action.trim()) { notify('اكتب ما تعلمته أو العمل الذي ستطبقه.'); return; }
    const stamp = new Date().toISOString();
    patch({reflections: [{
      ...reflection, id: uid(), sourceType: 'quran', surah: surahNumber, ayahStart: reflectAyah, ayahEnd: reflectAyah,
      learned: reflection.learned.slice(0, 2000), meaning: reflection.meaning.slice(0, 2000),
      action: reflection.action.slice(0, 2000), trait: reflection.trait.slice(0, 500), intention: reflection.intention.slice(0, 500),
      createdAt: stamp, updatedAt: stamp
    }, ...state.reflections]});
    setReflection(emptyReflection());
    setReflectAyah(null);
    notify('حُفظ تأملك بشكل خاص.');
  };

  const filteredSurahs = asset.surahs.filter(item => !surahFilter.trim() || item.name.includes(surahFilter.trim()) || String(item.n) === surahFilter.trim());
  const basmala = basmalaText(asset);

  return <div className="quran-reader">
    <div className="quran-reader-toolbar panel">
      <div className="quran-toolbar-column quran-nav-column">
        <div className="quran-section-label">التنقل</div>
        <label className="quran-toolbar-group quran-surah-group">السورة
          <select value={surahNumber} onChange={event => setSurahNumber(Number(event.target.value))}>
            {asset.surahs.map(item => <option key={item.n} value={item.n}>{item.n}. {item.name}</option>)}
          </select>
        </label>
        <div className="quran-jump quran-toolbar-group">
          <label>الانتقال
            <select value={jumpKind} onChange={event => { setJumpKind(event.target.value as typeof jumpKind); setJumpValue(1); }}>
              <option value="juz">جزء</option>
              <option value="hizb">حزب</option>
              <option value="page">صفحة</option>
            </select>
          </label>
          <label>الرقم
            <select value={jumpValue} onChange={event => setJumpValue(Number(event.target.value))}>
              {Array.from({length: jumpKind === 'juz' ? 30 : jumpKind === 'hizb' ? 60 : 604}, (_, index) => index + 1)
                .map(value => <option key={value} value={value}>{toArabicNumber(value)}</option>)}
            </select>
          </label>
          <button className="soft-btn quran-jump-go" onClick={jump}>انتقال</button>
        </div>
        <div className="quran-section-label">القراءة</div>
        <div className="quran-reading-mode-group quran-toolbar-group" aria-label="وضع القراءة">
          <span className="quran-toolbar-title">وضع القراءة</span>
          <div className="quran-reading-mode">
            <button type="button" className={readingMode === 'continuous' ? 'selected' : ''} onClick={() => setReadingMode('continuous')}>متواصل</button>
            <button type="button" className={readingMode === 'verse' ? 'selected' : ''} onClick={() => setReadingMode('verse')}>آية بآية</button>
          </div>
        </div>
        <div className="quran-scroll-controls quran-toolbar-group">
          <span className="quran-toolbar-title">سرعة التمرير</span>
          <div className="quran-scroll-actions">
            <button type="button" className={autoScroll?'soft-btn selected':'soft-btn'} aria-pressed={autoScroll} onClick={() => setAutoScroll(value=>!value)}>
              {autoScroll ? <Pause size={16}/> : <Play size={16}/>} {autoScroll ? 'إيقاف' : 'تمرير تلقائي'}
            </button>
            <select value={autoScrollSpeed} onChange={event=>setAutoScrollSpeed(Number(event.target.value))} aria-label="سرعة التمرير التلقائي">
              {AUTO_SCROLL_SPEEDS.map(speed=><option key={speed.value} value={speed.value}>{speed.label}</option>)}
            </select>
            <input type="range" min={60} max={1600} step={30} value={autoScrollSpeed} onChange={event=>setAutoScrollSpeed(Number(event.target.value))} aria-label="ضبط دقيق لسرعة التمرير" className="quran-scroll-slider" />
          </div>
        </div>
      </div>
      <div className="quran-toolbar-column quran-options-column">
        <div className="quran-section-label">القراءة</div>
      <div className="quran-font-controls quran-toolbar-group" aria-label="حجم الخط">
        <span className="quran-toolbar-title">حجم الخط</span>
        <div className="quran-font-actions">
          <button type="button" className="quran-font-step" aria-label="تصغير الخط" title="تصغير الخط" onClick={() => patch({settings: {...state.settings, fontSize: Math.max(18, state.settings.fontSize - 2)}})}>A−</button>
          <span className="quran-font-size" aria-label="حجم الخط الحالي">{toArabicNumber(state.settings.fontSize)}</span>
          <button type="button" className="quran-font-step" aria-label="تكبير الخط" title="تكبير الخط" onClick={() => patch({settings: {...state.settings, fontSize: Math.min(64, state.settings.fontSize + 2)}})}>A+</button>
        </div>
      </div>
      <div className="quran-section-label">الصوت <InternetBadge compact/></div>
      <div className="quran-audio-controls">
        <label>القارئ
          <select value={reciterId ?? ''} onChange={event => {
            const id = Number(event.target.value);
            setReciterId(id);
            const r = reciters.find(x => x.id === id);
            if (r) { const m = defaultMoshaf(r); if (m) setMoshafId(m.id); }
            stopAudio();
          }} disabled={audioLoading}>
            {reciters.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        {currentReciter && currentReciter.moshaf.length > 1 && (
          <label>الرواية
            <select value={moshafId ?? ''} onChange={event => { setMoshafId(Number(event.target.value)); stopAudio(); }} disabled={audioLoading}>
              {currentReciter.moshaf.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="soft-btn" onClick={togglePlay} disabled={audioLoading || !currentMoshaf || !currentMoshaf.surahList.includes(surahNumber)} aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}>
          {audioLoading ? <Loader2 size={16} className="spin"/> : isPlaying ? <Pause size={16}/> : <Play size={16}/>}
          {audioLoading ? 'جارٍ التحميل…' : isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
        </button>
        <button type="button" className="icon-btn" onClick={stopAudio} disabled={!isReaderSurahActive} aria-label="إيقاف"><Square size={16}/></button>
        {audioError && <span className="muted small" role="alert">{audioError}</span>}
      </div>

      <div className="quran-section-label">الحفظ</div>
      {/* Memorization mode */}
      <div className="quran-memo-controls">
        <button type="button" className={`soft-btn ${memoMode ? 'active' : ''}`} onClick={() => { if (memoMode) stopMemo(); setMemoMode(v => !v); }} aria-pressed={memoMode}>
          <Repeat size={16}/> {memoMode ? 'إغلاق وضع الحفظ' : 'وضع الحفظ'}
        </button>
        {memoMode && <>
          <div className="quran-memo-range">
            <label>من آية
              <select value={memoStart} onChange={e => setMemoStart(Number(e.target.value))}>
                {verses.map(v => <option key={v.a} value={v.a}>{toArabicNumber(v.a)}</option>)}
              </select>
            </label>
            <label>إلى آية
              <select value={memoEnd} onChange={e => setMemoEnd(Number(e.target.value))}>
                {verses.map(v => <option key={v.a} value={v.a}>{toArabicNumber(v.a)}</option>)}
              </select>
            </label>
          </div>
          <div className="quran-memo-steppers">
            <label>تكرار كل آية
              <div className="stepper">
                <button type="button" onClick={() => setMemoAyahRepeat(v => clampRepeat(v - 1))}>−</button>
                <span>{toArabicNumber(memoAyahRepeat)}</span>
                <button type="button" onClick={() => setMemoAyahRepeat(v => clampRepeat(v + 1))}>+</button>
              </div>
            </label>
            <label>تكرار المقطع
              <div className="stepper">
                <button type="button" onClick={() => setMemoPassageRepeat(v => clampRepeat(v - 1))}>−</button>
                <span>{toArabicNumber(memoPassageRepeat)}</span>
                <button type="button" onClick={() => setMemoPassageRepeat(v => clampRepeat(v + 1))}>+</button>
              </div>
            </label>
          </div>
          <div className="quran-memo-actions">
            {memoStatus !== 'playing' && memoStatus !== 'paused' && (
              <button type="button" className="primary" onClick={() => void runMemo()}>
                <Play size={16}/> بدء التلاوة
              </button>
            )}
            {memoStatus === 'playing' && (
              <button type="button" className="soft-btn" onClick={pauseMemo}>
                <Pause size={16}/> إيقاف مؤقت
              </button>
            )}
            {memoStatus === 'paused' && (
              <button type="button" className="primary" onClick={resumeMemo}>
                <Play size={16}/> استئناف
              </button>
            )}
            {(memoStatus === 'playing' || memoStatus === 'paused') && (
              <button type="button" className="icon-btn" onClick={stopMemo} aria-label="إيقاف"><Square size={16}/></button>
            )}
          </div>
          {memoProgress && (
            <div className="quran-memo-progress">
              <div className="quran-memo-progress-bar">
                <div style={{width: `${Math.round((memoProgress.passageRepeatCurrent - 1 + (memoProgress.ayahIndex + (memoProgress.ayahRepeatCurrent - 1) / memoProgress.ayahRepeatTotal) / memoProgress.totalAyahs) / memoProgress.passageRepeatTotal * 100)}%`}}/>
              </div>
              <span className="muted small">{progressLabel(memoProgress)}</span>
            </div>
          )}
        </>}
      </div>
      </div>
    </div>

    {scrollMenu && <div className="quran-scroll-menu-backdrop" onClick={()=>setScrollMenu(null)}>
      <div className="quran-scroll-menu" role="menu" aria-label="خيارات التمرير التلقائي" style={{left:scrollMenu.x,top:scrollMenu.y}} onClick={event=>event.stopPropagation()}>
        <div className="quran-scroll-menu-title">تمرير تلقائي</div>
        {AUTO_SCROLL_SPEEDS.map(speed=><button key={speed.value} type="button" role="menuitem" className={autoScroll&&autoScrollSpeed===speed.value?'active':''} onClick={()=>{setAutoScrollSpeed(speed.value);setAutoScroll(true);setScrollMenu(null)}}>
          {autoScroll&&autoScrollSpeed===speed.value?<Pause size={15}/>:<Play size={15}/>} {speed.label}
        </button>)}
        {autoScroll && <button type="button" role="menuitem" className="quran-scroll-menu-stop" onClick={()=>{setAutoScroll(false);setScrollMenu(null)}}><Square size={15}/> إيقاف التمرير</button>}
      </div>
    </div>}

    <div className="quran-reader-grid">
      <aside className="panel quran-surah-list">
        <div className="quran-list-head"><h3>السور</h3><span>{toArabicNumber(114)} سورة</span></div>
        <label className="quran-surah-filter"><Search size={15}/><input value={surahFilter} onChange={event => setSurahFilter(event.target.value)} placeholder="ابحث باسم السورة أو رقمها"/></label>
        <div className="quran-surah-scroll">
          {filteredSurahs.map(item => <button key={item.n} className={item.n === surahNumber ? 'active' : ''} onClick={() => setSurahNumber(item.n)}>
            <span className="quran-surah-number">{toArabicNumber(item.n)}</span>
            <span><strong>{item.name}</strong><small>{item.type} · {toArabicNumber(item.ayahs)} آية</small></span>
            <ChevronLeft size={15}/>
          </button>)}
        </div>
      </aside>

      <section className="quran-mushaf panel" style={{fontSize: `${state.settings.fontSize}px`}} onContextMenu={event=>{
        event.preventDefault();
        setScrollMenu({
          x: Math.max(8, Math.min(event.clientX, window.innerWidth - 196)),
          y: Math.max(8, Math.min(event.clientY, window.innerHeight - 254)),
        });
      }}>
        <header className="quran-surah-header">
          <div>
            <span className="eyebrow">{isEn ? 'Noble Mushaf · Hafs' : `المصحف الشريف · ${asset.narration}`}</span>
            <h2>{isEn ? `Surah ${surah.ename || surah.name}` : `سورة ${surah.name}`}</h2>
            <p className="muted small">
              {isEn
                ? `${surah.type} · ${surah.ayahs} Ayahs · Revelation #${surah.order}`
                : `${surah.type} · ${toArabicNumber(surah.ayahs)} آية · ترتيب النزول ${toArabicNumber(surah.order)}`}
            </p>
          </div>
          <div className="quran-header-actions">
            <button className="soft-btn" onClick={() => setSearchOpen(value => !value)}><Search size={16}/> {isEn ? 'Search' : 'بحث'}</button>
            <button className="soft-btn" onClick={() => recordRange(1, surah.ayahs, isEn ? 'Surah reading logged.' : 'سُجّلت قراءة السورة في سجل القراءة.')}><ListChecks size={16}/> {isEn ? 'Log Reading' : 'سجّل قراءتي'}</button>
          </div>
        </header>

        {searchOpen && <div className="quran-search panel">
          <label><Search size={16}/><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder={isEn ? 'Search by Arabic word or phrase…' : 'ابحث بالكلمة أو جزء منها (بحث إملائي منفصل عن نص المصحف)'}/></label>
          {search.trim().length >= 2 && <p className="muted small">{isEn ? `Search results: ${results.length}${results.length >= 60 ? ' (first 60)' : ''}` : `نتائج البحث: ${toArabicNumber(results.length)}${results.length >= 60 ? ' (أول ٦٠ نتيجة)' : ''}`}</p>}
          <ul>{results.map(result => <li key={`${result.verse.s}:${result.verse.a}`}>
            <button onClick={() => { setSearchOpen(false); goTo(result.verse.s, result.verse.a); }}>
              <strong>{isEn ? `${surahInfo(asset, result.verse.s)?.ename ?? result.surahName} · Ayah ${result.verse.a}` : `${result.surahName} · آية ${toArabicNumber(result.verse.a)}`}</strong>
              <span dir="rtl" lang="ar">{result.body.length > 150 ? `${result.body.slice(0, 150)}…` : result.body}</span>
            </button>
          </li>)}</ul>
          {search.trim().length >= 2 && results.length === 0 && <EmptyNote>{isEn ? 'No matching results.' : 'لا توجد نتائج مطابقة.'}</EmptyNote>}
        </div>}

        {showsBasmala(surahNumber) && basmala && <p className="quran-basmala" dir="rtl" lang="ar">{basmala}</p>}
        <p className="quran-source-note">{isEn ? `Uthmani script from ${asset.source} · Hafs narration. Verse-by-verse view.` : `النص العثماني من ${asset.source} · رواية ${asset.narration}. العرض آية بآية، وليس صورة صفحة مطابقة للمصحف المطبوع.`}</p>

        {readingMode === 'verse' ? <div className="quran-verses">
          {verses.map(verse => {
            const bookmarked = surahBookmarks.some(item => item.ayah === verse.a);
            return <div key={verse.a} id={`ayah-${verse.a}`} className={`quran-verse ${focusAyah === verse.a ? 'focused' : ''}`} data-surah={verse.s} data-ayah={verse.a}>
              <div className="quran-verse-body">
                <QuranVerseText surah={verse.s} ayah={verse.a} text={verse.t}/>
              </div>
              <div className="quran-verse-actions">
                <ReferenceBadge>{isEn ? `${surah.ename || surah.name}: ${verse.a}` : referenceLabel(asset, surahNumber, verse.a)}</ReferenceBadge>
                <button className={`icon-btn ${playingAyah === verse.a ? "active" : ""}`} aria-label={playingAyah === verse.a ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Play Ayah' : 'تشغيل الآية')} onClick={() => playingAyah === verse.a ? stopAyahAudio() : playAyah(verse.a)}>{playingAyah === verse.a ? <Pause size={15}/> : <Play size={15}/>}</button>
                <button className="icon-btn" aria-label={bookmarked ? (isEn ? 'Remove bookmark' : 'إزالة العلامة') : (isEn ? 'Bookmark Ayah' : 'حفظ علامة')} onClick={() => toggleBookmark(verse.a)}>{bookmarked ? <BookmarkCheck size={16}/> : <Bookmark size={16}/>}</button>
                <button className="icon-btn" aria-label={isEn ? 'Copy Ayah' : 'نسخ الآية'} onClick={async () => { await copyText(`${verseBody(verse.t)} (${referenceLabel(asset, surahNumber, verse.a)})`); notify(isEn ? 'Ayah copied with reference.' : 'نُسخت الآية مع مرجعها.'); }}><Copy size={15}/></button>
                <button className="icon-btn" aria-label={isEn ? 'Share Ayah' : 'مشاركة الآية'} onClick={async () => { const result = await shareText(`${verseBody(verse.t)} (${referenceLabel(asset, surahNumber, verse.a)})`); notify(result === 'shared' ? (isEn ? 'Share opened.' : 'فُتحت المشاركة.') : (isEn ? 'Ayah copied for sharing.' : 'نُسخت الآية للمشاركة.')); }}><Share2 size={15}/></button>
                <button className={noteAyah === verse.a ? 'icon-btn active' : 'icon-btn'} aria-label={isEn ? 'Personal note' : 'ملاحظة شخصية'} onClick={() => setNoteAyah(noteAyah === verse.a ? null : verse.a)}><StickyNote size={15}/></button>
                <button className={reflectAyah === verse.a ? 'icon-btn active' : 'icon-btn'} aria-label={isEn ? 'Reflect & apply' : 'تأمل وتطبيق'} onClick={() => { setReflectAyah(reflectAyah === verse.a ? null : verse.a); setReflection(emptyReflection()); }}>{isEn ? 'Reflect' : 'تأمل'}</button>
              </div>
              <div className="quran-content-tabs">
                <button type="button" className={contentAyah === verse.a && contentTab === 'tafsir' ? 'active' : ''} onClick={() => { if (contentAyah === verse.a && contentTab === 'tafsir') setContentAyah(null); else { setContentAyah(verse.a); setContentTab('tafsir'); } }}>{isEn ? 'Tafsir' : 'تفسير'}</button>
                <button type="button" className={contentAyah === verse.a && contentTab === 'translation' ? 'active' : ''} onClick={() => { if (contentAyah === verse.a && contentTab === 'translation') setContentAyah(null); else { setContentAyah(verse.a); setContentTab('translation'); } }}>{isEn ? 'Translation' : 'ترجمة'}</button>
              </div>
              {contentAyah === verse.a && (
                <div className="quran-content-panel">
                  {contentTab === 'translation' && (
                    <label className="quran-content-select">{isEn ? 'Translation' : 'الترجمة'}
                      <select value={translationId} onChange={e => setTranslationId(Number(e.target.value))}>
                        {TRANSLATIONS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </label>
                  )}
                  {contentTab === 'tafsir' && (
                    <label className="quran-content-select">{isEn ? 'Tafsir' : 'التفسير'}
                      <select value={tafsirId} onChange={e => setTafsirId(Number(e.target.value))}>
                        {TAFSIRS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </label>
                  )}
                  {!online && <p className="quran-online-note"><InternetBadge compact/> {isEn ? 'Tafsir and translations load online; previously opened ones stay cached on this device.' : 'التفسير والترجمة يُجلبان عبر الإنترنت؛ ما فتحته سابقًا محفوظ على الجهاز.'}</p>}
                  {contentState.status === 'loading' && <p className="muted small">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>}
                  {contentState.status === 'error' && <p className="muted small" role="alert">{online ? contentState.error : (isEn ? 'Offline and not yet cached on this device.' : 'لا يوجد اتصال، ولم يُحفظ هذا المحتوى على الجهاز بعد.')}</p>}
                  {contentState.status === 'empty' && <p className="muted small">{online ? (isEn ? 'No data available.' : 'لا توجد بيانات متاحة.') : (isEn ? 'Unavailable offline.' : 'غير متاح دون اتصال.')}</p>}
                  {contentState.status === 'success' && <p className="quran-content-text" dir={contentTab === 'translation' ? 'ltr' : 'rtl'}>{contentState.data}</p>}
                </div>
              )}
              {noteAyah === verse.a && <div className="quran-inline-form">
                <textarea aria-label={isEn ? 'Personal note on this Ayah' : 'ملاحظة شخصية على هذه الآية'} value={noteText} onChange={event => setNoteText(event.target.value)} maxLength={4000} placeholder={isEn ? 'Write a private note on this Ayah…' : 'ملاحظة شخصية خاصة بك على هذه الآية…'}/>
                <div><button className="primary" onClick={addNote}><Save size={15}/> {isEn ? 'Save Note' : 'حفظ الملاحظة'}</button><button className="soft-btn" onClick={() => { setNoteAyah(null); setNoteText(''); }}>{isEn ? 'Cancel' : 'إلغاء'}</button></div>
              </div>}
              {reflectAyah === verse.a && <div className="quran-inline-form quran-reflection-form">
                <p className="small muted">{isEn ? 'Private personal reflection, not an official Tafsir. Stays only on your device.' : 'تأمل شخصي خاص، وليس تفسيرًا معتمدًا. لا يُعرض على أحد.'}</p>
                <label>{isEn ? 'What did I learn?' : 'ماذا تعلمت؟'}<textarea value={reflection.learned} onChange={event => setReflection({...reflection, learned: event.target.value})} maxLength={2000}/></label>
                <label>{isEn ? 'What meaning am I reflecting on?' : 'ما المعنى الذي أتأمله؟'}<textarea value={reflection.meaning} onChange={event => setReflection({...reflection, meaning: event.target.value})} maxLength={2000}/></label>
                <label>{isEn ? 'What action will I apply?' : 'ما العمل الذي سأطبقه؟'}<textarea value={reflection.action} onChange={event => setReflection({...reflection, action: event.target.value})} maxLength={2000}/></label>
                <div className="quran-form-row">
                  <label>{isEn ? 'Character trait to improve' : 'الخلق الذي أُحسّنه'}<input value={reflection.trait} onChange={event => setReflection({...reflection, trait: event.target.value})} maxLength={500}/></label>
                  <label>{isEn ? 'Intention to renew' : 'النية التي أُجددها'}<input value={reflection.intention} onChange={event => setReflection({...reflection, intention: event.target.value})} maxLength={500}/></label>
                </div>
                <div><button className="primary" onClick={saveReflection}><Save size={15}/> {isEn ? 'Save Reflection' : 'حفظ التأمل'}</button><button className="soft-btn" onClick={() => setReflectAyah(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button></div>
              </div>}
            </div>;
          })}
        </div> : <p className="quran-continuous-flow" dir="rtl" lang="ar">
          {verses.map(verse => (
            <span key={verse.a} className={`quran-flow-ayah ${playingAyah === verse.a ? 'is-playing' : ''} ${focusAyah === verse.a ? 'focused' : ''}`} id={`ayah-${verse.a}`} data-ayah={verse.a} onClick={() => setFocusAyah(verse.a)}>
              {verseBody(verse.t)} <span className="quran-flow-marker">{verseMarker(verse.t) || `۝${toArabicNumber(verse.a)}`}</span>{' '}
            </span>
          ))}
        </p>}

        <div className="quran-verse-footer">
          <button className="soft-btn" disabled={surahNumber === 1} onClick={() => goTo(surahNumber - 1, 1)}>{isEn ? <ChevronLeft size={16}/> : <ChevronRight size={16}/>} {isEn ? 'Previous Surah' : 'السورة السابقة'}</button>
          <button className="soft-btn" disabled={surahNumber === 114} onClick={() => goTo(surahNumber + 1, 1)}>{isEn ? 'Next Surah' : 'السورة التالية'} {isEn ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}</button>
        </div>
      </section>

      <aside className="quran-side">
        <div className="panel">
          <h3><ListChecks size={18}/> {isEn ? 'Reading & Hifz Passage' : 'مقطع للقراءة والحفظ'}</h3>
          <div className="quran-form-row">
            <label>{isEn ? 'From Ayah' : 'من الآية'}<input type="number" min={1} max={surah.ayahs} value={rangeStart} onChange={event => setRangeStart(Number(event.target.value))}/></label>
            <label>{isEn ? 'To Ayah' : 'إلى الآية'}<input type="number" min={1} max={surah.ayahs} value={rangeEnd} onChange={event => setRangeEnd(Number(event.target.value))}/></label>
          </div>
          <p className="muted small">
            {isEn
              ? `${surah.ename || surah.name}: ${Math.min(rangeStart, rangeEnd)}–${Math.max(rangeStart, rangeEnd)} · ${Math.min(surah.ayahs, Math.abs(rangeEnd - rangeStart) + 1)} Ayahs`
              : `${referenceLabel(asset, surahNumber, Math.min(rangeStart, rangeEnd), Math.max(rangeStart, rangeEnd))} · ${toArabicNumber(Math.min(surah.ayahs, Math.abs(rangeEnd - rangeStart) + 1))} آية`}
          </p>
          <div className="quran-side-actions">
            <button className="soft-btn" onClick={() => recordRange(rangeStart, rangeEnd, isEn ? 'Passage logged in reading history.' : 'سُجّل المقطع في سجل القراءة.')}>{isEn ? 'Save to Log' : 'حفظ في السجل'}</button>
            <button className="soft-btn" onClick={async () => { await copyText(rangeText()); notify(isEn ? 'Passage copied with references.' : 'نُسخ المقطع مع المراجع.'); }}><Copy size={15}/> {isEn ? 'Copy' : 'نسخ'}</button>
            <button className="soft-btn" onClick={async () => { const result = await shareText(rangeText()); notify(result === 'shared' ? (isEn ? 'Share opened.' : 'فُتحت المشاركة.') : (isEn ? 'Passage copied for sharing.' : 'نُسخ المقطع للمشاركة.')); }}><Share2 size={15}/> {isEn ? 'Share' : 'مشاركة'}</button>
          </div>
        </div>

        <div className="panel">
          <h3><Bookmark size={18}/> {isEn ? 'Bookmarks in This Surah' : 'علامات هذه السورة'}</h3>
          {surahBookmarks.length === 0 ? <EmptyNote>{isEn ? 'No bookmarks saved in this Surah yet.' : 'لا توجد علامات محفوظة في هذه السورة.'}</EmptyNote> : <ul className="quran-mini-list">
            {surahBookmarks.map(bookmark => <li key={bookmark.id}>
              <button onClick={() => goTo(bookmark.surah, bookmark.ayah)}>{isEn ? `${bookmark.label} · Ayah ${bookmark.ayah}` : `${bookmark.label} · آية ${toArabicNumber(bookmark.ayah)}`}</button>
              <button className="icon-btn" aria-label={isEn ? 'Delete bookmark' : 'حذف العلامة'} onClick={() => patch({bookmarks: state.bookmarks.filter(item => item.id !== bookmark.id)})}><Trash2 size={14}/></button>
            </li>)}
          </ul>}
        </div>

        <div className="panel">
          <h3><StickyNote size={18}/> {isEn ? 'My Notes on This Surah' : 'ملاحظاتي على هذه السورة'}</h3>
          {surahNotes.length === 0 ? <EmptyNote>{isEn ? 'No notes yet. Tap the note icon next to any Ayah.' : 'لا ملاحظات بعد. اضغط أيقونة الملاحظة عند أي آية.'}</EmptyNote> : <ul className="quran-notes-list">
            {surahNotes.map(note => <li key={note.id}>
              <div><strong>{isEn ? `Ayah ${note.ayahStart}${note.ayahEnd !== note.ayahStart ? `–${note.ayahEnd}` : ''}` : `آية ${toArabicNumber(note.ayahStart)}${note.ayahEnd !== note.ayahStart ? `–${toArabicNumber(note.ayahEnd)}` : ''}`}</strong><p>{note.body}</p><small>{dateKey(new Date(note.updatedAt))}</small></div>
              <button className="icon-btn" aria-label={isEn ? 'Delete note' : 'حذف الملاحظة'} onClick={() => patch({notes: state.notes.filter(item => item.id !== note.id)})}><Trash2 size={14}/></button>
            </li>)}
          </ul>}
        </div>

        <div className="panel quran-state-note">
          <p><strong>{isEn ? 'Last Position:' : 'الموضع الأخير:'}</strong> {isEn ? `${surah.ename || surah.name} · Ayah ${focusAyah}` : `${surah.name} · آية ${toArabicNumber(focusAyah)}`}</p>
          <p className="muted small">حفظ الموضع والقراءة لا يعني حفظ الآيات ولا إتقانها.</p>
          <button className="soft-btn" onClick={() => setNoteAyah(focusAyah)}><Plus size={15}/> ملاحظة على الآية الحالية</button>
        </div>
      </aside>
    </div>
  </div>;
}
