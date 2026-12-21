// تخزين `hifz-v2` محليًا: قراءة آمنة، كتابة ذرية، حجر للحمولات التالفة، وتقليم عند السقوف.
// لا يلمس أي مفتاح آخر؛ المصادر الثلاثة تُقرأ في migrate.ts فقط.
import {z} from 'zod';
import {
  HIFZ_MODEL_FLAG_KEY, HIFZ_V2_LIMITS, HIFZ_V2_QUARANTINE_KEY, HIFZ_V2_SCHEMA_VERSION, HIFZ_V2_STORAGE_KEY,
  emptyHifzRoot, isValidDay, type HifzV2Root,
} from './types';

const rangeSchema = z.object({
  surah: z.number().int().min(1).max(114),
  ayahStart: z.number().int().min(1),
  ayahEnd: z.number().int().min(1),
}).refine(range => range.ayahEnd >= range.ayahStart, {message: 'ayahEnd قبل ayahStart'});

const rangesSchema = z.array(rangeSchema).min(1);
const daySchema = z.string().refine(isValidDay, {message: 'تاريخ غير صالح'});
const sourceSchema = z.enum(['legacy', 'mastery', 'bilquran']);

const planSchema = z.object({
  id: z.string().min(1),
  source: sourceSchema,
  sourceId: z.string().min(1),
  title: z.string(),
  status: z.enum(['active', 'paused', 'completed', 'archived']),
  ranges: z.array(rangeSchema),
  dailyTargetVerses: z.number().int().min(1).optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  timezone: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const portionSchema = z.object({
  id: z.string().min(1),
  planId: z.string().min(1).optional(),
  source: sourceSchema,
  sourceId: z.string().min(1).optional(),
  order: z.number().int(),
  ranges: rangesSchema,
  state: z.enum(['new', 'learning', 'needs_reinforcement', 'mastered']),
  legacyUndated: z.boolean(),
  dueDate: daySchema.optional(),
  intervalIndex: z.number().int().min(0).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const sessionSchema = z.object({
  id: z.string().min(1),
  portionId: z.string().min(1),
  planId: z.string().min(1).optional(),
  purpose: z.enum(['new', 'revision']),
  ranges: rangesSchema,
  startedAt: z.string(),
  endedAt: z.string().optional(),
  dateOnly: z.boolean().optional(),
  completionReason: z.enum(['completed', 'abandoned', 'interrupted']).optional(),
});

const attemptSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  ranges: rangesSchema,
  helpCount: z.number().int().min(0),
  difficultVerses: z.array(z.string()),
  createdAt: z.string(),
});

const ratingSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  portionId: z.string().min(1),
  label: z.enum(['not_mastered', 'needs_reinforcement', 'good', 'mastered']),
  selfReport: z.boolean(),
  createdAt: z.string(),
});

const recordSchema = z.object({
  id: z.string().min(1),
  date: daySchema,
  kind: z.enum(['session', 'review', 'rating']),
  refId: z.string().min(1),
  label: z.string().optional(),
  at: z.string(),
});

export const hifzRootSchema = z.object({
  schemaVersion: z.number().int(),
  migratedAt: z.string().optional(),
  plans: z.array(planSchema),
  portions: z.array(portionSchema),
  sessions: z.array(sessionSchema),
  attempts: z.array(attemptSchema),
  ratings: z.array(ratingSchema),
  records: z.array(recordSchema),
  totals: z.object({
    sessionsPruned: z.number().int().min(0),
    ratingsPruned: z.number().int().min(0),
    recordsPruned: z.number().int().min(0),
  }),
  updatedAt: z.string(),
});

const storageAvailable = (): boolean => {
  try { return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'; }
  catch { return false; }
};

let readIssue = '';
export const hifzStorageIssue = () => readIssue;

/** قراءة آمنة: مفقود → فارغ. تالف أو بإصدار غير مدعوم → يُحجَر كما هو ويُعاد فارغ. */
export function loadHifzRoot(now = new Date()): HifzV2Root {
  readIssue = '';
  if (!storageAvailable()) { readIssue = 'التخزين المحلي غير متاح.'; return emptyHifzRoot(now); }
  let raw: string | null;
  try { raw = window.localStorage.getItem(HIFZ_V2_STORAGE_KEY); }
  catch { readIssue = 'تعذر قراءة بيانات الحفظ. لم تُحذف بياناتك.'; return emptyHifzRoot(now); }
  if (raw == null) return emptyHifzRoot(now);
  try {
    const parsed = hifzRootSchema.parse(JSON.parse(raw));
    if (parsed.schemaVersion !== HIFZ_V2_SCHEMA_VERSION) throw new Error('unsupported');
    return parsed as HifzV2Root;
  } catch {
    readIssue = 'بيانات الحفظ غير قابلة للقراءة أو من إصدار غير مدعوم. حُفظ الأصل في الحجر.';
    try { window.localStorage.setItem(HIFZ_V2_QUARANTINE_KEY, raw); } catch { /* امتلاء الحصة لا يمنع المتابعة */ }
    return emptyHifzRoot(now);
  }
}

/** كتابة ذرية: مؤقت ثم رئيسي، وفشل الحصة يرمي خطأ مفهومًا بلا كتابة نصفية. */
export function saveHifzRoot(root: HifzV2Root): void {
  if (!storageAvailable()) throw new Error('التخزين المحلي غير متاح');
  const payload = JSON.stringify(hifzRootSchema.parse(root));
  const tempKey = `${HIFZ_V2_STORAGE_KEY}:pending`;
  try {
    window.localStorage.setItem(tempKey, payload);
    window.localStorage.setItem(HIFZ_V2_STORAGE_KEY, payload);
    window.localStorage.removeItem(tempKey);
    window.dispatchEvent?.(new Event('rabbani-hifz-v2-changed'));
  } catch (error) {
    try { window.localStorage.removeItem(tempKey); } catch { /* لا شيء */ }
    throw error instanceof Error ? error : new Error('تعذر حفظ بيانات الحفظ محليًا');
  }
}

/** يُبقي الأحدث ويقلّم الأقدم. المقاطع والخطط لا تُقلَّم، والمجاميع تُحدَّث. */
export function pruneHifzRoot(root: HifzV2Root, now = new Date()): HifzV2Root {
  const byNewest = <T,>(items: T[], stamp: (item: T) => string) =>
    [...items].sort((a, b) => stamp(b).localeCompare(stamp(a)));

  const sessions = byNewest(root.sessions, session => session.endedAt ?? session.startedAt);
  const keptSessions = sessions.slice(0, HIFZ_V2_LIMITS.sessions);
  const keptSessionIds = new Set(keptSessions.map(session => session.id));

  const ratings = byNewest(root.ratings, rating => rating.createdAt).slice(0, HIFZ_V2_LIMITS.ratings);
  const keptRatingIds = new Set(ratings.map(rating => rating.id));

  const records = byNewest(root.records, record => record.at).slice(0, HIFZ_V2_LIMITS.records);
  const keptRecordIds = new Set(records.map(record => record.id));

  const droppedSessions = root.sessions.length - keptSessions.length;
  const droppedRatings = root.ratings.length - ratings.length;
  const droppedRecords = root.records.length - records.length;
  if (!droppedSessions && !droppedRatings && !droppedRecords) return root;

  return {
    ...root,
    // محاولات الجلسات المقلّمة تُقلَّم معها، فلا تبقى معلّقة على جلسة غير موجودة.
    attempts: root.attempts.filter(attempt => keptSessionIds.has(attempt.sessionId)),
    sessions: keptSessions,
    ratings: ratings.filter(rating => keptRatingIds.has(rating.id) && keptSessionIds.has(rating.sessionId)),
    records: records.filter(record => keptRecordIds.has(record.id)),
    totals: {
      sessionsPruned: root.totals.sessionsPruned + droppedSessions,
      ratingsPruned: root.totals.ratingsPruned + droppedRatings,
      recordsPruned: root.totals.recordsPruned + droppedRecords,
    },
    updatedAt: now.toISOString(),
  };
}

export function saveHifzRootPruned(root: HifzV2Root, now = new Date()): HifzV2Root {
  const pruned = pruneHifzRoot(root, now);
  saveHifzRoot(pruned);
  return pruned;
}

/** مفتاح الإرجاع: مخفي افتراضيًا، ولا شيء في الواجهة يقرأ المخزن الجديد في هذه المرحلة. */
export function hifzModelEnabled(): boolean {
  try { return window.localStorage.getItem(HIFZ_MODEL_FLAG_KEY) === 'on'; }
  catch { return false; }
}

export function setHifzModelEnabled(enabled: boolean): void {
  try {
    if (enabled) window.localStorage.setItem(HIFZ_MODEL_FLAG_KEY, 'on');
    else window.localStorage.removeItem(HIFZ_MODEL_FLAG_KEY);
  } catch { /* التخزين غير متاح: يبقى الوضع الافتراضي */ }
}
