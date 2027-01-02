import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Bookmark, BookmarkCheck, Check, ChevronLeft, ChevronRight, Copy, Eye, EyeOff, GraduationCap, PenLine, Plus, Search, Share2, Trash2} from 'lucide-react';
import type {MemorizationPassage, PassageState, QuranLearningState} from '../../quran/types';
import {applyReview, dateKey, utcStamp} from '../../quran/learning';
import {uid} from '../../id';
import {EmptyNote, copyText, shareText} from './ui';
import '../../hadith-library.css';
import type {HadithAsset, HadithNarration} from '../../hadith/types';
import {formatHadithNumber, loadHadith} from '../../hadith/content';
import {useLocale} from '../../i18n/locale';

type Props = {
  collectionKey: 'bukhari' | 'muslim';
  mode: 'library' | 'memorization';
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  notify: (text: string) => void;
};

const normalizeArabic = (value: string) => value
  .normalize('NFD')
  .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
  .replace(/\u0640/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .trim();

const normalizeLocalizedNumberText = (value: string) => value
  .trim()
  .replace(/[\u0660-\u0669]/g, digit => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) - 0x06f0));

const parseLocalizedNumber = (value: string) => Number(normalizeLocalizedNumberText(value));

const parseHadithNumberQuery = (value: string) => {
  const text = normalizeLocalizedNumberText(value);
  const letterMatch = text.match(/^(\d+)([a-z])$/i);
  if (letterMatch) {
    return Number(letterMatch[1]) + (letterMatch[2].toLowerCase().charCodeAt(0) - 96) / 10;
  }
  return Number(text);
};

const RESULTS_PAGE_SIZE = 20;
const COLLAPSED_CHAPTERS = 8;
const NAV_KEY = 'rabbani-hadith-nav-v1';

type HadithNav = {lastBook?: number; lastNumber?: number; recent: number[]};

function readNav(collection: string): HadithNav {
  try {
    const all = JSON.parse(localStorage.getItem(NAV_KEY) || '{}');
    const n = all?.[collection];
    if (n && Array.isArray(n.recent)) return {lastBook: Number.isFinite(n.lastBook) ? n.lastBook : undefined, lastNumber: Number.isFinite(n.lastNumber) ? n.lastNumber : undefined, recent: n.recent.filter((x: unknown) => Number.isFinite(x)).slice(0, 5)};
  } catch { /* تجاهل */ }
  return {recent: []};
}

function writeNav(collection: string, nav: HadithNav) {
  try {
    const all = JSON.parse(localStorage.getItem(NAV_KEY) || '{}');
    localStorage.setItem(NAV_KEY, JSON.stringify({...all, [collection]: nav}));
  } catch { /* تجاهل */ }
}

const COLLECTION_NAMES: Record<'bukhari' | 'muslim', string> = {
  bukhari: 'صحيح البخاري',
  muslim: 'صحيح مسلم',
};

const COLLECTION_NAMES_EN: Record<'bukhari' | 'muslim', string> = {
  bukhari: 'Sahih al-Bukhari',
  muslim: 'Sahih Muslim',
};

const PASSAGE_STATE_LABELS: Record<PassageState, string> = {
  new: 'جديد',
  learning: 'قيد الحفظ',
  needs_revision: 'يحتاج مراجعة',
  good: 'جيد',
  mastered: 'متقن',
};

const PASSAGE_STATE_LABELS_EN: Record<PassageState, string> = {
  new: 'New',
  learning: 'Memorizing',
  needs_revision: 'Needs Review',
  good: 'Good',
  mastered: 'Mastered',
};

function previewHadithHint(text: string): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= 10) return `${words.slice(0, Math.max(3, Math.floor(words.length / 2))).join(' ')} …`;
  return `${words.slice(0, 10).join(' ')} …`;
}

export default function HadithLibrary({collectionKey, mode, state, onState, notify}: Props) {
  const isEn = useLocale() === 'en';
  const numLocale = isEn ? 'en-US' : 'ar';
  const collectionNames = isEn ? COLLECTION_NAMES_EN : COLLECTION_NAMES;
  const stateLabels = isEn ? PASSAGE_STATE_LABELS_EN : PASSAGE_STATE_LABELS;
  const [activeCollection, setActiveCollection] = useState<'bukhari' | 'muslim'>(collectionKey);
  const effectiveCollection = mode === 'memorization' ? activeCollection : collectionKey;
  const [asset, setAsset] = useState<HadithAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [number, setNumber] = useState('');
  const [book, setBook] = useState('');
  const [selectedBook, setSelectedBook] = useState<number | null>(null);
  const bookGridRef = useRef<HTMLUListElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [narrations, setNarrations] = useState<HadithNarration[]>([]);
  const [visibleCount, setVisibleCount] = useState(RESULTS_PAGE_SIZE);
  const [matchingCount, setMatchingCount] = useState(0);
  const [searched, setSearched] = useState(false);
  const [reflectingId, setReflectingId] = useState<string | number | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState('');
  const [chapterQuery, setChapterQuery] = useState('');
  const [chaptersExpanded, setChaptersExpanded] = useState(false);
  const [nav, setNav] = useState<HadithNav>(() => readNav(effectiveCollection));
  const navRef = useRef(nav);
  navRef.current = nav;
  const pendingScrollRef = useRef<number | null>(null);
  const seenTimerRef = useRef<number | null>(null);
  const [memQuery, setMemQuery] = useState('');
  const [revealModeById, setRevealModeById] = useState<Record<string, 'full' | 'hint' | 'hidden'>>({});

  useEffect(() => {
    setActiveCollection(collectionKey);
  }, [collectionKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setAsset(null);
    setNarrations([]);
    setMatchingCount(0);
    setSearched(false);
    setQuery('');
    setNumber('');
    setBook('');
    setSelectedBook(null);
    setChapterQuery('');
    setChaptersExpanded(false);
    setNav(readNav(effectiveCollection));
    loadHadith(effectiveCollection)
      .then(data => {
        if (!active) return;
        setAsset(data);
        setNarrations(data.hadiths);
        setMatchingCount(data.hadiths.length);
        setVisibleCount(RESULTS_PAGE_SIZE);
        setSearched(false);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : (isEn ? 'Unable to load Hadiths.' : 'تعذر تحميل الأحاديث.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [effectiveCollection, isEn]);

  const patch = (partial: Partial<QuranLearningState>) =>
    onState({...state, ...partial, updatedAt: utcStamp()});

  const toggleBookmark = (item: HadithNarration) => {
    const existing = state.hadithBookmarks.find(b => b.collectionKey === effectiveCollection && b.hadithNumber === item.number_in_collection);
    if (existing) {
      patch({hadithBookmarks: state.hadithBookmarks.filter(b => b.id !== existing.id)});
      notify(isEn ? 'Hadith bookmark removed.' : 'أُزيلت علامة الحديث.');
    } else {
      patch({hadithBookmarks: [{id: uid(), collectionKey: effectiveCollection, hadithNumber: item.number_in_collection, label: '', createdAt: utcStamp()}, ...state.hadithBookmarks]});
      notify(isEn ? 'Hadith bookmarked.' : 'حُفظت علامة الحديث.');
    }
  };

  const toggleMemorizeHadith = (item: HadithNarration, targetCollection: 'bukhari' | 'muslim' = effectiveCollection) => {
    const existing = state.passages.find(p => p.contentType === 'hadith' && p.collectionKey === targetCollection && p.hadithNumber === item.number_in_collection);
    if (existing) {
      patch({passages: state.passages.filter(p => p.id !== existing.id)});
      notify(isEn ? 'Hadith removed from memorization plan.' : 'أُزيل الحديث من قائمة الحفظ.');
      return;
    }
    const stamp = utcStamp();
    const passage: MemorizationPassage = {
      id: uid(),
      contentType: 'hadith',
      collectionKey: targetCollection,
      hadithNumber: item.number_in_collection,
      state: 'learning',
      ease: 2.5,
      intervalDays: 0,
      dueDate: dateKey(new Date()),
      reviewCount: 0,
      lapses: 0,
      createdAt: stamp,
      updatedAt: stamp,
    };
    patch({passages: [passage, ...state.passages]});
    notify(isEn ? 'Hadith added to Sunnah memorization plan.' : 'أُضيف الحديث إلى خطة حفظ السنة.');
  };

  const reviewHadithPassage = (passage: MemorizationPassage, quality: number) => {
    const {passage: updated, event} = applyReview(passage, quality, new Date());
    patch({
      passages: state.passages.map(p => p.id === passage.id ? updated : p),
      revisionEvents: [{id: uid(), ...event}, ...state.revisionEvents],
    });
    notify(quality < 3
      ? (isEn ? 'Review logged — scheduled again for today.' : 'سُجِّلت المراجعة — سيعاد تذكيرك اليوم.')
      : (isEn ? `Well done! Next review in ${updated.intervalDays} ${updated.intervalDays === 1 ? 'day' : 'days'}.` : `أحسنت! المراجعة القادمة بعد ${updated.intervalDays} ${updated.intervalDays === 1 ? 'يوم' : 'أيام'}.`));
  };

  const saveReflection = (item: HadithNarration) => {
    const text = reflectionDraft.trim();
    if (!text) return;
    const stamp = utcStamp();
    patch({reflections: [{
      id: uid(), sourceType: 'hadith', collectionKey: effectiveCollection, hadithNumber: item.number_in_collection,
      learned: '', meaning: '', action: text.slice(0, 2000), trait: '', intention: '', isPrivate: true,
      createdAt: stamp, updatedAt: stamp
    }, ...state.reflections]});
    setReflectingId(null);
    setReflectionDraft('');
    notify(isEn ? 'Private reflection saved.' : 'حُفظ التأمل بشكل خاص.');
  };

  const saveNav = useCallback((next: HadithNav) => {
    navRef.current = next;
    setNav(next);
    writeNav(effectiveCollection, next);
  }, [effectiveCollection]);

  const bookLabel = (bookNum: number | null | undefined) => {
    if (bookNum == null) return '';
    const key = String(bookNum);
    if (bookNum === 0) {
      return isEn
        ? (asset?.sections?.['0'] || asset?.bookTitlesAr?.['0'] || 'Introduction')
        : (asset?.bookTitlesAr?.['0'] || 'المقدمة');
    }
    if (isEn) return asset?.sections?.[key] || asset?.bookTitlesAr?.[key] || `Book ${bookNum}`;
    return asset?.bookTitlesAr?.[key] || asset?.sections?.[key] || `كتاب ${bookNum}`;
  };

  const arabicEditionNumber = (item: HadithNarration) => {
    const value = item.arabicnumber?.trim();
    if (!value) return '';
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric === item.number_in_collection ? '' : value;
  };

  const shareTextFor = (item: HadithNarration) => {
    const bookTitle = bookLabel(item.book);
    const colTitle = isEn ? collectionNames[effectiveCollection] : (asset?.title ?? collectionNames[effectiveCollection]);
    const numberLabel = formatHadithNumber(item.number_in_collection);
    const reference = `${colTitle}${bookTitle ? ` · ${bookTitle}` : ''} · ${isEn ? `Hadith ${numberLabel}` : `حديث ${numberLabel}`}`;
    const edition = arabicEditionNumber(item);
    const lines = [
      item.text_arabic,
      '',
      `— ${reference}`,
    ];
    if (edition) lines.push(`${isEn ? 'Arabic edition no.' : 'رقم الطبعة العربية'}: ${edition}`);
    lines.push(item.narrator
      ? `${isEn ? 'Narrator' : 'الراوي'}: ${item.narrator}`
      : (isEn ? 'Narrator: not available in source' : 'الراوي: غير متوفر في المصدر'));
    lines.push(item.grading_text
      ? `${isEn ? 'Grading' : 'الحكم'}: ${item.grading_text}`
      : (isEn ? 'Grading: not available in source' : 'الحكم: غير متوفر في المصدر'));
    if (item.reference_url) lines.push(`${isEn ? 'Reference link' : 'رابط المرجع'}: ${item.reference_url}`);
    lines.push(isEn
      ? 'Source: fawazahmed0/hadith-api — text/edition rights unverified.'
      : 'المصدر: fawazahmed0/hadith-api — حقوق النص والطبعة غير موثقة.');
    return lines.join('\n');
  };

  const copyHadith = (item: HadithNarration) => {
    copyText(shareTextFor(item)).then(() => notify(isEn ? 'Hadith copied.' : 'نُسخ الحديث.')).catch(() => notify(isEn ? 'Unable to copy.' : 'تعذر النسخ.'));
  };

  const shareHadith = (item: HadithNarration) => {
    shareText(shareTextFor(item)).then(result => notify(result === 'shared' ? (isEn ? 'Shared.' : 'تمت المشاركة.') : (isEn ? 'Hadith copied.' : 'نُسخ الحديث.'))).catch(() => notify(isEn ? 'Unable to share.' : 'تعذرت المشاركة.'));
  };

  const runSearch = (bookOverride?: number | null) => {
    if (!asset) return;
    let list = asset.hadiths;
    const bookFilter = bookOverride !== undefined
      ? bookOverride
      : (book.trim() ? parseLocalizedNumber(book) : null);
    if (bookFilter != null) list = list.filter(h => h.book === bookFilter);
    if (number.trim()) {
      const requestedNumber = parseHadithNumberQuery(number);
      list = Number.isFinite(requestedNumber)
        ? list.filter(h => h.number_in_collection === requestedNumber || (h.arabicnumber != null && Number(h.arabicnumber) === requestedNumber))
        : [];
    }
    if (query.trim()) {
      const q = normalizeArabic(query);
      list = list.filter(h => normalizeArabic(h.text_arabic).includes(q));
    }
    setNarrations(list);
    setMatchingCount(list.length);
    setVisibleCount(RESULTS_PAGE_SIZE);
    setSearched(true);
  };

  /** فتح باب: نفس تصفية البحث بالكتاب، مع تسجيله في «آخر ما قرأت» وتمرير اختياري لحديث بعينه. */
  const openBook = (num: number, scrollToNumber?: number) => {
    if (!asset) return;
    const list = asset.hadiths.filter(h => h.book === num);
    let visible = RESULTS_PAGE_SIZE;
    let jumpToSaved = false;
    if (scrollToNumber != null) {
      const idx = list.findIndex(h => h.number_in_collection === scrollToNumber);
      if (idx >= 0) { visible = Math.max(RESULTS_PAGE_SIZE, idx + 11); pendingScrollRef.current = scrollToNumber; jumpToSaved = true; }
    }
    setQuery('');
    setNumber('');
    setSelectedBook(num);
    setBook(String(num));
    setNarrations(list);
    setMatchingCount(list.length);
    setVisibleCount(visible);
    setSearched(true);
    const prev = navRef.current;
    saveNav({...prev, lastBook: num, recent: [num, ...prev.recent.filter(x => x !== num)].slice(0, 5)});
    window.setTimeout(() => {
      if (jumpToSaved) return;
      resultsRef.current?.scrollIntoView({block: 'start', behavior: 'smooth'});
    }, 100);
  };

  const clearSearch = () => {
    setQuery('');
    setNumber('');
    setBook('');
    setSelectedBook(null);
    setNarrations(asset?.hadiths ?? []);
    setMatchingCount(asset?.hadiths.length ?? 0);
    setVisibleCount(RESULTS_PAGE_SIZE);
    setSearched(false);
  };
  const bookCounts = asset?.hadiths.reduce<Record<number, number>>((counts, hadith) => {
    if (hadith.book != null) counts[hadith.book] = (counts[hadith.book] ?? 0) + 1;
    return counts;
  }, {}) ?? {};

  const chapters = useMemo(() => Object.entries(asset?.sections || {})
    .filter(([k]) => Number(k) > 0 || (Number(k) === 0 && (bookCounts[0] ?? 0) > 0))
    .map(([k, title]) => ({
      num: Number(k),
      title: Number(k) === 0
        ? bookLabel(0)
        : (isEn ? (title || asset?.bookTitlesAr?.[k] || `Book ${k}`) : (asset?.bookTitlesAr?.[k] || title)),
      count: bookCounts[Number(k)] ?? 0,
    }))
    .sort((a, b) => a.num - b.num), [asset, bookCounts, isEn]);
  const chapterByNum = useMemo(() => new Map(chapters.map(c => [c.num, c])), [chapters]);
  const filteredChapters = useMemo(() => {
    const raw = chapterQuery.trim().toLowerCase();
    const q = normalizeArabic(chapterQuery);
    if (!q && !raw) return chapters;
    return chapters.filter(c =>
      normalizeArabic(c.title).includes(q)
      || c.title.toLowerCase().includes(raw)
      || String(c.num) === chapterQuery.trim()
      || String(c.num) === String(parseLocalizedNumber(chapterQuery))
    );
  }, [chapters, chapterQuery]);
  const shownChapters = chapterQuery.trim() || chaptersExpanded ? filteredChapters : filteredChapters.slice(0, COLLAPSED_CHAPTERS);
  const popularChapters = useMemo(() => chapters.slice().sort((a, b) => b.count - a.count || a.num - b.num).slice(0, 6), [chapters]);
  const bookmarkedHere = state.hadithBookmarks.filter(b => b.collectionKey === effectiveCollection).slice(0, 6);
  const selectedIdx = selectedBook != null ? chapters.findIndex(c => c.num === selectedBook) : -1;
  const prevChapter = selectedIdx > 0 ? chapters[selectedIdx - 1] : null;
  const nextChapter = selectedIdx >= 0 && selectedIdx < chapters.length - 1 ? chapters[selectedIdx + 1] : null;
  const lastChapter = nav.lastBook != null ? chapterByNum.get(nav.lastBook) : undefined;

  // يسجّل آخر حديث ظهر في أعلى الشاشة داخل الباب (للمتابعة لاحقًا).
  useEffect(() => {
    if (!asset || selectedBook == null || typeof IntersectionObserver === 'undefined') return;
    const root = resultsRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(entries => {
      const top = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const n = top ? Number((top.target as HTMLElement).dataset.hadith) : NaN;
      if (!Number.isFinite(n)) return;
      if (seenTimerRef.current !== null) window.clearTimeout(seenTimerRef.current);
      seenTimerRef.current = window.setTimeout(() => {
        const prev = navRef.current;
        if (prev.lastNumber === n && prev.lastBook === selectedBook) return;
        saveNav({...prev, lastBook: selectedBook, lastNumber: n});
      }, 1200);
    }, {rootMargin: '-20% 0px -60% 0px'});
    root.querySelectorAll('li[data-hadith]').forEach(el => observer.observe(el));
    return () => { observer.disconnect(); if (seenTimerRef.current !== null) window.clearTimeout(seenTimerRef.current); };
  }, [asset, selectedBook, narrations, visibleCount, saveNav]);

  // بعد فتح باب مع «تابع من حيث توقفت»: مرّر إلى الحديث المسجّل.
  useEffect(() => {
    const n = pendingScrollRef.current;
    if (n == null || selectedBook == null) return;
    const el = resultsRef.current?.querySelector(`li[data-hadith="${n}"]`);
    if (el) { pendingScrollRef.current = null; (el as HTMLElement).scrollIntoView({block: 'start', behavior: 'auto'}); }
  }, [narrations, visibleCount, selectedBook]);

  if (loading) return <section className="panel"><EmptyNote>{isEn ? 'Loading Hadiths…' : 'جارٍ تحميل الأحاديث…'}</EmptyNote></section>;
  if (error) return <section className="panel quran-error" role="alert"><h3>{isEn ? 'Unable to load' : 'تعذر التحميل'}</h3><p>{error}</p></section>;

  return <div className="quran-hadith">
    <div className="quran-section-head">
      <div>
        <span className="eyebrow">{mode === 'library' ? (isEn ? 'Hadith Library' : 'مكتبة الحديث') : (isEn ? 'Sunnah Memorization' : 'حفظ السنة')}</span>
        <p>{mode === 'library' ? (isEn ? 'Search Hadith narrations or numbers, and browse chapters.' : 'ابحث في المتون أو الأرقام، وتصفح أبواب الكتاب.') : (isEn ? 'Choose a Hadith to read, memorize, and review.' : 'اختر حديثًا للقراءة والحفظ والمراجعة.')}</p>
        <div className="quran-hadith-summary" aria-label={isEn ? 'Collection summary' : 'ملخص المجموعة'}>
          <span><strong>{asset?.counts.hadiths.toLocaleString(numLocale)}</strong> {isEn ? 'narrations' : 'متن متاح'}</span>
          <span><strong>{asset?.counts.books.toLocaleString(numLocale)}</strong> {isEn ? 'books' : 'كتابًا'}</span>
          {asset?.counts.omittedEmptyText ? <span><strong>{asset.counts.omittedEmptyText.toLocaleString(numLocale)}</strong> {isEn ? 'entries omitted (empty text)' : 'إدخالًا مستبعدًا لنصها الفارغ'}</span> : null}
        </div>
      </div>
    </div>

    <section className="panel hdl-disclosure" role="note" aria-label={isEn ? 'Source, rights, and metadata notice' : 'إشعار المصدر والحقوق والبيانات'}>
      <h3>{isEn ? 'Source, rights, and metadata notice' : 'إشعار المصدر والحقوق والبيانات'}</h3>
      <p>
        {isEn
          ? 'Arabic texts come from the fawazahmed0/hadith-api repository. Rights to the original texts and the digital edition are not independently verified; the repository’s Unlicense does not by itself establish that every text or edition is covered.'
          : 'النصوص العربية من مستودع fawazahmed0/hadith-api. حقوق النصوص الأصلية والطبعة الرقمية غير موثقة بشكل مستقل، ونشر المستودع برخصة Unlicense لا يثبت بمفرده أن كل نص أو طبعة مغطاة بها.'}
      </p>
      <ul>
        <li>
          {isEn
            ? 'The Arabic source file contains no narrator chains or grading verdicts; narrator and grading fields are therefore shown as unavailable unless present in the source.'
            : 'لا يتضمن ملف المصدر العربي أسانيد الرواة ولا أحكام التخريج؛ لذلك يظهر الراوي والحكم «غير متوفر في المصدر» ما لم يردا في المصدر.'}
        </li>
        <li>
          {isEn
            ? 'Use the linked sunnah.com reference on each narration to verify the text and its sourcing.'
            : 'راجع رابط sunnah.com المرفق بكل حديث للتحقق من النص وتخريجه.'}
        </li>
        {asset?.counts.correctedBooks ? <li>
          {isEn
            ? `${asset.counts.correctedBooks.toLocaleString(numLocale)} book numbers missing in the source were inferred from adjacent narrations and published numbering.`
            : `${asset.counts.correctedBooks.toLocaleString('ar')} حديثًا كان رقم بابها صفرًا في المصدر فاستُكمل من السياق المجاور ومن الترقيم المنشور.`}
        </li> : null}
        {asset?.counts.omittedEmptyText ? <li>
          {isEn
            ? `${asset.counts.omittedEmptyText.toLocaleString(numLocale)} source entries with empty text were omitted and are counted in the summary above.`
            : `${asset.counts.omittedEmptyText.toLocaleString('ar')} إدخالًا من المصدر بنص فارغ لم يُدرج، وهو محسوب في الملخص أعلاه.`}
        </li> : null}
      </ul>
    </section>

    {mode === 'library' && <>
      <section className="panel hdl-search">
        <form className="quran-hadith-search hdl-search-form" onSubmit={event => { event.preventDefault(); runSearch(); }}>
          <div className="hdl-search-row">
            <label className="hdl-search-main"><Search size={15} aria-hidden="true"/><span className="hdl-sr">{isEn ? 'Search Hadith text' : 'بحث في المتن'}</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={isEn ? 'Search Arabic Hadith text (diacritics optional)' : 'ابحث في المتن دون الحاجة إلى التشكيل'} aria-label={isEn ? 'Search Hadith text' : 'بحث في المتن'}/></label>
            <button className="primary" type="submit">{isEn ? 'Search' : 'بحث'}</button>
          </div>
          <details className="hdl-advanced" open={Boolean(book.trim() || number.trim()) || undefined}>
            <summary>{isEn ? 'Advanced Search (Book / Hadith Number)' : 'بحث متقدم (رقم الكتاب / رقم الحديث)'}</summary>
            <div className="hdl-advanced-fields">
              <label>{isEn ? 'Book Number' : 'رقم الكتاب'}<input value={book} onChange={event => { setBook(event.target.value); setSelectedBook(null); }} inputMode="numeric"/></label>
              <label>{isEn ? 'Hadith Number' : 'رقم الحديث'}<input value={number} onChange={event => setNumber(event.target.value)} inputMode="decimal"/></label>
            </div>
          </details>
          {(searched || query || number || book) && <div className="quran-hadith-search-actions"><button className="soft-btn" type="button" onClick={clearSearch}>{isEn ? 'Clear Search' : 'مسح البحث'}</button></div>}
        </form>
      </section>

      {selectedBook == null && !searched && (lastChapter || nav.recent.length > 0 || bookmarkedHere.length > 0) && <section className="panel hdl-quick" aria-label={isEn ? 'Quick access' : 'وصول سريع'}>
        {lastChapter && <button type="button" className="hdl-continue" onClick={() => openBook(lastChapter.num, nav.lastNumber)}>
          <strong>{isEn ? 'Continue where you left off' : 'تابع من حيث توقفت'}</strong>
          <span>{lastChapter.title}{nav.lastNumber != null ? (isEn ? ` · Hadith ${formatHadithNumber(nav.lastNumber)}` : ` · حديث ${formatHadithNumber(nav.lastNumber)}`) : ''}</span>
        </button>}
        {nav.recent.length > 0 && <div className="hdl-chip-group">
          <h4>{isEn ? 'Recently Read' : 'آخر ما قرأت'}</h4>
          <div className="hdl-chips">{nav.recent.map(n => chapterByNum.get(n)).filter((c): c is NonNullable<typeof c> => Boolean(c)).map(c => <button key={c.num} type="button" className="hdl-chip" onClick={() => openBook(c.num)}>{c.title}</button>)}</div>
        </div>}
        {bookmarkedHere.length > 0 && <div className="hdl-chip-group">
          <h4>{isEn ? 'My Bookmarks' : 'علاماتي'}</h4>
          <div className="hdl-chips">{bookmarkedHere.map(b => <button key={b.id} type="button" className="hdl-chip" onClick={() => { setBook(''); setSelectedBook(null); setQuery(''); setNumber(String(b.hadithNumber)); const hit = asset?.hadiths.filter(h => h.number_in_collection === b.hadithNumber) ?? []; setNarrations(hit); setMatchingCount(hit.length); setVisibleCount(RESULTS_PAGE_SIZE); setSearched(true); resultsRef.current?.scrollIntoView({block: 'start', behavior: 'smooth'}); }}>{isEn ? `Hadith ${formatHadithNumber(b.hadithNumber)}` : `حديث ${formatHadithNumber(b.hadithNumber)}`}</button>)}</div>
        </div>}
      </section>}

      {selectedBook == null && <section className="panel hdl-chapters quran-hadith-books">
        <div className="quran-hadith-books-head">
          <div><h3>{isEn ? 'Chapters' : 'أبواب الكتاب'}</h3><span>{isEn ? `${chapters.length} books` : `${chapters.length} كتابًا`}</span></div>
        </div>
        <label className="hdl-chapter-search"><Search size={14} aria-hidden="true"/><input type="search" value={chapterQuery} onChange={event => setChapterQuery(event.target.value)} placeholder={isEn ? 'Search chapters by title or number' : 'ابحث في الأبواب بالاسم أو الرقم'} aria-label={isEn ? 'Search chapters' : 'بحث في الأبواب'}/></label>
        {!chapterQuery.trim() && popularChapters.length > 0 && <div className="hdl-chip-group">
          <h4>{isEn ? 'Most Narrations' : 'الأكثر أحاديثًا'}</h4>
          <div className="hdl-chips">{popularChapters.map(c => <button key={c.num} type="button" className="hdl-chip" onClick={() => openBook(c.num)}>{c.title}<small>{c.count.toLocaleString(numLocale)}</small></button>)}</div>
        </div>}
        <ul className="hdl-chapter-list" ref={bookGridRef}>
          {shownChapters.map(c => <li key={c.num}>
            <button type="button" className="hdl-chapter" onClick={e => { e.currentTarget.blur(); openBook(c.num); }}>
              <strong>{c.num}</strong>
              <span>{c.title}</span>
              <small>{isEn ? `${c.count.toLocaleString(numLocale)} hadiths` : `${c.count.toLocaleString('ar')} حديث`}</small>
            </button>
          </li>)}
          {shownChapters.length === 0 && <li className="hdl-empty">{isEn ? 'No chapter matches this title or number.' : 'لا يوجد باب بهذا الاسم أو الرقم.'}</li>}
        </ul>
        {!chapterQuery.trim() && filteredChapters.length > COLLAPSED_CHAPTERS && <button type="button" className="soft-btn hdl-chapters-toggle" onClick={() => setChaptersExpanded(v => !v)} aria-expanded={chaptersExpanded}>
          {chaptersExpanded ? (isEn ? 'Show Less' : 'عرض أقل') : (isEn ? `Show All Chapters (${filteredChapters.length.toLocaleString(numLocale)})` : `عرض كل الأبواب (${filteredChapters.length.toLocaleString('ar')})`)}
        </button>}
      </section>}

      <section className="panel quran-hadith-results" ref={resultsRef}>
        {selectedBook != null && <div className="hdl-chapter-bar" role="navigation" aria-label={isEn ? 'Chapter navigation' : 'التنقل بين الأبواب'}>
          <button type="button" className="soft-btn hdl-bar-back" onClick={clearSearch}>{isEn ? <ChevronLeft size={15} aria-hidden="true"/> : <ChevronRight size={15} aria-hidden="true"/>} {isEn ? 'Chapters' : 'الأبواب'}</button>
          <div className="hdl-bar-title">
            <strong>{chapterByNum.get(selectedBook)?.title ?? (isEn ? `Book ${selectedBook}` : `كتاب ${selectedBook}`)}</strong>
            <small>{isEn ? `Book ${selectedBook} · ${matchingCount.toLocaleString(numLocale)} hadiths` : `باب ${selectedBook} · ${matchingCount.toLocaleString('ar')} حديث`}</small>
          </div>
          <div className="hdl-bar-steps">
            <button type="button" className="soft-btn" disabled={!prevChapter} onClick={() => prevChapter && openBook(prevChapter.num)} aria-label={prevChapter ? (isEn ? `Previous chapter: ${prevChapter.title}` : `الباب السابق: ${prevChapter.title}`) : (isEn ? 'No previous chapter' : 'لا يوجد باب سابق')}>{isEn ? <ChevronLeft size={16} aria-hidden="true"/> : <ChevronRight size={16} aria-hidden="true"/>}</button>
            <button type="button" className="soft-btn" disabled={!nextChapter} onClick={() => nextChapter && openBook(nextChapter.num)} aria-label={nextChapter ? (isEn ? `Next chapter: ${nextChapter.title}` : `الباب التالي: ${nextChapter.title}`) : (isEn ? 'No next chapter' : 'لا يوجد باب تالٍ')}>{isEn ? <ChevronRight size={16} aria-hidden="true"/> : <ChevronLeft size={16} aria-hidden="true"/>}</button>
          </div>
        </div>}
        <div className="quran-hadith-results-head" aria-live="polite">
          <h3>{searched ? (selectedBook != null ? (isEn ? 'Chapter Hadiths' : 'أحاديث الباب') : (isEn ? 'Search Results' : 'نتائج البحث')) : (isEn ? 'Collection Hadiths' : 'أحاديث الكتاب')}</h3>
          <span>{isEn ? `${matchingCount.toLocaleString(numLocale)} hadiths` : `${matchingCount.toLocaleString('ar')} حديث`}</span>
        </div>
        {narrations.length === 0 && searched ? <EmptyNote>{isEn ? 'No matching results. Try another number or keyword.' : 'لا توجد نتائج مطابقة. جرّب رقمًا أو كلمة أخرى.'}</EmptyNote> : narrations.length === 0 ? <EmptyNote>{isEn ? 'No Hadiths found in this section.' : 'لا توجد أحاديث مطابقة في هذا القسم.'}</EmptyNote> : <ul className="quran-hadith-list">
          {narrations.slice(0, visibleCount).map(item => {
            const bookmarked = state.hadithBookmarks.some(b => b.collectionKey === effectiveCollection && b.hadithNumber === item.number_in_collection);
            const inMemorization = state.passages.some(p => p.contentType === 'hadith' && p.collectionKey === effectiveCollection && p.hadithNumber === item.number_in_collection);
            const edition = arabicEditionNumber(item);
            return <li key={item.id} data-hadith={item.number_in_collection}>
              <header>
                <span className="quran-hadith-number">{isEn ? `Hadith ${formatHadithNumber(item.number_in_collection)}` : `حديث ${formatHadithNumber(item.number_in_collection)}`}</span>
                {item.book != null && selectedBook == null && <span className="quran-hadith-book-name">{bookLabel(item.book)}</span>}
                {edition && <span className="quran-hadith-reference">{isEn ? `Arabic ed. ${edition}` : `رقم الطبعة العربية ${edition}`}</span>}
              </header>
              <p className="quran-hadith-text" dir="rtl" lang="ar" data-no-translate="true">{item.text_arabic}</p>
              {item.narrator && <p className="small muted">{isEn ? 'Narrator:' : 'الراوي:'} {item.narrator}</p>}
              {item.grading_text && <p className="small muted">{isEn ? 'Grade:' : 'الحكم:'} {item.grading_text}</p>}
              {item.reference_url && <p className="small muted hdl-source-link"><a href={item.reference_url} target="_blank" rel="noopener noreferrer">{isEn ? 'Verify on sunnah.com' : 'التحقق على sunnah.com'}</a></p>}
              <div className="quran-hadith-actions hdl-actions" role="group" aria-label={isEn ? 'Hadith actions' : 'إجراءات الحديث'}>
                <button className="soft-btn hdl-icon" type="button" aria-pressed={bookmarked} aria-label={bookmarked ? (isEn ? 'Remove bookmark' : 'إزالة العلامة') : (isEn ? 'Bookmark Hadith' : 'حفظ علامة')} title={bookmarked ? (isEn ? 'Remove bookmark' : 'إزالة العلامة') : (isEn ? 'Bookmark' : 'حفظ علامة')} onClick={() => toggleBookmark(item)}>{bookmarked ? <BookmarkCheck size={17}/> : <Bookmark size={17}/>}</button>
                <button className="soft-btn hdl-icon" type="button" aria-pressed={inMemorization} aria-label={inMemorization ? (isEn ? 'Remove from memorization plan' : 'إزالة من خطة الحفظ') : (isEn ? 'Add to Sunnah memorization' : 'إضافة لحفظ السنة')} title={inMemorization ? (isEn ? 'In memorization plan' : 'في قائمة الحفظ') : (isEn ? 'Add to memorization' : 'إضافة لحفظ السنة')} onClick={() => toggleMemorizeHadith(item)}><GraduationCap size={17}/></button>
                <button className="soft-btn hdl-icon" type="button" aria-label={isEn ? 'Private reflection' : 'تأمل خاص'} title={isEn ? 'Private reflection' : 'تأمل خاص'} aria-expanded={reflectingId === item.id} onClick={() => { setReflectingId(reflectingId === item.id ? null : item.id); setReflectionDraft(''); }}><PenLine size={17}/></button>
                <button className="soft-btn hdl-icon" type="button" aria-label={isEn ? 'Copy Hadith' : 'نسخ الحديث'} title={isEn ? 'Copy' : 'نسخ'} onClick={() => copyHadith(item)}><Copy size={17}/></button>
                <button className="soft-btn hdl-icon" type="button" aria-label={isEn ? 'Share Hadith' : 'مشاركة الحديث'} title={isEn ? 'Share' : 'مشاركة'} onClick={() => shareHadith(item)}><Share2 size={17}/></button>
              </div>
              {reflectingId === item.id && <div className="quran-inline-form">
                <textarea aria-label={isEn ? 'Personal Hadith reflection' : 'تأمل شخصي في الحديث'} value={reflectionDraft} onChange={event => setReflectionDraft(event.target.value)} maxLength={2000} placeholder={isEn ? 'Private personal reflection (What action will you apply?)' : 'تأمل شخصي خاص (ما العمل الذي ستطبقه؟)'}/>
                <div>
                  <button className="primary" type="button" onClick={() => saveReflection(item)}>{isEn ? 'Save Reflection' : 'حفظ التأمل'}</button>
                  <button className="soft-btn" type="button" onClick={() => { setReflectingId(null); setReflectionDraft(''); }}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                </div>
              </div>}
            </li>;
          })}
        </ul>}
        {narrations.length > visibleCount && <button className="soft-btn quran-hadith-more" type="button" onClick={() => setVisibleCount(count => count + RESULTS_PAGE_SIZE)}>
          {isEn ? `Show More (${(narrations.length - visibleCount).toLocaleString(numLocale)} remaining)` : `عرض المزيد (${(narrations.length - visibleCount).toLocaleString('ar')} متبقٍ)`}
        </button>}
      </section>
    </>}

    {mode === 'memorization' && (() => {
      const todayIso = dateKey(new Date());
      const hadithPassages = state.passages
        .filter(p => p.contentType === 'hadith' && p.collectionKey === effectiveCollection && Number.isFinite(p.hadithNumber))
        .slice()
        .sort((a, b) => {
          const aDue = !a.dueDate || a.dueDate <= todayIso ? 0 : 1;
          const bDue = !b.dueDate || b.dueDate <= todayIso ? 0 : 1;
          return aDue - bDue || (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
        });
      const dueCount = hadithPassages.filter(p => !p.dueDate || p.dueDate <= todayIso).length;
      const masteredCount = hadithPassages.filter(p => p.state === 'mastered').length;
      const byNum = new Map((asset?.hadiths ?? []).map(h => [h.number_in_collection, h]));
      const normMemQuery = normalizeArabic(memQuery);
      const parsedNum = memQuery.trim() ? parseHadithNumberQuery(memQuery) : NaN;
      const candidateHadiths = (asset?.hadiths ?? [])
        .filter(h => {
          if (!normMemQuery) return h.text_arabic.length <= 280;
          if (Number.isFinite(parsedNum) && h.number_in_collection === parsedNum) return true;
          return normalizeArabic(h.text_arabic).includes(normMemQuery);
        })
        .slice(0, 12);
      const bookmarkedCandidates = state.hadithBookmarks
        .filter(b => b.collectionKey === effectiveCollection)
        .map(b => byNum.get(b.hadithNumber))
        .filter((h): h is HadithNarration => Boolean(h))
        .slice(0, 6);

      return <>
        <section className="panel hdl-mem-bar">
          <div className="switch-row" role="tablist" aria-label={isEn ? 'Select Hadith collection to memorize' : 'اختر كتاب الحديث للحفظ'}>
            <button type="button" role="tab" aria-selected={effectiveCollection === 'bukhari'} className={effectiveCollection === 'bukhari' ? 'selected' : ''} onClick={() => { setActiveCollection('bukhari'); setMemQuery(''); }}>{collectionNames.bukhari}</button>
            <button type="button" role="tab" aria-selected={effectiveCollection === 'muslim'} className={effectiveCollection === 'muslim' ? 'selected' : ''} onClick={() => { setActiveCollection('muslim'); setMemQuery(''); }}>{collectionNames.muslim}</button>
          </div>
          <div className="hdl-mem-stats" aria-label={isEn ? 'Sunnah memorization summary' : 'ملخص حفظ السنة'}>
            <div><strong>{hadithPassages.length.toLocaleString(numLocale)}</strong><span>{isEn ? 'In Plan' : 'في خطة الحفظ'}</span></div>
            <div><strong>{dueCount.toLocaleString(numLocale)}</strong><span>{isEn ? 'Due for Review' : 'مستحق للمراجعة'}</span></div>
            <div><strong>{masteredCount.toLocaleString(numLocale)}</strong><span>{isEn ? 'Mastered' : 'متقن'}</span></div>
          </div>
        </section>

        <section className="panel hdl-mem-list">
          <div className="quran-hadith-results-head">
            <h3>{isEn ? `My Hadiths for Memorization & Review (${collectionNames[effectiveCollection]})` : `أحاديثي للحفظ والمراجعة (${collectionNames[effectiveCollection]})`}</h3>
            <span>{isEn ? `${hadithPassages.length.toLocaleString(numLocale)} hadiths` : `${hadithPassages.length.toLocaleString('ar')} حديث`}</span>
          </div>
          {hadithPassages.length === 0 ? (
            <EmptyNote>
              {isEn
                ? `No Hadiths added from ${collectionNames[effectiveCollection]} yet. Pick a Hadith below or from the Hadith Library to begin spaced-repetition memorization.`
                : `لم تُضف أحاديث بعد من ${collectionNames[effectiveCollection]}. اختر حديثًا من الأسفل أو من مكتبة الحديث لتبدأ الحفظ والمراجعة المتباعدة.`}
            </EmptyNote>
          ) : (
            <ul className="quran-hadith-list">
              {hadithPassages.map(passage => {
                const item = passage.hadithNumber != null ? byNum.get(passage.hadithNumber) : undefined;
                const isDue = !passage.dueDate || passage.dueDate <= todayIso;
                const viewMode = revealModeById[passage.id] ?? 'full';
                const cycleReveal = () => setRevealModeById(prev => ({
                  ...prev,
                  [passage.id]: viewMode === 'full' ? 'hint' : viewMode === 'hint' ? 'hidden' : 'full',
                }));
                return <li key={passage.id} className="hdl-mem-card">
                  <header>
                    <span className="quran-hadith-number">{isEn ? `Hadith ${formatHadithNumber(passage.hadithNumber ?? 0)}` : `حديث ${formatHadithNumber(passage.hadithNumber ?? 0)}`}</span>
                    <span className="hdl-mem-badge" data-state={passage.state}>{stateLabels[passage.state]}</span>
                    <span className="small muted">{isDue ? (isEn ? 'Due Today' : 'مستحق اليوم') : (isEn ? `Next review: ${passage.dueDate}` : `المراجعة: ${passage.dueDate}`)}</span>
                  </header>
                  {item ? (
                    viewMode === 'hidden' ? (
                      <p className="hdl-mem-masked">{isEn ? 'Text hidden for recall — recite from memory, then tap "Show Text" to check.' : 'المتن مخفي لاختبار استظهارك — حاول تسميعه ثم اضغط «إظهار المتن» للتحقق.'}</p>
                    ) : viewMode === 'hint' ? (
                      <p className="quran-hadith-text" dir="rtl" lang="ar" data-no-translate="true">{previewHadithHint(item.text_arabic)}</p>
                    ) : (
                      <p className="quran-hadith-text" dir="rtl" lang="ar" data-no-translate="true">{item.text_arabic}</p>
                    )
                  ) : (
                    <p className="muted small">{isEn ? `Could not find Hadith #${formatHadithNumber(passage.hadithNumber ?? 0)}.` : `تعذر العثور على متن الحديث رقم ${formatHadithNumber(passage.hadithNumber ?? 0)}.`}</p>
                  )}
                  <div className="hdl-mem-controls">
                    <button type="button" className="soft-btn" onClick={cycleReveal}>
                      {viewMode === 'full' ? <><EyeOff size={15}/> {isEn ? 'Partial Hide' : 'إخفاء جزئي للاختبار'}</> : viewMode === 'hint' ? <><EyeOff size={15}/> {isEn ? 'Hide All' : 'إخفاء كامل'}</> : <><Eye size={15}/> {isEn ? 'Show Text' : 'إظهار المتن'}</>}
                    </button>
                    <button type="button" className="icon-btn danger" aria-label={isEn ? 'Remove from memorization plan' : 'إزالة من خطة الحفظ'} onClick={() => item ? toggleMemorizeHadith(item) : patch({passages: state.passages.filter(p => p.id !== passage.id)})}><Trash2 size={15}/></button>
                  </div>
                  <div className="hdl-mem-review" role="group" aria-label={isEn ? 'Rate recall' : 'تقييم الحفظ'}>
                    <button type="button" className="soft-btn" onClick={() => reviewHadithPassage(passage, 2)}>{isEn ? 'Needs Review' : 'أحتاج مراجعة'}</button>
                    <button type="button" className="soft-btn" onClick={() => reviewHadithPassage(passage, 3)}>{isEn ? 'Hard' : 'تذكرت بصعوبة'}</button>
                    <button type="button" className="soft-btn" onClick={() => reviewHadithPassage(passage, 4)}>{isEn ? 'Good' : 'حفظ جيد'}</button>
                    <button type="button" className="primary" onClick={() => reviewHadithPassage(passage, 5)}><Check size={15}/> {isEn ? 'Solid recall' : 'حفظ متين'}</button>
                  </div>
                  <p className="muted small">{isEn ? 'A hadith only reads as "Mastered" after spaced reviews at 1, 3, 7, 14 and 30 days.' : 'لا يظهر الحديث «متقنًا» إلا بعد مراجعات متباعدة بعد 1 و3 و7 و14 و30 يومًا.'}</p>
                </li>;
              })}
            </ul>
          )}
        </section>

        <section className="panel hdl-mem-picker">
          <h3>{isEn ? 'Add a Hadith to Your Plan' : 'أضف حديثًا إلى خطة الحفظ'}</h3>
          <label className="hdl-chapter-search">
            <Search size={14} aria-hidden="true"/>
            <input type="search" value={memQuery} onChange={e => setMemQuery(e.target.value)} placeholder={isEn ? 'Search by keyword or Hadith number to add' : 'ابحث بكلمة أو رقم حديث لإضافته للحفظ'} aria-label={isEn ? 'Search Hadith to memorize' : 'بحث عن حديث للحفظ'}/>
          </label>
          {!memQuery.trim() && bookmarkedCandidates.length > 0 && <div className="hdl-chip-group">
            <h4>{isEn ? 'From Your Bookmarks' : 'من علاماتك المحفوظة'}</h4>
            <div className="hdl-chips">
              {bookmarkedCandidates.map(h => {
                const added = hadithPassages.some(p => p.hadithNumber === h.number_in_collection);
                return <button key={h.id} type="button" className="hdl-chip" onClick={() => toggleMemorizeHadith(h)}>
                  {added ? <Check size={13}/> : <Plus size={13}/>} {isEn ? `Hadith ${formatHadithNumber(h.number_in_collection)}` : `حديث ${formatHadithNumber(h.number_in_collection)}`}
                </button>;
              })}
            </div>
          </div>}
          <ul className="quran-hadith-list">
            {candidateHadiths.map(h => {
              const added = hadithPassages.some(p => p.hadithNumber === h.number_in_collection);
              return <li key={h.id}>
                <header>
                  <span className="quran-hadith-number">{isEn ? `Hadith ${formatHadithNumber(h.number_in_collection)}` : `حديث ${formatHadithNumber(h.number_in_collection)}`}</span>
                  {h.book != null && <span className="quran-hadith-book-name">{bookLabel(h.book)}</span>}
                </header>
                <p className="quran-hadith-text" dir="rtl" lang="ar" data-no-translate="true">{h.text_arabic}</p>
                <div className="hdl-actions">
                  <button type="button" className={added ? 'soft-btn' : 'primary'} onClick={() => toggleMemorizeHadith(h)}>
                    {added ? <><Check size={15}/> {isEn ? 'In Memorization Plan' : 'مضاف لقائمة الحفظ'}</> : <><Plus size={15}/> {isEn ? 'Add to Plan' : 'إضافة لحفظ السنة'}</>}
                  </button>
                </div>
              </li>;
            })}
            {candidateHadiths.length === 0 && <EmptyNote>{isEn ? 'No matching results found.' : 'لا توجد نتائج مطابقة للبحث.'}</EmptyNote>}
          </ul>
        </section>
      </>;
    })()}
  </div>;
}
