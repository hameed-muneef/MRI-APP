// ترتيب تشغيل تلاوة المصحف: من موضع المستخدم حتى آخر المصحف.
// دالة خالصة بلا شبكة ولا حالة، لأن الترتيب هو اللي بيحدد «من هنا لآخر القرآن».

/** السور التي ستُشغَّل بالترتيب بدءًا من السورة الحالية. */
export function readerSurahQueue(available: readonly number[], from: number): number[] {
  const start = Math.min(114, Math.max(1, Math.trunc(Number.isFinite(from) ? from : 1)));
  const list = Array.from(new Set((available ?? []).filter(n => Number.isInteger(n) && n >= start && n <= 114))).sort((a, b) => a - b);
  return list.length ? list : [start];
}
