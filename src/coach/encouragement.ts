// src/coach/encouragement.ts
// اختيار بند التشجيع (حسب الحالة أو بالدوران) وقراءة نص الآية من ملف القرآن في التطبيق.
import type {QuranAsset} from '../quran/types';
import {ENCOURAGEMENT_ENTRIES, type EncouragementEntry, type EncouragementState} from './encouragement-data';

export type {EncouragementEntry, EncouragementState};

export type ResolvedEncouragement = {
  state: EncouragementState;
  surah: number;
  surahNameAr: string;
  surahNameEn: string;
  ayahs: number[];
  /** نص الآية كما هو في ملف القرآن داخل التطبيق */
  text: string;
  lineAr: string;
  lineEn: string;
};

export const ENCOURAGEMENT_OPEN_KEY = 'rabbani-coach-encouragement-open-v1';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function ayahLabel(ayahs: number[], isEn: boolean): string {
  const nums = isEn ? ayahs.map(String) : ayahs.map(n => [...String(n)].map(d => ARABIC_DIGITS[Number(d)]).join(''));
  return nums.join('–');
}

/** الحالة اللي بتناسب حجم التأخير، أو null لو مش متأخر ٣ أيام. */
export function latenessState({behindDays, overloaded}: {behindDays: number; overloaded: boolean}): EncouragementState | null {
  if (behindDays < 3) return null;
  if (overloaded) return 'overloaded';
  if (behindDays >= 30) return 'afraidRestart';
  if (behindDays >= 7) return 'longAbsence';
  return 'behind3';
}

export function generalPool(): EncouragementEntry[] {
  return ENCOURAGEMENT_ENTRIES.filter(entry => entry.state === 'general');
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
  if (state) {
    const matched = ENCOURAGEMENT_ENTRIES.find(entry => entry.state === state);
    if (matched) return matched;
  }
  const pool = generalPool();
  const source = pool.length ? pool : ENCOURAGEMENT_ENTRIES;
  const index = ((Math.trunc(openCount) % source.length) + source.length) % source.length;
  return source[index];
}

/** نص الآية من ملف القرآن نفسه؛ بيرجع null لو المرجع مش موجود. */
export function resolveEncouragement(entry: EncouragementEntry, asset: QuranAsset): ResolvedEncouragement | null {
  const verses = entry.ayahs.map(ayah => asset.verses.find(v => v.s === entry.surah && v.a === ayah));
  if (verses.some(v => !v)) return null;
  const surah = asset.surahs.find(s => s.n === entry.surah);
  return {
    state: entry.state,
    surah: entry.surah,
    surahNameAr: surah?.name ?? `سورة ${entry.surah}`,
    surahNameEn: surah?.ename ?? `Surah ${entry.surah}`,
    ayahs: entry.ayahs,
    text: verses.map(v => v!.t).join(' '),
    lineAr: entry.lineAr,
    lineEn: entry.lineEn,
  };
}
