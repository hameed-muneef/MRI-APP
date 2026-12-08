// src/coach/encouragement-data.ts
// بيانات التشجيع في مكان واحد: السورة والآية والحالة وسطرنا.
// نص الآية مش مخزّن هنا عن قصد؛ بيتقرأ وقت العرض من ملف القرآن اللي جوه التطبيق
// (public/quran/quran-hafs-uthmani.json عبر loadQuran)، فالمرجع هو المصدر الوحيد.
// الاختبار encouragement.test.ts بيتأكد إن كل مرجع موجود فعلًا في الملف.
export type EncouragementState = 'behind3' | 'longAbsence' | 'afraidRestart' | 'overloaded' | 'general';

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
    id: 'longAbsence-29',
    surah: 29,
    ayahs: [69],
    state: 'longAbsence',
    lineAr: 'الرجوع بعد فترة غياب بداية جديدة مش نهاية، وخد أول خطوة على راحتك.',
    lineEn: 'Coming back after a long gap is a new beginning, not an ending. Take the first step at your own pace.',
  },
  {
    id: 'afraidRestart-39',
    surah: 39,
    ayahs: [53],
    state: 'afraidRestart',
    lineAr: 'اللي فات مش مطلوب منك تعوّضه كله مرة واحدة، ابدأ باللي تقدر عليه النهارده.',
    lineEn: 'You are not asked to make up for everything at once. Start with what you can do today.',
  },
  {
    id: 'overloaded-23',
    surah: 23,
    ayahs: [62],
    state: 'overloaded',
    lineAr: 'خفف الحمل النهارده، وخلي المطلوب أقل من الوقت المتاح.',
    lineEn: 'Lighten today. Keep what is asked smaller than the time you actually have.',
  },
];
