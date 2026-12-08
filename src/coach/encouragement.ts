// src/coach/encouragement.ts
// الآيات هنا منقولة حرفيًا من public/quran/quran-hafs-uthmani.json (الحقل t) عن طريق سكربت،
// مش مكتوبة من الذاكرة. encouragement.test.ts بيقارن كل آية بالملف الأصلي حرف بحرف.
// سطر الحث بكلامنا، من غير نسبة لأي شيخ أو كتاب ومن غير علامات اقتباس. مفيش أي حديث.
export type EncouragementState = 'behind3' | 'longAbsence' | 'afraidRestart' | 'overloaded';

export type Encouragement = {
  state: EncouragementState;
  surah: number;
  surahNameAr: string;
  surahNameEn: string;
  ayahs: number[];
  /** نص الآية كما هو في ملف القرآن جوه التطبيق */
  text: string;
  lineAr: string;
  lineEn: string;
};

export const ENCOURAGEMENTS: readonly Encouragement[] = [
  {
    state: 'behind3',
    surah: 94,
    surahNameAr: "الشرح",
    surahNameEn: "The Consolation",
    ayahs: [5, 6],
    text: "فَإِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرًا ۝٥ إِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرࣰا ۝٦",
    lineAr: "يومين غياب مش هدّوا اللي بنيته، ابدأ النهارده بخطوة صغيرة.",
    lineEn: "A couple of missed days did not undo what you built. Start with one small step today.",
  },
  {
    state: 'longAbsence',
    surah: 29,
    surahNameAr: "العنكبوت",
    surahNameEn: "The Spider",
    ayahs: [69],
    text: "وَٱلَّذِينَ جَٰهَدُواْ فِينَا لَنَهۡدِيَنَّهُمۡ سُبُلَنَاۚ وَإِنَّ ٱللَّهَ لَمَعَ ٱلۡمُحۡسِنِينَ ۝٦٩",
    lineAr: "الرجوع بعد فترة غياب بداية جديدة مش نهاية، وخد أول خطوة على راحتك.",
    lineEn: "Coming back after a long gap is a new beginning, not an ending. Take the first step at your own pace.",
  },
  {
    state: 'afraidRestart',
    surah: 39,
    surahNameAr: "الزمر",
    surahNameEn: "The Groups",
    ayahs: [53],
    text: "۞ قُلۡ يَٰعِبَادِيَ ٱلَّذِينَ أَسۡرَفُواْ عَلَىٰٓ أَنفُسِهِمۡ لَا تَقۡنَطُواْ مِن رَّحۡمَةِ ٱللَّهِۚ إِنَّ ٱللَّهَ يَغۡفِرُ ٱلذُّنُوبَ جَمِيعًاۚ إِنَّهُۥ هُوَ ٱلۡغَفُورُ ٱلرَّحِيمُ ۝٥٣",
    lineAr: "اللي فات مش مطلوب منك تعوّضه كله مرة واحدة، ابدأ باللي تقدر عليه النهارده.",
    lineEn: "You are not asked to make up for everything at once. Start with what you can do today.",
  },
  {
    state: 'overloaded',
    surah: 23,
    surahNameAr: "المؤمنون",
    surahNameEn: "The Believers",
    ayahs: [62],
    text: "وَلَا نُكَلِّفُ نَفۡسًا إِلَّا وُسۡعَهَاۚ وَلَدَيۡنَا كِتَٰبࣱ يَنطِقُ بِٱلۡحَقِّ وَهُمۡ لَا يُظۡلَمُونَ ۝٦٢",
    lineAr: "خفف الحمل النهارده، وخلي المطلوب أقل من الوقت المتاح.",
    lineEn: "Lighten today. Keep what is asked smaller than the time you actually have.",
  },
];

export const ENCOURAGEMENT_WEEK_KEY = 'rabbani-coach-encouragement-week-v1';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function ayahLabel(ayahs: number[], isEn: boolean): string {
  const nums = isEn ? ayahs.map(String) : ayahs.map(n => [...String(n)].map(d => ARABIC_DIGITS[Number(d)]).join(''));
  return nums.join('–');
}

/** مفتاح الأسبوع (ISO week) عشان التشجيع يظهر مرة واحدة في الأسبوع بالكتير. */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** تشجيع بس لما يكون متأخر ٣ أيام أو أكثر، ومرة واحدة في الأسبوع. */
export function shouldShowEncouragement({
  behindDays,
  now,
  lastShownWeek,
}: {
  behindDays: number;
  now: Date;
  lastShownWeek: string | null;
}): boolean {
  if (behindDays < 3) return false;
  return lastShownWeek !== isoWeekKey(now);
}

/** الحالة اللي بتختار الآية: الحمل الزايد أولًا، بعدها طول الغياب. */
export function pickEncouragementState({
  behindDays,
  overloaded,
}: {
  behindDays: number;
  overloaded: boolean;
}): EncouragementState {
  if (overloaded) return 'overloaded';
  if (behindDays >= 30) return 'afraidRestart';
  if (behindDays >= 7) return 'longAbsence';
  return 'behind3';
}

export function pickEncouragement(input: {behindDays: number; overloaded: boolean}): Encouragement {
  const state = pickEncouragementState(input);
  const found = ENCOURAGEMENTS.find(item => item.state === state);
  return found ?? ENCOURAGEMENTS[0];
}
