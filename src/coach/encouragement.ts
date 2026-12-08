// src/coach/encouragement.ts
// اختيار بند التشجيع (حسب الحالة أو بالدوران) وقراءة نص الآية من ملف القرآن في التطبيق.
import type {QuranAsset} from '../quran/types';
import {ENCOURAGEMENT_ENTRIES, type EncouragementEntry, type EncouragementState} from './encouragement-data';

export type {EncouragementEntry, EncouragementState};

export type ResolvedEncouragement = {
  state: EncouragementState;
  surah?: number;
  surahNameAr?: string;
  surahNameEn?: string;
  ayahs?: number[];
  /** نص الآية كما هو في ملف القرآن داخل التطبيق، وبيغيب في بنود الحث */
  text?: string;
  lineAr: string;
  lineEn: string;
  /** اسم المؤلف فقط لبنود الحث، بدون اسم الكتاب ولا الصفحة */
  authorAr?: string;
};

/** المؤلفين اللي بيظهر اسمهم تحت سطر الحث؛ الكتاب والصفحة للسجل الداخلي فقط. */
const KNOWN_AUTHORS = ['ابن الجوزي', 'ابن القيم'];

export function authorFromSource(source?: string): string | undefined {
  if (!source) return undefined;
  return KNOWN_AUTHORS.find(author => source.includes(author));
}

export const ENCOURAGEMENT_OPEN_KEY = 'rabbani-coach-encouragement-open-v1';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function ayahLabel(ayahs: number[], isEn: boolean): string {
  const nums = isEn ? ayahs.map(String) : ayahs.map(n => [...String(n)].map(d => ARABIC_DIGITS[Number(d)]).join(''));
  return nums.join('–');
}

/** الحالة اللي بتناسب حجم التأخير، أو null لو مش متأخر ٣ أيام. */
export function latenessState({behindDays, overloaded}: {behindDays: number; overloaded: boolean}): EncouragementState | null {
  if (behindDays < 3) return null;
  if (overloaded) return 'loadBigger';
  if (behindDays >= 30) return 'restartFear';
  if (behindDays >= 7) return 'behindWeek';
  return 'behind3';
}

export function generalPool(): EncouragementEntry[] {
  return ENCOURAGEMENT_ENTRIES.filter(entry => entry.state === 'general');
}

function rotate<T>(items: readonly T[], openCount: number): T {
  const index = ((Math.trunc(openCount) % items.length) + items.length) % items.length;
  return items[index];
}

/** بند التشجيع: حالة مطابقة لو متأخر، وإلا دوران على القائمة العامة بعدد الفتحات. */
export function pickEntry({
  behindDays,
  overloaded,
  openCount,
}: {
  behindDays: number;
  overloaded: boolean;
  openCount: number;
}): EncouragementEntry {
  const state = latenessState({behindDays, overloaded});
  const matched = state ? ENCOURAGEMENT_ENTRIES.filter(entry => entry.state === state) : [];
  const pool = matched.length ? matched : (generalPool().length ? generalPool() : ENCOURAGEMENT_ENTRIES);
  return rotate(pool, openCount);
}

/** نص الآية من ملف القرآن نفسه؛ بيرجع null لو المرجع مش موجود. */
export function resolveEncouragement(entry: EncouragementEntry, asset: QuranAsset): ResolvedEncouragement | null {
  if (!entry.surah || !entry.ayahs) {
    return {
      state: entry.state,
      lineAr: entry.lineAr,
      lineEn: entry.lineEn,
      authorAr: authorFromSource(entry.sourceNote),
    };
  }
  const verses = entry.ayahs.map(ayah => asset.verses.find(v => v.s === entry.surah && v.a === ayah));
  if (verses.some(verse => !verse)) return null;
  const surah = asset.surahs.find(item => item.n === entry.surah);
  return {
    state: entry.state,
    surah: entry.surah,
    surahNameAr: surah?.name ?? `سورة ${entry.surah}`,
    surahNameEn: surah?.ename ?? `Surah ${entry.surah}`,
    ayahs: entry.ayahs,
    text: verses.map(verse => verse!.t).join(' '),
    lineAr: entry.lineAr,
    lineEn: entry.lineEn,
  };
}
