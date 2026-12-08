// src/coach/encouragement-data.ts
// بيانات التشجيع في مكان واحد: السورة والآية والحالة وسطرنا.
// نص الآية مش مخزّن هنا عن قصد؛ بيتقرأ وقت العرض من ملف القرآن اللي جوه التطبيق
// (public/quran/quran-hafs-uthmani.json عبر loadQuran)، فالمرجع هو المصدر الوحيد.
// الاختبار encouragement.test.ts بيتأكد إن كل مرجع موجود فعلًا في الملف.
export type EncouragementState = 'behind3' | 'behindWeek' | 'restartFear' | 'loadBigger' | 'general';

export type EncouragementEntry = {
  id: string;
  surah: number;
  ayahs: number[];
  state: EncouragementState;
  lineAr: string;
  lineEn: string;
  /**
   * مصدر سطر الحث للسجل الداخلي فقط (مثل «ابن الجوزي، صيد الخاطر، ص٢١٠»).
   * لا يُعرض على الشاشة إطلاقًا: الكارت بيظهر فيه الجملة وحدها بدون نسبة.
   */
  sourceNote?: string;
};

export const ENCOURAGEMENT_ENTRIES: readonly EncouragementEntry[] = [
  {
    id: 'behind3-94',
    surah: 94,
    ayahs: [5, 6],
    state: 'behind3',
    lineAr: 'غياب كام يوم مش هدّ اللي بنيته، ابدأ النهارده بخطوة صغيرة.',
    lineEn: 'A few missed days did not undo what you built. Start with one small step today.',
  },
  {
    id: 'behindWeek-29',
    surah: 29,
    ayahs: [69],
    state: 'behindWeek',
    lineAr: 'الرجوع بعد فترة غياب بداية جديدة مش نهاية، وخد أول خطوة على راحتك.',
    lineEn: 'Coming back after a long gap is a new beginning, not an ending. Take the first step at your own pace.',
  },
  {
    id: 'restartFear-39',
    surah: 39,
    ayahs: [53],
    state: 'restartFear',
    lineAr: 'اللي فات مش مطلوب منك تعوّضه كله مرة واحدة، ابدأ باللي تقدر عليه النهارده.',
    lineEn: 'You are not asked to make up for everything at once. Start with what you can do today.',
  },
  {
    id: 'loadBigger-23',
    surah: 23,
    ayahs: [62],
    state: 'loadBigger',
    lineAr: 'خفف الحمل النهارده، وخلي المطلوب أقل من الوقت المتاح.',
    lineEn: 'Lighten today. Keep what is asked smaller than the time you actually have.',
  },
];
