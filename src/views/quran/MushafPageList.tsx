// قائمة صفحات المصحف: تُرسم الصفحات القريبة من موضع القراءة فقط، وكل صفحة خارج
// الشاشة تُستبعد من التخطيط والرسم عبر content-visibility. مستخرجة من MushafPages
// (البند 35) بلا أي تغيير في السلوك.
import type {MutableRefObject} from 'react';
import type {QuranAsset, QuranVerse} from '../../quran/types';
import {showsBasmala, surahInfo, toArabicNumber, verseBody, verseMarker} from '../../quran/content';
import {toLatinDigits} from '../../lib/ui-numbers';

export type PageBlock = {page: number; verses: QuranVerse[]};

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
  wrapRef: MutableRefObject<HTMLDivElement | null>;
};

// قائمة الصفحات معزولة عن تحديثات التمرير: لا تُعاد إلا عند تغيّر محتوى فعلي،
// وكل صفحة خارج الشاشة تُستبعد من التخطيط والرسم عبر content-visibility.
export const MushafPageList = function MushafPageList({asset, pages, surahStarts, sajdaKeys, basmala, fontSize, activeKey, playingKey, onSelect, registerPage, rangeStart, rangeEnd, offsets, totalHeight, wrapRef}: ListProps) {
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

export default MushafPageList;
