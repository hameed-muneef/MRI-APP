import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Copy, ExternalLink, PenLine, Search, Share2, ShieldAlert} from 'lucide-react';
import type {QuranLearningState} from '../../quran/types';
import {utcStamp} from '../../quran/learning';
import {uid} from '../../id';
import {EmptyNote, copyText, shareText} from './ui';
import '../../hadith-library.css';
import type {HadithAsset, HadithNarration} from '../../hadith/types';
import {loadHadith} from '../../hadith/content';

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

const parseLocalizedNumber = (value: string) => Number(value
  .trim()
  .replace(/[\u0660-\u0669]/g, digit => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) - 0x06f0)));

const RESULTS_PAGE_SIZE = 20;
const LONG_HADITH_CHARS = 420;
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

export default function HadithLibrary({collectionKey, mode, state, onState, notify}: Props) {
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [nav, setNav] = useState<HadithNav>(() => readNav(collectionKey));
  const navRef = useRef(nav);
  navRef.current = nav;
  const pendingScrollRef = useRef<number | null>(null);
  const seenTimerRef = useRef<number | null>(null);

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
    setExpandedIds(new Set());
    setNav(readNav(collectionKey));
    loadHadith(collectionKey)
      .then(data => {
        if (!active) return;
        setAsset(data);
        setNarrations(data.hadiths);
        setMatchingCount(data.hadiths.length);
        setVisibleCount(RESULTS_PAGE_SIZE);
        setSearched(false);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'تعذر تحميل الأحاديث.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [collectionKey]);

  const patch = (partial: Partial<QuranLearningState>) =>
    onState({...state, ...partial, updatedAt: utcStamp()});

  const toggleBookmark = (item: HadithNarration) => {
    const existing = state.hadithBookmarks.find(b => b.collectionKey === collectionKey && b.hadithNumber === item.number_in_collection);
    if (existing) {
      patch({hadithBookmarks: state.hadithBookmarks.filter(b => b.id !== existing.id)});
      notify('أُزيلت علامة الحديث.');
    } else {
      patch({hadithBookmarks: [{id: uid(), collectionKey, hadithNumber: item.number_in_collection, label: '', createdAt: utcStamp()}, ...state.hadithBookmarks]});
      notify('حُفظت علامة الحديث.');
    }
  };

  const saveReflection = (item: HadithNarration) => {
    const text = reflectionDraft.trim();
    if (!text) return;
    const stamp = utcStamp();
    patch({reflections: [{
      id: uid(), sourceType: 'hadith', collectionKey, hadithNumber: item.number_in_collection,
      learned: '', meaning: '', action: text.slice(0, 2000), trait: '', intention: '', isPrivate: true,
      createdAt: stamp, updatedAt: stamp
    }, ...state.reflections]});
    setReflectingId(null);
    setReflectionDraft('');
    notify('حُفظ التأمل بشكل خاص.');
  };

  const saveNav = useCallback((next: HadithNav) => {
    navRef.current = next;
    setNav(next);
    writeNav(collectionKey, next);
  }, [collectionKey]);

  const copyHadith = (item: HadithNarration) => {
    const bookTitle = item.book != null ? asset?.bookTitlesAr?.[String(item.book)] : '';
    const text = `${item.text_arabic}\n\n— ${asset?.title ?? ''}${bookTitle ? ` · ${bookTitle}` : ''} · حديث ${item.number_in_collection}`;
    copyText(text).then(() => notify('نُسخ الحديث.')).catch(() => notify('تعذر النسخ.'));
  };

  const shareHadith = (item: HadithNarration) => {
    const bookTitle = item.book != null ? asset?.bookTitlesAr?.[String(item.book)] : '';
    const text = `${item.text_arabic}\n\n— ${asset?.title ?? ''}${bookTitle ? ` · ${bookTitle}` : ''} · حديث ${item.number_in_collection}`;
    shareText(text).then(result => notify(result === 'shared' ? 'تمت المشاركة.' : 'نُسخ الحديث.')).catch(() => notify('تعذرت المشاركة.'));
  };

  const toggleExpanded = (id: string) => setExpandedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const runSearch = (bookOverride?: number | null) => {
    if (!asset) return;
    let list = asset.hadiths;
    const bookFilter = bookOverride !== undefined
      ? bookOverride
      : (book.trim() ? parseLocalizedNumber(book) : null);
    if (bookFilter != null) list = list.filter(h => h.book === bookFilter);
    if (number.trim()) {
      const requestedNumber = parseLocalizedNumber(number);
      list = Number.isFinite(requestedNumber)
        ? list.filter(h => h.number_in_collection === requestedNumber || h.arabicnumber === requestedNumber)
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
    .filter(([k]) => Number(k) > 0)
    .map(([k, title]) => ({num: Number(k), title: asset?.bookTitlesAr?.[k] || title, count: bookCounts[Number(k)] ?? 0}))
    .sort((a, b) => a.num - b.num), [asset, bookCounts]);
  const chapterByNum = useMemo(() => new Map(chapters.map(c => [c.num, c])), [chapters]);
  const filteredChapters = useMemo(() => {
    const q = normalizeArabic(chapterQuery);
    if (!q) return chapters;
    return chapters.filter(c => normalizeArabic(c.title).includes(q) || String(c.num) === chapterQuery.trim() || String(c.num) === String(parseLocalizedNumber(chapterQuery)));
  }, [chapters, chapterQuery]);
  const shownChapters = chapterQuery.trim() || chaptersExpanded ? filteredChapters : filteredChapters.slice(0, COLLAPSED_CHAPTERS);
  const popularChapters = useMemo(() => chapters.slice().sort((a, b) => b.count - a.count || a.num - b.num).slice(0, 6), [chapters]);
  const bookmarkedHere = state.hadithBookmarks.filter(b => b.collectionKey === collectionKey).slice(0, 6);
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

  if (loading) return <section className="panel"><EmptyNote>جارٍ تحميل الأحاديث…</EmptyNote></section>;
  if (error) return <section className="panel quran-error" role="alert"><h3>تعذر التحميل</h3><p>{error}</p></section>;

  return <div className="quran-hadith">
    <div className="quran-section-head">
      <div>
        <span className="eyebrow">{mode === 'library' ? 'مكتبة الحديث' : 'حفظ السنة'}</span>
        <p>{mode === 'library' ? 'ابحث في المتون أو الأرقام، وتصفح أبواب الكتاب.' : 'اختر حديثًا للقراءة والحفظ والمراجعة.'}</p>
        <div className="quran-hadith-summary" aria-label="ملخص المجموعة">
          <span><strong>{asset?.counts.hadiths.toLocaleString('ar')}</strong> متن متاح</span>
          <span><strong>{asset?.counts.books.toLocaleString('ar')}</strong> كتابًا</span>
        </div>
      </div>
    </div>

    {mode === 'library' && <>
      <section className="panel hdl-search">
        <form className="quran-hadith-search hdl-search-form" onSubmit={event => { event.preventDefault(); runSearch(); }}>
          <div className="hdl-search-row">
            <label className="hdl-search-main"><Search size={15} aria-hidden="true"/><span className="hdl-sr">بحث في المتن</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="ابحث في المتن دون الحاجة إلى التشكيل" aria-label="بحث في المتن"/></label>
            <button className="primary" type="submit">بحث</button>
          </div>
          <details className="hdl-advanced" open={Boolean(book.trim() || number.trim()) || undefined}>
            <summary>بحث متقدم (رقم الكتاب / رقم الحديث)</summary>
            <div className="hdl-advanced-fields">
              <label>رقم الكتاب<input value={book} onChange={event => { setBook(event.target.value); setSelectedBook(null); }} inputMode="numeric"/></label>
              <label>رقم الحديث<input value={number} onChange={event => setNumber(event.target.value)} inputMode="decimal"/></label>
            </div>
          </details>
          {(searched || query || number || book) && <div className="quran-hadith-search-actions"><button className="soft-btn" type="button" onClick={clearSearch}>مسح البحث</button></div>}
        </form>
      </section>

      {selectedBook == null && !searched && (lastChapter || nav.recent.length > 0 || bookmarkedHere.length > 0) && <section className="panel hdl-quick" aria-label="وصول سريع">
        {lastChapter && <button type="button" className="hdl-continue" onClick={() => openBook(lastChapter.num, nav.lastNumber)}>
          <strong>تابع من حيث توقفت</strong>
          <span>{lastChapter.title}{nav.lastNumber != null ? ` · حديث ${nav.lastNumber}` : ''}</span>
        </button>}
        {nav.recent.length > 0 && <div className="hdl-chip-group">
          <h4>آخر ما قرأت</h4>
          <div className="hdl-chips">{nav.recent.map(n => chapterByNum.get(n)).filter((c): c is NonNullable<typeof c> => Boolean(c)).map(c => <button key={c.num} type="button" className="hdl-chip" onClick={() => openBook(c.num)}>{c.title}</button>)}</div>
        </div>}
        {bookmarkedHere.length > 0 && <div className="hdl-chip-group">
          <h4>علاماتي</h4>
          <div className="hdl-chips">{bookmarkedHere.map(b => <button key={b.id} type="button" className="hdl-chip" onClick={() => { setBook(''); setSelectedBook(null); setQuery(''); setNumber(String(b.hadithNumber)); const hit = asset?.hadiths.filter(h => h.number_in_collection === b.hadithNumber) ?? []; setNarrations(hit); setMatchingCount(hit.length); setVisibleCount(RESULTS_PAGE_SIZE); setSearched(true); resultsRef.current?.scrollIntoView({block: 'start', behavior: 'smooth'}); }}>حديث {b.hadithNumber}</button>)}</div>
        </div>}
      </section>}

      {selectedBook == null && <section className="panel hdl-chapters quran-hadith-books">
        <div className="quran-hadith-books-head">
          <div><h3>أبواب الكتاب</h3><span>{chapters.length} كتابًا</span></div>
        </div>
        <label className="hdl-chapter-search"><Search size={14} aria-hidden="true"/><input value={chapterQuery} onChange={event => setChapterQuery(event.target.value)} placeholder="ابحث في الأبواب بالاسم أو الرقم" aria-label="بحث في الأبواب"/></label>
        {!chapterQuery.trim() && popularChapters.length > 0 && <div className="hdl-chip-group">
          <h4>الأكثر أحاديثًا</h4>
          <div className="hdl-chips">{popularChapters.map(c => <button key={c.num} type="button" className="hdl-chip" onClick={() => openBook(c.num)}>{c.title}<small>{c.count.toLocaleString('ar')}</small></button>)}</div>
        </div>}
        <ul className="hdl-chapter-list" ref={bookGridRef}>
          {shownChapters.map(c => <li key={c.num}>
            <button type="button" className="hdl-chapter" onClick={e => { e.currentTarget.blur(); openBook(c.num); }}>
              <strong>{c.num}</strong>
              <span>{c.title}</span>
              <small>{c.count.toLocaleString('ar')} حديث</small>
            </button>
          </li>)}
          {shownChapters.length === 0 && <li className="hdl-empty">لا يوجد باب بهذا الاسم أو الرقم.</li>}
        </ul>
        {!chapterQuery.trim() && filteredChapters.length > COLLAPSED_CHAPTERS && <button type="button" className="soft-btn hdl-chapters-toggle" onClick={() => setChaptersExpanded(v => !v)} aria-expanded={chaptersExpanded}>
          {chaptersExpanded ? 'عرض أقل' : `عرض كل الأبواب (${filteredChapters.length.toLocaleString('ar')})`}
        </button>}
      </section>}

      <section className="panel quran-hadith-results" ref={resultsRef}>
        {selectedBook != null && <div className="hdl-chapter-bar" role="navigation" aria-label="التنقل بين الأبواب">
          <button type="button" className="soft-btn hdl-bar-back" onClick={clearSearch}><ChevronRight size={15} aria-hidden="true"/> الأبواب</button>
          <div className="hdl-bar-title"><strong>{chapterByNum.get(selectedBook)?.title ?? `كتاب ${selectedBook}`}</strong><small>باب {selectedBook} · {matchingCount.toLocaleString('ar')} حديث</small></div>
          <div className="hdl-bar-steps">
            <button type="button" className="soft-btn" disabled={!prevChapter} onClick={() => prevChapter && openBook(prevChapter.num)} aria-label={prevChapter ? `الباب السابق: ${prevChapter.title}` : 'لا يوجد باب سابق'}><ChevronRight size={16} aria-hidden="true"/></button>
            <button type="button" className="soft-btn" disabled={!nextChapter} onClick={() => nextChapter && openBook(nextChapter.num)} aria-label={nextChapter ? `الباب التالي: ${nextChapter.title}` : 'لا يوجد باب تالٍ'}><ChevronLeft size={16} aria-hidden="true"/></button>
          </div>
        </div>}
        <div className="quran-hadith-results-head" aria-live="polite">
          <h3>{searched ? (selectedBook != null ? 'أحاديث الباب' : 'نتائج البحث') : 'أحاديث الكتاب'}</h3>
          <span>{matchingCount.toLocaleString('ar')} حديث</span>
        </div>
        {narrations.length === 0 && searched ? <EmptyNote>لا توجد نتائج مطابقة. جرّب رقمًا أو كلمة أخرى.</EmptyNote> : narrations.length === 0 ? <EmptyNote>لا توجد أحاديث مطابقة في هذا القسم.</EmptyNote> : <ul className="quran-hadith-list">
          {narrations.slice(0, visibleCount).map(item => {
            const bookmarked = state.hadithBookmarks.some(b => b.collectionKey === collectionKey && b.hadithNumber === item.number_in_collection);
            const isLong = item.text_arabic.length > LONG_HADITH_CHARS;
            const expanded = expandedIds.has(item.id);
            return <li key={item.id} data-hadith={item.number_in_collection}>
              <header>
                <span className="quran-hadith-number">حديث {item.number_in_collection}</span>
                {item.book != null && selectedBook == null && <span className="quran-hadith-book-name">{asset?.bookTitlesAr?.[String(item.book)] || `كتاب ${item.book}`}</span>}
                {item.arabicnumber !== item.number_in_collection && <span className="quran-hadith-reference">المرجع {item.arabicnumber}</span>}
              </header>
              <p className={`quran-hadith-text${isLong && !expanded ? ' hdl-clamped' : ''}`} dir="rtl" lang="ar">{item.text_arabic}</p>
              {isLong && <button type="button" className="hdl-more" aria-expanded={expanded} onClick={() => toggleExpanded(item.id)}>{expanded ? 'عرض أقل' : 'اقرأ المزيد'}</button>}
              {item.grading_text && <p className="small muted">الحكم: {item.grading_text}</p>}
              <div className="quran-hadith-actions hdl-actions" role="group" aria-label="إجراءات الحديث">
                <button className="soft-btn hdl-icon" type="button" aria-pressed={bookmarked} aria-label={bookmarked ? 'إزالة العلامة' : 'حفظ علامة'} title={bookmarked ? 'إزالة العلامة' : 'حفظ علامة'} onClick={() => toggleBookmark(item)}>{bookmarked ? <BookmarkCheck size={17}/> : <Bookmark size={17}/>}</button>
                <button className="soft-btn hdl-icon" type="button" aria-label="تأمل خاص" title="تأمل خاص" aria-expanded={reflectingId === item.id} onClick={() => { setReflectingId(reflectingId === item.id ? null : item.id); setReflectionDraft(''); }}><PenLine size={17}/></button>
                <button className="soft-btn hdl-icon" type="button" aria-label="نسخ الحديث" title="نسخ" onClick={() => copyHadith(item)}><Copy size={17}/></button>
                <button className="soft-btn hdl-icon" type="button" aria-label="مشاركة الحديث" title="مشاركة" onClick={() => shareHadith(item)}><Share2 size={17}/></button>
                {item.reference_url && <a className="soft-btn hdl-icon" href={item.reference_url} target="_blank" rel="noopener noreferrer" aria-label="المصدر على sunnah.com" title="المصدر"><ExternalLink size={17}/></a>}
              </div>
              {reflectingId === item.id && <div className="quran-inline-form">
                <textarea aria-label="تأمل شخصي في الحديث" value={reflectionDraft} onChange={event => setReflectionDraft(event.target.value)} maxLength={2000} placeholder="تأمل شخصي خاص (ما العمل الذي ستطبقه؟)"/>
                <div>
                  <button className="primary" type="button" onClick={() => saveReflection(item)}>حفظ التأمل</button>
                  <button className="soft-btn" type="button" onClick={() => { setReflectingId(null); setReflectionDraft(''); }}>إلغاء</button>
                </div>
              </div>}
            </li>;
          })}
        </ul>}
        {narrations.length > visibleCount && <button className="soft-btn quran-hadith-more" type="button" onClick={() => setVisibleCount(count => count + RESULTS_PAGE_SIZE)}>
          عرض المزيد ({(narrations.length - visibleCount).toLocaleString('ar')} متبقٍ)
        </button>}
      </section>
    </>}

    {mode === 'memorization' && <section className="panel quran-blocked" role="status">
      <ShieldAlert size={24}/>
      <div>
        <strong>حفظ السنة متاح لهذه النسخة التجريبية.</strong>
        <p>يمكن إضافة أحاديث إلى خطة حفظ واختبار الإخفاء والإكمال والمراجعة. النص عربي فقط (لا ترجمة).</p>
      </div>
    </section>}
  </div>;
}
