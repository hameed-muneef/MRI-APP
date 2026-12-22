import {useLayoutEffect, useSyncExternalStore} from 'react';
import {hijriDate, type HijriOffsetDays} from './hijri';
import {resolveHijriOffset, type CoachSettings} from './coach/types';

// مصدر واحد لتعديل الرؤية (moon-sighting offset) الذي يحفظه المستخدم في إعدادات المدرّب الذكي.
// قبل هذا الملف كانت بعض الشاشات تقرأ التعديل وأخرى تتجاهله، فيظهر تاريخان هجريان مختلفان
// لنفس اليوم. الآن: الحالة تُنشر هنا مرة واحدة من App، وكل من يعرض هجريًا يقرأ من هذا المصدر.

let current: HijriOffsetDays = 0;
const listeners = new Set<() => void>();

/** التعديل المنشور الآن (-2..+2). للوحدات التي لا تستخدم React (منسّقات النصوص). */
export function getHijriOffset(): HijriOffsetDays {
  return current;
}

/**
 * ينشر التعديل المحفوظ في الإعدادات. القيمة تُقصّ بنفس clampHijriOffset المستخدم عند الحفظ،
 * فلا يمكن أن يدخل مصدر ثانٍ للقيمة. لا يُبلّغ المشتركين إن لم تتغيّر القيمة.
 */
export function setHijriOffsetSource(settings?: CoachSettings): HijriOffsetDays {
  const next = resolveHijriOffset(settings);
  if (next === current) return current;
  current = next;
  listeners.forEach((listener) => listener());
  return current;
}

export function subscribeHijriOffset(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/** القيمة الحالية كمصدر خارجي لـReact: أي تغيير في الإعدادات يعيد رسم الشاشة. */
export function useHijriOffset(): HijriOffsetDays {
  return useSyncExternalStore(subscribeHijriOffset, getHijriOffset, () => 0 as HijriOffsetDays);
}

/** ينشر التعديل من حالة التطبيق قبل أول رسم مرئي، فلا تظهر لحظة بتاريخ غير معدّل. */
export function useHijriOffsetSync(settings?: CoachSettings): void {
  useLayoutEffect(() => {
    setHijriOffsetSource(settings);
  }, [settings]);
}

/** تاريخ هجري بالتعديل المنشور، للوحدات التي لا تستطيع استخدام hook (منسّقات النصوص). */
export function hijriDateWithOffset(
  date: Date | string | number = new Date(),
  locale: 'ar' | 'en' = 'ar',
): string | undefined {
  return hijriDate(date, locale, current);
}

/** للاختبارات فقط. */
export function resetHijriOffsetForTests(): void {
  current = 0;
  listeners.clear();
}
