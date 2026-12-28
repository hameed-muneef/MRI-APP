// تفضيلات قراءة التفسير: حجم الخط محفوظ محليًا فقط على الجهاز.
const KEY = 'rabbani-tafsir-font-v1';

/** أحجام خط التفسير كنسبة مئوية من الحجم الأساسي. */
export const TAFSIR_FONT_PERCENTS = [95, 105, 120, 135] as const;
export const DEFAULT_TAFSIR_FONT_STEP = 1;

export function clampTafsirFontStep(step: number): number {
  if (!Number.isFinite(step)) return DEFAULT_TAFSIR_FONT_STEP;
  return Math.min(TAFSIR_FONT_PERCENTS.length - 1, Math.max(0, Math.round(step)));
}

export function loadTafsirFontStep(): number {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return DEFAULT_TAFSIR_FONT_STEP;
    const parsed = Number(raw);
    return Number.isInteger(parsed) ? clampTafsirFontStep(parsed) : DEFAULT_TAFSIR_FONT_STEP;
  } catch {
    return DEFAULT_TAFSIR_FONT_STEP;
  }
}

export function saveTafsirFontStep(step: number): void {
  try {
    localStorage.setItem(KEY, String(clampTafsirFontStep(step)));
  } catch {
    /* التفضيل محلي اختياري؛ نتجاهل فشل التخزين. */
  }
}
