// src/coach/encouragement.ts
// سطور تشجيع بكلامنا، من غير اقتباس ولا نسبة لقول ولا نص قرآني أو حديثي.
// التعديل هنا سطر واحد بس، والاختبار بيتأكد إن مفيش علامات اقتباس ولا نسبة.
export const ENCOURAGEMENT_LINES: readonly string[] = [
  "ما فاتك مش آخر الطريق، والرجوع خطوة واحدة.",
  "اللي بنيته قبل كده لسه موجود، مش بيروح لأنك اتأخرت كام يوم.",
  "مش مطلوب منك تعوّض كل حاجة مرة واحدة، خطوة واحدة بصدق كفاية النهارده.",
  "ابدأ باللي تقدر عليه النهارده، والباقي يتبني عليه.",
  "الرجوع بعد الغياب بداية جديدة، مش نهاية.",
  "خفف الحمل النهارده، وخلي البداية سهلة، والاستمرار هو اللي بيفرق.",
  "كلنا بنمر بفترة ضعف، واللي بيفرق إننا بنرجع.",
  "يوم واحد كفاية تبدأ فيه من جديد، وربنا يبارك في اللي جاي.",
  "مفيش وقت متأخر للرجوع، الطريق لسه مفتوح.",
  "ابدأ بأصغر حاجة عندك، والبدايات الصغيرة بتكبر.",
];

export const ENCOURAGEMENT_WEEK_KEY = 'rabbani-coach-encouragement-week-v1';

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

/** سطر مختلف كل أسبوع، بنفس الترتيب، من غير عشوائية. */
export function pickEncouragementLine(now: Date): string {
  const dayMs = 86400000;
  const monday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - (day - 1));
  const weekIndex = Math.floor(monday.getTime() / (7 * dayMs));
  return ENCOURAGEMENT_LINES[((weekIndex % ENCOURAGEMENT_LINES.length) + ENCOURAGEMENT_LINES.length) % ENCOURAGEMENT_LINES.length];
}
