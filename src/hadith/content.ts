import type {HadithAsset} from './types';

const BASE = '/hadith/';

let cache: Record<string, Promise<HadithAsset>> = {};

function normalizeArabicNumber(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return null;
}

/** يحوّل رقم الحديث العشري من المصدر (402.2) إلى صيغة sunnah.com (402b). */
export function formatHadithNumber(value: number): string {
  const text = String(value);
  const match = text.match(/^(\d+)\.(\d+)$/);
  if (!match) return text;
  const fraction = Number(match[2]);
  if (!Number.isInteger(fraction) || fraction < 2 || fraction > 25) return text;
  return `${match[1]}${String.fromCharCode(96 + fraction)}`;
}

export function loadHadith(collection: 'bukhari' | 'muslim'): Promise<HadithAsset> {
  if (!cache[collection]) {
    cache[collection] = fetch(`${BASE}${collection}.json`)
      .then(r => { if (!r.ok) throw new Error('تعذر تحميل الأحاديث.'); return r.json(); })
      .then((a: HadithAsset) => {
        if (!Array.isArray(a.hadiths) || a.hadiths.length < 1000) throw new Error('أصل الأحاديث غير مكتمل.');
        if (!a.sections || typeof a.sections !== 'object' || !a.bookTitlesAr || typeof a.bookTitlesAr !== 'object') {
          throw new Error('فهرس أبواب الأحاديث غير مكتمل.');
        }
        a.hadiths = a.hadiths.map((hadith, index) => {
          const id = String(hadith.id || `${collection}-${hadith.number_in_collection}-${index}`);
          if (!Number.isFinite(hadith.number_in_collection) || hadith.number_in_collection <= 0) {
            throw new Error(`رقم حديث غير صالح: ${id}`);
          }
          if (typeof hadith.text_arabic !== 'string' || !hadith.text_arabic.trim()) {
            throw new Error(`متن حديث فارغ: ${id}`);
          }
          if (typeof hadith.book === 'number' && !Number.isInteger(hadith.book)) {
            throw new Error(`رقم باب غير صالح: ${id}`);
          }
          return {
            ...hadith,
            id,
            arabicnumber: normalizeArabicNumber(hadith.arabicnumber),
            book: typeof hadith.book === 'number' && Number.isFinite(hadith.book) ? hadith.book : null,
            narrator: typeof hadith.narrator === 'string' ? hadith.narrator : '',
            grading_text: typeof hadith.grading_text === 'string' ? hadith.grading_text : '',
            grading_source: typeof hadith.grading_source === 'string' ? hadith.grading_source : '',
            reference_url: typeof hadith.reference_url === 'string' ? hadith.reference_url : undefined,
          };
        });
        a.counts = {
          hadiths: a.hadiths.length,
          books: typeof a.counts?.books === 'number' ? a.counts.books : Object.keys(a.sections || {}).filter(k => Number(k) > 0).length,
          sourceHadiths: typeof a.counts?.sourceHadiths === 'number' ? a.counts.sourceHadiths : a.hadiths.length,
          omittedEmptyText: typeof a.counts?.omittedEmptyText === 'number' ? a.counts.omittedEmptyText : 0,
          correctedBooks: typeof a.counts?.correctedBooks === 'number' ? a.counts.correctedBooks : 0,
        };
        return a;
      })
      .catch(e => { delete cache[collection]; throw e; });
  }
  return cache[collection];
}

export function resetHadithCache(collection?: 'bukhari' | 'muslim') {
  if (collection) delete cache[collection]; else cache = {};
}

export function hadithAudioUrl(): null { return null; }
