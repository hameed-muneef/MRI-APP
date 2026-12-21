// دوال مساعدة لشاشة المصحف، مفصولة عن المكوّن حتى تُختبر وحدها ويبقى الملف أصغر.
// أُخرجت من MushafPages.tsx ضمن البند 35 (تقسيم الملفات الضخمة) بدون أي تغيير في السلوك.

export const AUTO_SCROLL_SPEEDS = [
  {value: 90, label: 'بطيء جدًا'},
  {value: 180, label: 'بطيء'},
  {value: 360, label: 'متوسط'},
  {value: 700, label: 'سريع'},
  {value: 1200, label: 'الأسرع'},
];

export function autoScrollSpeedLabel(speed: number): string {
  let closest = AUTO_SCROLL_SPEEDS[0];
  let bestDiff = Math.abs(speed - closest.value);
  for (let i = 1; i < AUTO_SCROLL_SPEEDS.length; i += 1) {
    const diff = Math.abs(speed - AUTO_SCROLL_SPEEDS[i].value);
    if (diff < bestDiff) {
      closest = AUTO_SCROLL_SPEEDS[i];
      bestDiff = diff;
    }
  }
  return closest.label;
}

/** تحويل قيمة شريط السرعة (40..1400) إلى سرعة تمرير مريحة بالبكسل/ثانية لقراءة المصحف. */
export function autoScrollPxPerSec(speed: number): number {
  const clamped = Math.max(40, Math.min(1400, Number.isFinite(speed) ? speed : 240));
  return Math.max(10, Math.round(clamped * 0.13 + 6));
}

/** الانتقال درجة للأسرع أو للأبطأ بين درجات سرعة التمرير التلقائي. */
export function stepAutoScrollSpeed(current: number, dir: -1 | 1): number {
  let closestIdx = 0;
  let bestDiff = Math.abs(current - AUTO_SCROLL_SPEEDS[0].value);
  for (let i = 1; i < AUTO_SCROLL_SPEEDS.length; i += 1) {
    const diff = Math.abs(current - AUTO_SCROLL_SPEEDS[i].value);
    if (diff < bestDiff) {
      closestIdx = i;
      bestDiff = diff;
    }
  }
  const nextIdx = Math.max(0, Math.min(AUTO_SCROLL_SPEEDS.length - 1, closestIdx + dir));
  return AUTO_SCROLL_SPEEDS[nextIdx].value;
}

/**
 * نص الحقل بعد حذف ملاحظة: المسودة تفضل زي ما هي إلا لو المحذوفة على الآية المفتوحة.
 * معزولة هنا عشان تتغطى باختبار من غير تشغيل الشاشة كلها.
 */
export function noteTextAfterDelete(
  notes: {id: string; surah: number; ayahStart: number; body: string}[],
  removed: {id: string; surah: number; ayahStart: number} | undefined,
  active: {s: number; a: number} | null,
  removedId: string,
): string | null {
  if (!active || !removed) return null;
  if (removed.surah !== active.s || removed.ayahStart !== active.a) return null;
  const left = notes.find(n => n.id !== removedId && n.surah === active.s && n.ayahStart === active.a);
  return left?.body ?? '';
}
