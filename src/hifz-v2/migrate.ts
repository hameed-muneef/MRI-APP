// ترحيل لمرة واحدة من المصادر الثلاثة إلى `hifz-v2`.
// لا يعدّل أي مصدر: يقرأ فقط. المعرّفات حتمية، فتشغيل ثانٍ لا يكرر شيئًا.
// كل وحدة منطق هنا نقية بلا تخزين، حتى تُختبر بلا متصفح.
import type {AchievementEntry} from '../achievement/log';
import type {ActiveBilQuranPlanState, BilQuranDailyStep} from '../quran-mastery/bilquran-plans';
import {findBilQuranPlan} from '../quran-mastery/bilquran-plans';
import {localDay} from '../quran-mastery/planning';
import type {MasteryStateRoot} from '../quran-mastery/types';
import type {MemorizationPassage, MemorizationPlan, PassageState, QuranLearningState, PlanStatus} from '../quran/types';
import {
  HIFZ_V2_SCHEMA_VERSION, emptyHifzRoot, isVerseRange,
  type HifzPortion, type HifzPortionState, type HifzRating, type HifzRecord, type HifzSession, type HifzSource,
  type HifzV2Root, type HifzAttempt, type HifzPlan, type HifzPlanStatus, type VerseRange,
} from './types';

export type MigrationInput = {
  /** حالة `rabbani-v1` (quran). تُقرأ فقط. */
  quran?: Partial<QuranLearningState> | null;
  /** `rabbani-mastery-v1`. تُقرأ فقط. */
  mastery?: MasteryStateRoot | null;
  /** `rabbani-bilquran-plan-v1`. تُقرأ فقط. */
  bilquran?: ActiveBilQuranPlanState | null;
  /** خطوات خطة bilquran محسوبة من نص المصحف: هي مصدر نطاق الآيات. */
  bilquranSteps?: BilQuranDailyStep[];
  /** سجل الإنجاز يوفّر تاريخ إتمام خطوات bilquran فقط. */
  achievementLog?: AchievementEntry[];
  zone?: string;
  now?: Date;
};

export type MigrationCounts = {
  plans: number; portions: number; sessions: number; attempts: number; ratings: number; records: number;
};

export type MigrationReport = {
  ok: boolean;
  counts: MigrationCounts;
  bySource: Record<HifzSource, {plans: number; portions: number; sessions: number}>;
  expected: {portions: number; sessions: number};
  issues: string[];
  warnings: string[];
};

type Draft = {
  plans: HifzPlan[]; portions: HifzPortion[]; sessions: HifzSession[];
  attempts: HifzAttempt[]; ratings: HifzRating[]; records: HifzRecord[];
  warnings: string[];
};

const emptyDraft = (): Draft => ({plans: [], portions: [], sessions: [], attempts: [], ratings: [], records: [], warnings: []});

const iso = (value: string | undefined, fallback: string): string => {
  if (!value) return fallback;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : fallback;
};

const LEGACY_PLAN_STATUS: Record<PlanStatus, HifzPlanStatus> = {active: 'active', paused: 'paused', completed: 'completed'};
const LEGACY_PASSAGE_STATE: Record<PassageState, HifzPortionState> = {
  new: 'new', learning: 'learning', needs_revision: 'needs_reinforcement', good: 'learning', mastered: 'mastered',
};

/** خطة قديمة: النطاق يُكتب فقط لو كان داخل سورة واحدة؛ غير ذلك يبقى فارغًا مع تحذير. */
function legacyPlanRanges(plan: MemorizationPlan): VerseRange[] {
  const {startSurah, startAyah, endSurah, endAyah} = plan;
  if (startSurah == null || startAyah == null || endSurah == null || endAyah == null) return [];
  if (startSurah !== endSurah) return [];
  const range = {surah: startSurah, ayahStart: startAyah, ayahEnd: endAyah};
  return isVerseRange(range) ? [range] : [];
}

export function mapLegacy(quran: Partial<QuranLearningState> | null | undefined, zone: string, now: Date): Draft {
  const draft = emptyDraft();
  if (!quran) return draft;
  const stamp = now.toISOString();

  for (const plan of quran.plans ?? []) {
    if (plan.contentType !== 'quran') continue;
    const ranges = legacyPlanRanges(plan);
    if (!ranges.length) draft.warnings.push(`خطة قديمة «${plan.title}» بلا نطاق داخل سورة واحدة؛ تُقرأ مقاطعها فقط.`);
    draft.plans.push({
      id: `legacy:${plan.id}`, source: 'legacy', sourceId: plan.id, title: plan.title,
      status: LEGACY_PLAN_STATUS[plan.status] ?? 'active', ranges,
      dailyTargetVerses: plan.targetUnit === 'verses' ? plan.dailyTarget : undefined,
      weekdays: plan.schedule?.days?.length ? plan.schedule.days : undefined,
      createdAt: iso(plan.createdAt, stamp), updatedAt: iso(plan.updatedAt, stamp),
    });
  }

  const evidenced = new Set((quran.revisionEvents ?? []).map(event => event.passageId));
  let order = 0;
  for (const passage of quran.passages ?? []) {
    if (passage.contentType !== 'quran') continue;
    const ranges = passageRanges(passage);
    if (!ranges.length) { draft.warnings.push(`مقطع قديم «${passage.id}» بلا نطاق صالح؛ لم يُرحَّل.`); continue; }
    const mastered = passage.state === 'mastered';
    draft.portions.push({
      id: `legacy:${passage.id}`,
      planId: passage.planId ? `legacy:${passage.planId}` : undefined,
      source: 'legacy', sourceId: passage.id, order: order++,
      ranges, state: LEGACY_PASSAGE_STATE[passage.state] ?? 'learning',
      // المادة القديمة لا تُعدّ «راسخة بدليل»: إما محفوظة قبل الأدلة، أو بلا تاريخ مراجعة.
      legacyUndated: !evidenced.has(passage.id) && (mastered || !passage.lastReviewedAt),
      dueDate: passage.dueDate, createdAt: iso(passage.createdAt, stamp), updatedAt: iso(passage.updatedAt, stamp),
    });
  }

  for (const event of quran.revisionEvents ?? []) {
    const at = iso(event.reviewedAt, stamp);
    const date = localDay(new Date(at), zone);
    draft.records.push({
      id: `legacy-review:${event.passageId}:${event.reviewedAt}`,
      date, kind: 'review', refId: `legacy:${event.passageId}`,
      label: event.outcome === 'passed' ? 'مراجعة ناجحة' : 'مراجعة متعثرة', at,
    });
  }
  return draft;
}

function passageRanges(passage: MemorizationPassage): VerseRange[] {
  if (passage.surah == null || passage.ayahStart == null || passage.ayahEnd == null) return [];
  const range = {surah: passage.surah, ayahStart: passage.ayahStart, ayahEnd: passage.ayahEnd};
  return isVerseRange(range) ? [range] : [];
}

export function mapMastery(root: MasteryStateRoot | null | undefined, now: Date): Draft {
  const draft = emptyDraft();
  if (!root) return draft;
  const stamp = now.toISOString();
  const startedPassages = new Set(root.sessions.map(session => session.passageId));

  for (const plan of root.plans) {
    draft.plans.push({
      id: `mastery:${plan.id}`, source: 'mastery', sourceId: plan.id, title: plan.title,
      status: plan.status, ranges: plan.ranges?.length ? plan.ranges : [plan.range],
      dailyTargetVerses: plan.dailyTargetVerses, weekdays: plan.weekdays, timezone: plan.timezone,
      createdAt: iso(plan.createdAt, stamp), updatedAt: iso(plan.updatedAt, stamp),
    });
  }

  const scheduleOf = new Map(root.schedules.map(schedule => [schedule.passageId, schedule]));
  const projectionOf = new Map(root.projections.map(projection => [projection.passageId, projection]));

  root.passages.forEach(passage => {
    const projection = projectionOf.get(passage.id);
    const state: HifzPortionState = projection
      ? (projection.state === 'mastered' ? 'mastered' : projection.state === 'needs_reinforcement' ? 'needs_reinforcement' : 'learning')
      : (startedPassages.has(passage.id) ? 'learning' : 'new');
    const schedule = scheduleOf.get(passage.id);
    draft.portions.push({
      id: `mastery:${passage.id}`, planId: passage.planId ? `mastery:${passage.planId}` : undefined,
      source: 'mastery', sourceId: passage.id, order: passage.order,
      ranges: passage.group?.length ? passage.group : [passage.range],
      state, legacyUndated: false,
      dueDate: schedule?.dueDate, intervalIndex: schedule?.intervalIndex,
      createdAt: iso(passage.createdAt, stamp), updatedAt: iso(passage.updatedAt, stamp),
    });
  });

  for (const session of root.sessions) {
    draft.sessions.push({
      id: `mastery:${session.id}`, portionId: `mastery:${session.passageId}`,
      planId: root.passages.find(passage => passage.id === session.passageId)?.planId
        ? `mastery:${root.passages.find(passage => passage.id === session.passageId)!.planId}` : undefined,
      purpose: session.purpose === 'revision' ? 'revision' : 'new',
      ranges: [session.range],
      startedAt: iso(session.startedAt, stamp), endedAt: session.endedAt ? iso(session.endedAt, stamp) : undefined,
      completionReason: session.completionReason,
    });
  }

  for (const attempt of root.recallAttempts) {
    draft.attempts.push({
      id: `mastery:${attempt.id}`, sessionId: `mastery:${attempt.sessionId}`, ranges: [attempt.range],
      helpCount: attempt.helpEvents.length, difficultVerses: attempt.difficultVerses,
      createdAt: iso(attempt.createdAt, stamp),
    });
  }

  // التقييم يشير إلى محاولة استرجاع، والمحاولة تشير إلى جلستها؛ الجلسة هي المفتاح المشترك.
  const attemptSession = new Map(root.recallAttempts.map(attempt => [attempt.id, attempt.sessionId]));
  for (const assessment of root.assessments) {
    const sessionId = attemptSession.get(assessment.attemptId);
    if (!sessionId) { draft.warnings.push(`تقييم ${assessment.id} بلا محاولة معروفة؛ لم يُرحَّل.`); continue; }
    draft.ratings.push({
      id: `mastery:${assessment.id}`, sessionId: `mastery:${sessionId}`,
      portionId: `mastery:${assessment.passageId}`,
      label: assessment.label, selfReport: assessment.selfReport, createdAt: iso(assessment.createdAt, stamp),
    });
  }
  return draft;
}

/**
 * خطة bilquran: كل خطوة تتحول مقطعًا بنطاق آيات حقيقي من segments،
 * وإتمامها يصبح جلسة حقيقية بتاريخها إن وُجد في سجل الإنجاز، وإلا تبقى منجزة بلا تاريخ.
 */
export function mapBilQuran(
  state: ActiveBilQuranPlanState | null | undefined,
  steps: BilQuranDailyStep[] | undefined,
  log: AchievementEntry[] | undefined,
  now: Date,
): Draft {
  const draft = emptyDraft();
  if (!state) return draft;
  const stamp = now.toISOString();
  const spec = findBilQuranPlan(state.planId);
  const planId = `bilquran:${state.planId}`;

  draft.plans.push({
    id: planId, source: 'bilquran', sourceId: state.planId,
    title: spec?.title ?? state.planId, status: 'active', ranges: [],
    createdAt: iso(state.startedAt, stamp), updatedAt: iso(state.updatedAt, stamp),
  });

  const stepList = steps ?? [];
  if (!stepList.length) {
    draft.warnings.push('خطة bilquran موجودة بلا خطوات محسوبة؛ لم تُرحَّل مقاطعها.');
    return draft;
  }

  let dateOnlyCount = 0;
  const dates = new Map<string, string>();
  for (const entry of log ?? []) {
    if (entry.kind !== 'bilquran_step') continue;
    const [entryPlan, step] = entry.refId.split('#');
    if (entryPlan !== state.planId || !step) continue;
    dates.set(step, entry.date);
  }

  for (const step of stepList) {
    const ranges = step.segments
      .map(segment => ({surah: segment.surah, ayahStart: segment.from, ayahEnd: segment.to}))
      .filter(isVerseRange);
    if (!ranges.length) { draft.warnings.push(`خطوة ${step.index} بلا نطاق صالح؛ لم تُرحَّل.`); continue; }
    const completed = state.completedIndices.includes(step.index);
    const date = dates.get(String(step.index));
    draft.portions.push({
      id: `${planId}#${step.index}`, planId, source: 'bilquran', sourceId: String(step.index),
      order: step.index, ranges, state: completed ? 'learning' : 'new',
      legacyUndated: completed && !date, createdAt: stamp, updatedAt: stamp,
    });
    if (completed && date) {
      const at = `${date}T00:00:00.000Z`;
      draft.sessions.push({
        id: `${planId}#${step.index}:session`, portionId: `${planId}#${step.index}`, planId,
        purpose: 'new', ranges, startedAt: at, endedAt: at, dateOnly: true, completionReason: 'completed',
      });
      dateOnlyCount += 1;
    }
  }
  if (dateOnlyCount) draft.warnings.push(`${dateOnlyCount} خطوة منجزة بتاريخ فقط، بلا وقت جلسة معروف.`);
  return draft;
}

const dedupe = <T extends {id: string}>(items: T[]): T[] => {
  const map = new Map<string, T>();
  for (const item of items) if (!map.has(item.id)) map.set(item.id, item);
  return [...map.values()];
};

export function buildHifzRoot(input: MigrationInput): {root: HifzV2Root; report: MigrationReport} {
  const now = input.now ?? new Date();
  const zone = input.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const legacy = mapLegacy(input.quran, zone, now);
  const mastery = mapMastery(input.mastery, now);
  const bilquran = mapBilQuran(input.bilquran, input.bilquranSteps, input.achievementLog, now);

  const root: HifzV2Root = {
    ...emptyHifzRoot(now),
    schemaVersion: HIFZ_V2_SCHEMA_VERSION,
    migratedAt: now.toISOString(),
    plans: dedupe([...legacy.plans, ...mastery.plans, ...bilquran.plans]),
    portions: dedupe([...legacy.portions, ...mastery.portions, ...bilquran.portions]),
    sessions: dedupe([...mastery.sessions, ...bilquran.sessions]),
    attempts: dedupe([...mastery.attempts]),
    ratings: dedupe([...mastery.ratings]),
    records: dedupe([...legacy.records]),
    updatedAt: now.toISOString(),
  };

  const expected = {
    portions: (input.quran?.passages ?? []).filter(passage => passage.contentType === 'quran').length
      + (input.mastery?.passages.length ?? 0)
      + (input.bilquranSteps?.length ?? 0),
    sessions: (input.mastery?.sessions.length ?? 0) + bilquran.sessions.length,
  };

  const warnings = [...legacy.warnings, ...mastery.warnings, ...bilquran.warnings];
  const issues = validateHifzRoot(root, expected);
  const bySource: MigrationReport['bySource'] = {
    legacy: {plans: 0, portions: 0, sessions: 0},
    mastery: {plans: 0, portions: 0, sessions: 0},
    bilquran: {plans: 0, portions: 0, sessions: 0},
  };
  for (const plan of root.plans) bySource[plan.source].plans += 1;
  for (const portion of root.portions) bySource[portion.source].portions += 1;
  for (const session of root.sessions) {
    const source = root.portions.find(portion => portion.id === session.portionId)?.source;
    if (source) bySource[source].sessions += 1;
  }

  return {
    root,
    report: {
      ok: issues.length === 0,
      counts: {
        plans: root.plans.length, portions: root.portions.length, sessions: root.sessions.length,
        attempts: root.attempts.length, ratings: root.ratings.length, records: root.records.length,
      },
      bySource, expected, issues, warnings,
    },
  };
}

/** تحقق بعد الترحيل: أي خلل يعني ألا تُكتب النتيجة وتظل الشاشات القديمة تعمل. */
export function validateHifzRoot(root: HifzV2Root, expected?: {portions: number; sessions: number}): string[] {
  const issues: string[] = [];
  const unique = (label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) issues.push(`${label}: معرّف مكرر ${id}`);
      seen.add(id);
    }
  };
  unique('خطط', root.plans.map(plan => plan.id));
  unique('مقاطع', root.portions.map(portion => portion.id));
  unique('جلسات', root.sessions.map(session => session.id));
  unique('تقييمات', root.ratings.map(rating => rating.id));

  const planIds = new Set(root.plans.map(plan => plan.id));
  const portionIds = new Set(root.portions.map(portion => portion.id));
  const sessionIds = new Set(root.sessions.map(session => session.id));

  for (const portion of root.portions) {
    if (!portion.ranges.length || !portion.ranges.every(isVerseRange)) issues.push(`مقطع ${portion.id}: نطاق غير صالح`);
    if (portion.planId && !planIds.has(portion.planId)) issues.push(`مقطع ${portion.id}: خطة غير موجودة ${portion.planId}`);
  }
  for (const session of root.sessions) {
    if (!portionIds.has(session.portionId)) issues.push(`جلسة ${session.id}: مقطع غير موجود ${session.portionId}`);
    if (!session.ranges.length || !session.ranges.every(isVerseRange)) issues.push(`جلسة ${session.id}: نطاق غير صالح`);
  }
  for (const rating of root.ratings) {
    if (!sessionIds.has(rating.sessionId)) issues.push(`تقييم ${rating.id}: جلسة غير موجودة ${rating.sessionId}`);
    if (!portionIds.has(rating.portionId)) issues.push(`تقييم ${rating.id}: مقطع غير موجود ${rating.portionId}`);
  }
  for (const attempt of root.attempts) {
    if (!sessionIds.has(attempt.sessionId)) issues.push(`محاولة ${attempt.id}: جلسة غير موجودة ${attempt.sessionId}`);
  }
  for (const record of root.records) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)) issues.push(`سجل ${record.id}: تاريخ غير صالح`);
  }
  if (expected) {
    if (root.portions.length !== expected.portions) {
      issues.push(`عدد المقاطع ${root.portions.length} لا يطابق المصادر ${expected.portions}`);
    }
    if (root.sessions.length !== expected.sessions) {
      issues.push(`عدد الجلسات ${root.sessions.length} لا يطابق المصادر ${expected.sessions}`);
    }
  }
  return issues;
}

/**
 * دمج نتيجة ترحيل جديدة في مخزن موجود: الخطط والمقاطع تُضاف مرة واحدة ولا تُستبدل
 * (المستخدم قد يكون تقدّم فيها)، والجلسات والتقييمات تُضاف بالمعرّف فلا تتكرر.
 */
export function mergeHifzRoots(existing: HifzV2Root, incoming: HifzV2Root): HifzV2Root {
  const addMissing = <T extends {id: string}>(current: T[], next: T[]): T[] => {
    const map = new Map(current.map(item => [item.id, item]));
    for (const item of next) if (!map.has(item.id)) map.set(item.id, item);
    return [...map.values()];
  };
  return {
    ...existing,
    migratedAt: existing.migratedAt ?? incoming.migratedAt,
    plans: addMissing(existing.plans, incoming.plans),
    portions: addMissing(existing.portions, incoming.portions),
    sessions: addMissing(existing.sessions, incoming.sessions),
    attempts: addMissing(existing.attempts, incoming.attempts),
    ratings: addMissing(existing.ratings, incoming.ratings),
    records: addMissing(existing.records, incoming.records),
    totals: {
      sessionsPruned: Math.max(existing.totals.sessionsPruned, incoming.totals.sessionsPruned),
      ratingsPruned: Math.max(existing.totals.ratingsPruned, incoming.totals.ratingsPruned),
      recordsPruned: Math.max(existing.totals.recordsPruned, incoming.totals.recordsPruned),
    },
    updatedAt: incoming.updatedAt,
  };
}
