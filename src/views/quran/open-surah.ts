// src/views/quran/open-surah.ts
// طلب «افتح المصحف على سورة» (زر سورة الكهف في المدرب مثلًا).
// مفتاح مستقل تمامًا عن PENDING_RANGE_KEY بتاع نطاق الحفظ: المصحف بيقرأه مرة واحدة
// ويستهلكه، فما يفضلش نطاق معلّق يظهر في شاشة الحفظ بعدها.
export const OPEN_SURAH_KEY = 'rabbani-quran-open-surah-v1';

export type OpenQuranTarget = {
  setSection: (section: 'mushaf' | 'hifz') => void;
  navigate: (view: 'quran') => void;
};

const isSurahNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 114;

/** يسجّل طلب فتح سورة معيّنة. بيرجع false لو الرقم مش سورة صحيحة. */
export function queueOpenSurah(surah: number): boolean {
  if (!isSurahNumber(surah)) return false;
  try {
    localStorage.setItem(OPEN_SURAH_KEY, JSON.stringify({surah, at: new Date().toISOString()}));
    return true;
  } catch {
    return false;
  }
}

/** يقرأ الطلب من غير ما يستهلكه (آمن يتنادى أكتر من مرة، والاستهلاك في المصحف). */
export function readOpenSurah(): number | null {
  try {
    const raw = localStorage.getItem(OPEN_SURAH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {surah?: unknown};
    return isSurahNumber(parsed?.surah) ? parsed.surah : null;
  } catch {
    return null;
  }
}

/** يشيل الطلب بعد ما المصحف طبّقه. */
export function clearOpenSurah(): void {
  try {
    localStorage.removeItem(OPEN_SURAH_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * فتح صفحة القرآن: سورة معيّنة تفتح المصحف عليها، ومن غير سورة يفتح مصحف الحفظ.
 * مابيكتبش PENDING_RANGE_KEY، فمفيش نطاق حفظ بيتبقى معلّق لشاشة تانية.
 */
export function openQuranAt(surah: number | undefined, target: OpenQuranTarget): void {
  if (surah != null && queueOpenSurah(surah)) {
    target.setSection('mushaf');
  } else {
    target.setSection('hifz');
  }
  target.navigate('quran');
}
