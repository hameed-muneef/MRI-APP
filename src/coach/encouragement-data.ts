// src/coach/encouragement-data.ts
// البيانات جاية من ملف المحتوى src/coach/coach-content.json كما هو (مراجع فقط، بدون نص قرآني).
// نص الآية بيتقرأ وقت العرض من ملف القرآن اللي جوه التطبيق عبر loadQuran، فالمرجع هو المصدر الوحيد.
// بنود الحث بتبقى من غير سورة، و`source` للسجل الداخلي فقط ولا يُعرض على الشاشة.
import rawContent from './coach-content.json';

export type EncouragementState = 'general' | 'behind3' | 'behindWeek' | 'restartFear' | 'loadBigger';

export type EncouragementEntry = {
  id: string;
  state: EncouragementState;
  /** مرجع السورة، وبيغيب في بنود الحث اللي مش آية */
  surah?: number;
  ayahs?: number[];
  lineAr: string;
  lineEn: string;
  /** مصدر بند الحث للسجل الداخلي فقط، ولا يظهر في الواجهة */
  sourceNote?: string;
};

type RawEntry = {
  surahNumber?: number;
  ayahFrom?: number;
  ayahTo?: number;
  surah?: string;
  state: string;
  ar: string;
  en: string;
  source?: string;
};

function toEntry(item: RawEntry, index: number): EncouragementEntry {
  const hasVerse = typeof item.surahNumber === 'number' && typeof item.ayahFrom === 'number';
  const from = item.ayahFrom ?? 0;
  const to = typeof item.ayahTo === 'number' ? item.ayahTo : from;
  const ayahs = hasVerse && to >= from
    ? Array.from({length: to - from + 1}, (_, step) => from + step)
    : undefined;
  return {
    id: `${item.state}-${hasVerse ? item.surahNumber : 'line'}-${index}`,
    state: item.state as EncouragementState,
    surah: hasVerse ? item.surahNumber : undefined,
    ayahs,
    lineAr: item.ar,
    lineEn: item.en,
    sourceNote: item.source,
  };
}

export const ENCOURAGEMENT_ENTRIES: readonly EncouragementEntry[] = (rawContent as RawEntry[]).map(toEntry);
