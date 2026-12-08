// مخزن الحفظ الجديد `hifz-v2`: نموذج واحد للخطة والمقطع والجلسة والمحاولة والتقييم والسجل.
// محلي بالكامل على الجهاز. لا يقرأ ولا يكتب في `rabbani-v1` ولا `rabbani-mastery-v1`
// ولا `rabbani-bilquran-plan-v1`؛ الترحيل يقرأ الثلاثة فقط ولا يعدّل فيها شيئًا.
// التقدم مشتق عند القراءة (progress.ts) ولا يُخزَّن كحقيقة.

export const HIFZ_V2_SCHEMA_VERSION = 1;
export const HIFZ_V2_STORAGE_KEY = 'rabbani-hifz-v2';
export const HIFZ_V2_QUARANTINE_KEY = `${HIFZ_V2_STORAGE_KEY}:quarantine`;
export const HIFZ_V2_CHANGED_EVENT = 'rabbani-hifz-v2-changed';
/** مفتاح إرجاع: لا شيء يقرأ المخزن الجديد إلا بتشغيله صريحًا. */
export const HIFZ_MODEL_FLAG_KEY = 'rabbani-hifz-model-v1';

/**
 * سقوف التقليم من أول يوم حتى لا يتضخم المخزن بلا حد.
 * تُقلَّم الجلسات والتقييمات والسجلات الأقدم أولًا، وتبقى الخطط والمقاطع ومجاميع التقليم.
 */
export const HIFZ_V2_LIMITS = {sessions: 3000, ratings: 3000, records: 4000} as const;

export type VerseRange = {surah: number; ayahStart: number; ayahEnd: number};
export type HifzSource = 'legacy' | 'mastery' | 'bilquran';
export type HifzPlanStatus = 'active' | 'paused' | 'completed' | 'archived';
export type HifzPortionState = 'new' | 'learning' | 'needs_reinforcement' | 'mastered';
export type HifzRatingLabel = 'not_mastered' | 'needs_reinforcement' | 'good' | 'mastered';
export type HifzRecordKind = 'session' | 'review' | 'rating';
export type HifzSessionPurpose = 'new' | 'revision';
export type HifzSessionEnd = 'completed' | 'abandoned' | 'interrupted';

export type HifzPlan = {
  id: string;
  source: HifzSource;
  sourceId: string;
  title: string;
  status: HifzPlanStatus;
  /** نطاق الخطة إن كان معروفًا؛ قد يكون فارغًا لخطة قديمة تمتد بين سور. */
  ranges: VerseRange[];
  dailyTargetVerses?: number;
  weekdays?: number[];
  timezone?: string;
  createdAt: string;
  updatedAt: string;
};

export type HifzPortion = {
  id: string;
  planId?: string;
  source: HifzSource;
  sourceId?: string;
  order: number;
  ranges: VerseRange[];
  state: HifzPortionState;
  /** مادة محفوظة قبل وجود الأدلة: «راسخ قديم بلا أدلة». */
  legacyUndated: boolean;
  dueDate?: string;
  intervalIndex?: number;
  createdAt: string;
  updatedAt: string;
};

export type HifzSession = {
  id: string;
  portionId: string;
  planId?: string;
  purpose: HifzSessionPurpose;
  ranges: VerseRange[];
  startedAt: string;
  endedAt?: string;
  /** الوقت غير معروف، والتاريخ وحده هو الدليل (خطوات قديمة مسجّلة بتاريخ). */
  dateOnly?: boolean;
  completionReason?: HifzSessionEnd;
};

export type HifzAttempt = {
  id: string;
  sessionId: string;
  ranges: VerseRange[];
  helpCount: number;
  /** آيات أشار إليها المستخدم كصعبة، بصيغة s:a. */
  difficultVerses: string[];
  createdAt: string;
};

export type HifzRating = {
  id: string;
  sessionId: string;
  portionId: string;
  label: HifzRatingLabel;
  selfReport: boolean;
  createdAt: string;
};

/**
 * سجل محفوظ للأحداث اللي مالهاش كائن جلسة (مراجعات قديمة مثلًا).
 * جلسات الإتقان وتقييماته تُشتق عند العرض في progress.ts ولا تُكتب هنا.
 */
export type HifzRecord = {
  id: string;
  /** تاريخ محلي YYYY-MM-DD. */
  date: string;
  kind: HifzRecordKind;
  refId: string;
  label?: string;
  at: string;
};

export type HifzTotals = {sessionsPruned: number; ratingsPruned: number; recordsPruned: number};

export type HifzV2Root = {
  schemaVersion: number;
  migratedAt?: string;
  plans: HifzPlan[];
  portions: HifzPortion[];
  sessions: HifzSession[];
  attempts: HifzAttempt[];
  ratings: HifzRating[];
  records: HifzRecord[];
  totals: HifzTotals;
  updatedAt: string;
};

export const emptyHifzRoot = (now = new Date()): HifzV2Root => ({
  schemaVersion: HIFZ_V2_SCHEMA_VERSION,
  plans: [],
  portions: [],
  sessions: [],
  attempts: [],
  ratings: [],
  records: [],
  totals: {sessionsPruned: 0, ratingsPruned: 0, recordsPruned: 0},
  updatedAt: now.toISOString(),
});

/** مفاتيح الآيات لنطاق، بنفس صيغة verseKey في quran/content.ts. */
export function rangeVerseKeys(ranges: VerseRange[]): string[] {
  const out: string[] = [];
  for (const range of ranges) for (let ayah = range.ayahStart; ayah <= range.ayahEnd; ayah++) out.push(`${range.surah}:${ayah}`);
  return out;
}

export const isVerseRange = (range: VerseRange): boolean =>
  Number.isInteger(range.surah) && range.surah >= 1 && range.surah <= 114 &&
  Number.isInteger(range.ayahStart) && range.ayahStart >= 1 &&
  Number.isInteger(range.ayahEnd) && range.ayahEnd >= range.ayahStart;

export const isValidDay = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
