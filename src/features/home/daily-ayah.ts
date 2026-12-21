import data from './daily-ayat.json';

export type DailyAyah = {s: number; a: number; surah: string; ref: string; text: string};

// النصوص مأخوذة من ملف القرآن المعتمد داخل التطبيق عبر scripts/generate-daily-ayat.mjs،
// ولا تُكتب بيد حتى لا يحدث خطأ في النقل.
const ENTRIES = data.entries as DailyAyah[];
export const DAILY_AYAH_COUNT = ENTRIES.length;
export const DAILY_AYAH_SOURCE = data.source;

const DAY_MS = 86_400_000;

/** رقم اليوم في السنة بتقويم محلي ثابت، حتى لا تتغير الآية مع تغيّر المنطقة الزمنية. */
function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((today - start) / DAY_MS);
}

/** آية اليوم: تدور على القائمة بالترتيب، وآية واحدة ثابتة طول اليوم. */
export function dailyAyah(date: Date = new Date()): DailyAyah {
  const index = ((dayOfYear(date) % ENTRIES.length) + ENTRIES.length) % ENTRIES.length;
  return ENTRIES[index];
}
