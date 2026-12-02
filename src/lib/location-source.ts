// وصف موحّد لمصدر الموقع ودقته، يُستخدم في شاشتي المساجد والقبلة.
// المستخدم طلب أن يرى على الشاشة من أين جاء الموقع وما دقته:
// «الموقع: GPS · دقة ±٢٠ م» أو «محسوبة من: القاهرة».

export interface LocationSourceInput {
  /** جهاز (GPS) أو مدينة يدوية، أو null لو مفيش موقع بعد. */
  source: 'device' | 'manual' | null;
  /** دقة القراءة بالمتر (من الجهاز فقط). */
  accuracy?: number | null;
  /** اسم المدينة اليدوية. */
  label?: string | null;
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** يحوّل الأرقام اللاتينية إلى عربية-هندية بدون الاعتماد على دعم ICU في البيئة. */
export function toArabicDigits(value: string): string {
  return value.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]);
}

function formatAccuracyMeters(accuracy: number): string {
  if (accuracy < 1000) return `${toArabicDigits(String(Math.round(accuracy)))} م`;
  const km = (accuracy / 1000).toFixed(1).replace(/\.0$/, '').replace('.', '٫');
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
