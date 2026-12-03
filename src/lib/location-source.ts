import {toLatinDigits} from './ui-numbers';
// وصف موحّد لمصدر الموقع ودقته، يُستخدم في شاشتي المساجد والقبلة.
// المستخدم طلب أن يرى على الشاشة من أين جاء الموقع وما دقته:
// «الموقع: GPS · دقة ±20 م» أو «محسوبة من: القاهرة».

export interface LocationSourceInput {
  /** جهاز (GPS) أو مدينة يدوية، أو null لو مفيش موقع بعد. */
  source: 'device' | 'manual' | null;
  /** دقة القراءة بالمتر (من الجهاز فقط). */
  accuracy?: number | null;
  /** اسم المدينة اليدوية. */
  label?: string | null;
}


/** يحوّل الأرقام اللاتينية إلى عربية-هندية بدون الاعتماد على دعم ICU في البيئة. */
export function toArabicDigits(value: string): string {
  return toLatinDigits(value);
}

function formatAccuracyMeters(accuracy: number): string {
  if (accuracy < 1000) return `${toArabicDigits(String(Math.round(accuracy)))} م`;
  const km = (accuracy / 1000).toFixed(1).replace(/\.0$/, '');
  return `${toArabicDigits(km)} كم`;
}

/** سطر المصدر والدقة، أو null لو مفيش موقع بعد. */
export function describeLocationSource(input: LocationSourceInput): string | null {
  const { source, accuracy, label } = input;
  if (source === 'manual') {
    const name = (label ?? '').trim();
    return name ? `محسوبة من: ${name}` : 'محسوبة من: مدينة مختارة';
  }
  if (source !== 'device') return null;
  const value = typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null;
  if (value === null) return 'الموقع: GPS';
  return `الموقع: GPS · دقة ±${formatAccuracyMeters(value)}`;
}
