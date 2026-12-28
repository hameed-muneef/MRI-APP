// قائمة صفحات المصحف: تُرسم الصفحات القريبة من موضع القراءة فقط، وكل صفحة خارج
// الشاشة تُستبعد من التخطيط والرسم عبر content-visibility. مستخرجة من MushafPages
// (البند 35) بلا أي تغيير في السلوك.
import type {MutableRefObject} from 'react';
import {Bookmark, BookmarkCheck} from 'lucide-react';
import type {QuranAsset, QuranVerse} from '../../quran/types';
import {showsBasmala, surahInfo, toArabicNumber, verseBody, verseMarker} from '../../quran/content';
import {tokenizeAyahWithGharib, type GharibEntry, type GharibIndex} from '../../quran/gharib';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';

export type PageBlock = {page: number; verses: QuranVerse[]};

export type GharibSelection = {
  verse: QuranVerse;
  token: string;
  word: string;
  meaning: string;
};

type ListProps = {
  asset: QuranAsset;
  pages: PageBlock[];
  surahStarts: Map<number, Set<number>>;
  sajdaKeys: Set<string>;
  basmala: string;
  fontSize: number;
  activeKey: string;
  playingKey: string;
  bookmarkedPages?: ReadonlySet<number>;
  latestBookmarkPage?: number | null;
  bookmarkedAyahKeys?: ReadonlySet<string>;
  latestBookmarkAyahKey?: string | null;
  focusedAyahKey?: string | null;
  onBookmarkRibbonClick?: (page: number) => void;
  onSelect: (verse: QuranVerse) => void;
  gharibIndex?: GharibIndex | null;
  onSelectGharib?: (selection: GharibSelection) => void;
  registerPage: (index: number, el: HTMLDivElement | null) => void;
  rangeStart: number;
  rangeEnd: number;
  offsets: number[];
  totalHeight: number;
  wrapRef: MutableRefObject<HTMLDivElement | null>;
};

// قائمة الصفحات معزولة عن تحديثات التمرير: لا تُعاد إلا عند تغيّر محتوى فعلي،
// وكل صفحة خارج الشاشة تُستبعد من التخطيط والرسم عبر content-visibility.
export const MushafPageList = function MushafPageList({
  asset,
  pages,
  surahStarts,
  sajdaKeys,
  basmala,
  fontSize,
  activeKey,
  playingKey,
  bookmarkedPages,
  latestBookmarkPage,
  bookmarkedAyahKeys,
  latestBookmarkAyahKey,
  focusedAyahKey,
  onBookmarkRibbonClick,
  onSelect,
  gharibIndex,
  onSelectGharib,
  registerPage,
  rangeStart,
  rangeEnd,
  offsets,
  totalHeight,
  wrapRef,
}: ListProps) {
  const isEn = useLocale() === 'en';
  const visible = pages.slice(rangeStart - 1, rangeEnd);
  return <>
  <div className="mf-pages" style={{fontSize: `${fontSize}px`, position: 'relative', height: `${totalHeight}px`}} dir="rtl" ref={wrapRef}>
    {visible.map(block => {
      const starts = surahStarts.get(block.page);
      const pageHasBookmark = Boolean(bookmarkedPages?.has(block.page));
      const pageIsLatest = latestBookmarkPage === block.page;
      return <div key={block.page} className={`mf-page${pageHasBookmark ? ' has-bookmark' : ''}${pageIsLatest ? ' is-latest-bookmark' : ''}`} data-page={block.page} ref={el => registerPage(block.page - 1, el)}
        style={{position: 'absolute', top: `${offsets[block.page - 1] ?? 0}px`, insetInlineStart: 0, insetInlineEnd: 0, marginBottom: 0, contentVisibility: 'visible'}}>
        <div className="mf-page-head" dir={isEn ? 'ltr' : 'rtl'}>
          <span>{isEn ? `Juz ${toLatinDigits(block.verses[0]?.j ?? 1)}` : `الجزء ${toLatinDigits(block.verses[0]?.j ?? 1)}`}</span>
          <span className="mf-page-juz">{isEn ? `Page ${toLatinDigits(block.page)}` : `صفحة ${toArabicNumber(block.page)}`}</span>
          <span className="mf-page-head-end">
            {pageHasBookmark && (
              <button
                type="button"
                className={`mf-page-ribbon${pageIsLatest ? ' is-latest' : ''}`}
                onClick={() => onBookmarkRibbonClick?.(block.page)}
                aria-label={
                  pageIsLatest
                    ? (isEn ? `Latest bookmark on page ${block.page}` : `آخر علامة محفوظة في صفحة ${toArabicNumber(block.page)}`)
                    : (isEn ? `Saved bookmark on page ${block.page}` : `علامة محفوظة في صفحة ${toArabicNumber(block.page)}`)
                }
                title={
                  pageIsLatest
                    ? (isEn ? 'Latest bookmark' : 'آخر علامة')
                    : (isEn ? 'Saved bookmark' : 'علامة محفوظة')
                }
              >
                {pageIsLatest ? <BookmarkCheck size={13} aria-hidden="true"/> : <Bookmark size={13} aria-hidden="true"/>}
                <span>{pageIsLatest ? (isEn ? 'Latest' : 'آخر علامة') : (isEn ? 'Saved' : 'علامة')}</span>
              </button>
            )}
            <span>{isEn ? `Hizb ${toLatinDigits(block.verses[0]?.h ?? 1)}` : `الحزب ${toLatinDigits(block.verses[0]?.h ?? 1)}`}</span>
          </span>
        </div>
        <p className="mf-page-text" dir="rtl" lang="ar" data-no-translate="true">
          {block.verses.map(verse => {
            const key = `${verse.s}:${verse.a}`;
            const startsSurah = Boolean(starts?.has(verse.s) && verse.a === 1);
            const surah = surahInfo(asset, verse.s);
            const body = verseBody(verse.t);
            const verseGharib: ReadonlyMap<number, GharibEntry> | undefined = gharibIndex?.get(key);
            const segments = verseGharib ? tokenizeAyahWithGharib(body, verseGharib) : null;
            const isAyahBookmarked = Boolean(bookmarkedAyahKeys?.has(key));
            const isAyahLatest = latestBookmarkAyahKey === key;
            const isFocused = focusedAyahKey === key;
            return <span key={key}>
              {startsSurah && <span className="mf-surah-band" data-surah-start={verse.s}><span className="mf-surah-band-inner">سُورَةُ {surah?.name ?? ''}</span></span>}
              {startsSurah && showsBasmala(verse.s) && <span className="mf-basmala">{basmala}</span>}
              <span
                role="button"
                tabIndex={0}
                className={`mf-ayah${activeKey === key ? ' active' : ''}${playingKey === key ? ' playing' : ''}${isAyahBookmarked ? ' bookmarked' : ''}${isAyahLatest ? ' bookmarked-latest' : ''}${isFocused ? ' bm-focus' : ''}`}
                data-ayah={key}
                onClick={() => onSelect(verse)}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(verse); } }}
                aria-label={isEn ? `Ayah ${verse.a} of Surah ${surah?.ename || surah?.name || verse.s}` : `الآية ${toArabicNumber(verse.a)} من سورة ${surah?.name ?? verse.s}`}
              >
                {segments ? segments.map((seg, idx) => (
                  seg.gharib ? (
                    <span
                      key={idx}
                      className="mf-gharib"
                      data-gharib-word={seg.gharib.word}
                      onClick={event => {
                        if (!onSelectGharib) return;
                        event.stopPropagation();
                        onSelectGharib({verse, token: seg.text, word: seg.gharib!.word, meaning: seg.gharib!.meaning});
                      }}
                    >
                      {seg.text}
                    </span>
                  ) : (
                    <span key={idx}>{seg.text}</span>
                  )
                )) : body}
                <span className="mf-marker">{verseMarker(verse.t) || `﴿${toArabicNumber(verse.a)}﴾`}</span>
                {isAyahBookmarked && (
                  <span
                    className={`mf-ayah-bm${isAyahLatest ? ' is-latest' : ''}`}
                    aria-hidden="true"
                    title={isAyahLatest ? (isEn ? 'Latest bookmark' : 'آخر علامة') : (isEn ? 'Bookmarked Ayah' : 'آية محفوظة')}
                  >
                    <Bookmark size={12} fill="currentColor"/>
                  </span>
                )}
                {sajdaKeys.has(key) && <span className="mf-sajda" title={isEn ? 'Sajdah (Prostration)' : 'موضع سجدة'}>۩</span>}
              </span>
            </span>;
          })}
        </p>
        <div className="mf-page-foot">{isEn ? toLatinDigits(block.page) : toArabicNumber(block.page)}</div>
      </div>;
    })}
  </div>
  <p className="mf-source">{isEn ? `Uthmani script from ${translateUiPhrase(asset.source) ?? asset.source} · Hafs 'an 'Asim narration.` : `النص العثماني من ${asset.source} · رواية ${asset.narration}. `}</p>
  </>;
};

export default MushafPageList;
