import {normalizeArabicSearch} from './audio';

export type QuickJump =
  | {kind: 'surah'; surah: number; name: string; page: number}
  | {kind: 'page'; page: number};

interface SurahLite {n: number; name: string}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toLatin = (value: string) => value.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
const core = (value: string) => normalizeArabicSearch(value.replace(/[\u06D6-\u06ED]/g, '')).replace(/^سوره\s+/, '').replace(/^ال/, '');

/**
 * نتائج الانتقال المباشر لنص تاب «بحث»: اسم سورة (بالتشكيل أو بدونه، مع أو بدون «ال»)
 * ← السورة، ورقم ← صفحة أولًا (الافتراضي) ثم «سورة N» كخيار ثانٍ. الصفحات 1..totalPages.
 */
export function resolveQuickJumps(
  surahs: SurahLite[],
  firstPage: (surah: number) => number | undefined,
  query: string,
  totalPages = 604,
  limit = 4,
): QuickJump[] {
  const q = query.trim();
  if (!q) return [];
  const digits = toLatin(q);
  const out: QuickJump[] = [];
  if (/^\d{1,3}$/.test(digits)) {
    const n = Number(digits);
    if (n >= 1 && n <= totalPages) out.push({kind: 'page', page: n});
    const surah = surahs.find(item => item.n === n);
    const page = surah ? firstPage(surah.n) : undefined;
    if (surah && page) out.push({kind: 'surah', surah: surah.n, name: surah.name, page});
    return out;
  }
  const needle = core(q);
  if (needle.length < 2) return [];
  const scored: {rank: number; item: QuickJump}[] = [];
  for (const surah of surahs) {
    const name = core(surah.name);
    const idx = name.indexOf(needle);
    const page = firstPage(surah.n);
    if (idx < 0 || !page) continue;
    scored.push({rank: (name === needle ? 0 : idx === 0 ? 1 : 2) * 1000 + surah.n, item: {kind: 'surah', surah: surah.n, name: surah.name, page}});
  }
  scored.sort((a, b) => a.rank - b.rank);
  return scored.slice(0, limit).map(entry => entry.item);
}
