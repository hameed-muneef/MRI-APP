import {describe, expect, it} from 'vitest';
import type {AchievementEntry} from '../achievement/log';
import {BILQURAN_PLANS, type BilQuranDailyStep} from '../quran-mastery/bilquran-plans';
import type {MasteryStateRoot} from '../quran-mastery/types';
import type {QuranLearningState} from '../quran/types';
import {buildHifzRoot, mapBilQuran, mapLegacy, mapMastery, mergeHifzRoots, validateHifzRoot} from './migrate';

const legacyQuran: Partial<QuranLearningState> = {
  plans: [{
    id: 'lp1', contentType: 'quran', title: 'حفظ البقرة', startSurah: 2, startAyah: 1, endSurah: 2, endAyah: 40,
    dailyTarget: 3, targetUnit: 'verses', schedule: {days: [0, 1, 2, 3, 4]}, status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z',
  }],
  passages: [
    {
      id: 'lpass1', planId: 'lp1', contentType: 'quran', surah: 2, ayahStart: 1, ayahEnd: 5,
      state: 'mastered', ease: 2.5, intervalDays: 7, reviewCount: 3, lapses: 0,
      createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-09T00:00:00.000Z',
    },
    {
      id: 'lpass2', planId: 'lp1', contentType: 'quran', surah: 2, ayahStart: 6, ayahEnd: 10,
      state: 'learning', ease: 2.5, intervalDays: 1, dueDate: '2026-03-01', lastReviewedAt: '2026-02-20T10:00:00.000Z',
      reviewCount: 1, lapses: 0, createdAt: '2026-02-19T00:00:00.000Z', updatedAt: '2026-02-20T10:00:00.000Z',
    },
  ],
  revisionEvents: [
    {id: 'rev1', passageId: 'lpass2', reviewedAt: '2026-02-20T10:00:00.000Z', quality: 4, outcome: 'passed', intervalDays: 1},
  ],
};

const masteryRoot: MasteryStateRoot = {
  schemaVersion: 1,
  plans: [{
    id: 'mp1', title: 'خطة الإتقان', range: {surah: 3, ayahStart: 1, ayahEnd: 20},
    dailyTargetVerses: 5, repeatPreset: 3, status: 'active', schemaVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-03-01T00:00:00.000Z',
  }],
  passages: [
    {id: 'mpass1', planId: 'mp1', range: {surah: 3, ayahStart: 1, ayahEnd: 5}, order: 0, schemaVersion: 1, createdAt: '2026-03-01T00:00:00.000Z', updatedAt: '2026-03-01T00:00:00.000Z'},
    {id: 'mpass2', planId: 'mp1', range: {surah: 3, ayahStart: 6, ayahEnd: 10}, order: 1, schemaVersion: 1, createdAt: '2026-03-01T00:00:00.000Z', updatedAt: '2026-03-01T00:00:00.000Z'},
  ],
  sessions: [{
    id: 'ms1', purpose: 'new', passageId: 'mpass1', range: {surah: 3, ayahStart: 1, ayahEnd: 5},
    stage: 'assess', stages: ['listen', 'assess'], startedAt: '2026-03-01T08:00:00.000Z',
    updatedAt: '2026-03-01T08:30:00.000Z', endedAt: '2026-03-01T08:30:00.000Z', completionReason: 'completed',
  }],
  repetitionEvents: [],
  recallAttempts: [{
    id: 'ma1', sessionId: 'ms1', range: {surah: 3, ayahStart: 1, ayahEnd: 5}, hideMode: 'A',
    helpEvents: [{kind: 'reveal_verse', surah: 3, ayah: 2, at: '2026-03-01T08:20:00.000Z'}],
    difficultVerses: ['3:2'], createdAt: '2026-03-01T08:10:00.000Z', completedAt: '2026-03-01T08:25:00.000Z',
  }],
  assessments: [{
    id: 'mas1', attemptId: 'ma1', passageId: 'mpass1', label: 'mastered', actor: 'self',
    selfReport: false, createdAt: '2026-03-01T08:35:00.000Z',
  }],
  projections: [{
    passageId: 'mpass1', state: 'mastered', evidence: ['mas1'], policyVersion: 'mastery-v1',
    updatedAt: '2026-03-01T08:35:00.000Z',
  }],
  schedules: [{
    passageId: 'mpass1', dueDate: '2026-03-08', timezone: 'Africa/Cairo', intervalIndex: 2, lapses: 0,
    deferrals: [], updatedAt: '2026-03-01T08:35:00.000Z',
  }],
  recordings: [],
  updatedAt: '2026-03-01T09:00:00.000Z',
};

const spec = BILQURAN_PLANS[0];
const bilquranState = {
  planId: spec.id, direction: 'baqarah' as const, currentIndex: 1, completedIndices: [0],
  startedAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z',
};
const bilquranSteps: BilQuranDailyStep[] = [
  {index: 0, dayNumber: 1, segments: [{surah: 2, from: 1, to: 5}], pageStart: 2, pageEnd: 2, verseCount: 5, approxPages: 0.2, isWeeklyMilestone: false},
  {index: 1, dayNumber: 2, segments: [{surah: 2, from: 6, to: 10}], pageStart: 2, pageEnd: 3, verseCount: 5, approxPages: 0.2, isWeeklyMilestone: false},
];
const log: AchievementEntry[] = [
  {id: `bilquran_step:${spec.id}#0:2026-02-02`, kind: 'bilquran_step', date: '2026-02-02', refId: `${spec.id}#0`, at: '2026-02-02T19:00:00.000Z'},
];

const now = new Date('2026-03-02T09:00:00.000Z');
const zone = 'Africa/Cairo';

describe('ترحيل المصادر الثلاثة', () => {
  it('الخطط القديمة تتحول لخطة ومقاطع بمعرّفات حتمية', () => {
    const draft = mapLegacy(legacyQuran, zone, now);
    expect(draft.plans).toHaveLength(1);
    expect(draft.plans[0].id).toBe('legacy:lp1');
    expect(draft.plans[0].ranges).toEqual([{surah: 2, ayahStart: 1, ayahEnd: 40}]);
    expect(draft.portions.map(portion => portion.id)).toEqual(['legacy:lpass1', 'legacy:lpass2']);
    expect(draft.portions[0].state).toBe('mastered');
    expect(draft.records).toHaveLength(1);
    expect(draft.records[0].date).toBe('2026-02-20');
  });

  it('المادة القديمة المحفوظة بلا أدلة تُوسم legacyUndated، ومن لها مراجعة مسجّلة لا تُوسم', () => {
    const draft = mapLegacy(legacyQuran, zone, now);
    const [masteredWithoutEvidence, reviewed] = draft.portions;
    expect(masteredWithoutEvidence.legacyUndated).toBe(true);
    expect(reviewed.legacyUndated).toBe(false);
  });

  it('مخزن الإتقان يتحول بجلساته وتقييماته ومواعيده', () => {
    const draft = mapMastery(masteryRoot, now);
    expect(draft.plans[0].id).toBe('mastery:mp1');
    expect(draft.portions[0].state).toBe('mastered');
    expect(draft.portions[0].dueDate).toBe('2026-03-08');
    expect(draft.portions[1].state).toBe('new');
    expect(draft.sessions[0].id).toBe('mastery:ms1');
    expect(draft.attempts[0].helpCount).toBe(1);
    expect(draft.ratings[0].label).toBe('mastered');
  });

  it('خطوة خطة bilquran تتحول مقطعًا بنطاق آيات، وإتمامها جلسة بتاريخها', () => {
    const draft = mapBilQuran(bilquranState, bilquranSteps, log, now);
    expect(draft.plans[0].id).toBe(`bilquran:${spec.id}`);
    expect(draft.portions[0].ranges).toEqual([{surah: 2, ayahStart: 1, ayahEnd: 5}]);
    expect(draft.portions[0].state).toBe('learning');
    expect(draft.portions[0].legacyUndated).toBe(false);
    expect(draft.portions[1].state).toBe('new');
    const session = draft.sessions[0];
    expect(session.id).toBe(`bilquran:${spec.id}#0:session`);
    expect(session.dateOnly).toBe(true);
    expect(session.endedAt).toBe('2026-02-02T00:00:00.000Z');
  });

  it('خطوة منجزة بلا تاريخ في السجل تبقى منجزة بلا تاريخ ولا تُخترع لها جلسة', () => {
    const draft = mapBilQuran(bilquranState, bilquranSteps, [], now);
    expect(draft.sessions).toHaveLength(0);
    expect(draft.portions[0].legacyUndated).toBe(true);
  });
});

describe('بناء المخزن والتحقق', () => {
  const input = {quran: legacyQuran, mastery: masteryRoot, bilquran: bilquranState, bilquranSteps, achievementLog: log, zone, now};

  it('يجمع المصادر الثلاثة وأعدادها تطابقها', () => {
    const {root, report} = buildHifzRoot(input);
    expect(report.ok).toBe(true);
    expect(report.counts).toEqual({plans: 3, portions: 6, sessions: 2, attempts: 1, ratings: 1, records: 1});
    expect(report.expected).toEqual({portions: 6, sessions: 2});
    expect(report.bySource.legacy.portions).toBe(2);
    expect(report.bySource.mastery.portions).toBe(2);
    expect(report.bySource.bilquran.portions).toBe(2);
    expect(root.schemaVersion).toBe(1);
  });

  it('تشغيل ثانٍ يعطي نفس المعرّفات ولا يكرر شيئًا', () => {
    const first = buildHifzRoot(input).root;
    const second = buildHifzRoot(input).root;
    expect(second.plans.map(plan => plan.id)).toEqual(first.plans.map(plan => plan.id));
    expect(second.sessions.map(session => session.id)).toEqual(first.sessions.map(session => session.id));
    const merged = mergeHifzRoots(first, second);
    expect(merged.plans).toHaveLength(first.plans.length);
    expect(merged.portions).toHaveLength(first.portions.length);
    expect(merged.sessions).toHaveLength(first.sessions.length);
    expect(merged.ratings).toHaveLength(first.ratings.length);
    expect(merged.records).toHaveLength(first.records.length);
  });

  it('الدمج لا يستبدل مقطعًا موجودًا حتى لا يُفقد تقدم المستخدم', () => {
    const first = buildHifzRoot(input).root;
    const advanced = {...first, portions: first.portions.map(portion => ({...portion, state: 'mastered' as const}))};
    const merged = mergeHifzRoots(advanced, buildHifzRoot(input).root);
    expect(merged.portions.every(portion => portion.state === 'mastered')).toBe(true);
  });

  it('مرجع معلّق في جلسة يُفشل التحقق', () => {
    const {root} = buildHifzRoot(input);
    const broken = {...root, sessions: [...root.sessions, {...root.sessions[0], id: 'x', portionId: 'ghost'}]};
    const issues = validateHifzRoot(broken);
    expect(issues.some(issue => issue.includes('ghost'))).toBe(true);
  });

  it('مقطع مصدره بلا نطاق صالح يُسقط التطابق ويُفشل الترحيل', () => {
    const brokenQuran = {
      ...legacyQuran,
      passages: [...(legacyQuran.passages ?? []), {
        id: 'lpass3', planId: 'lp1', contentType: 'quran' as const, surah: 2,
        state: 'learning' as const, ease: 2.5, intervalDays: 1, reviewCount: 0, lapses: 0,
        createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z',
      }],
    };
    const {report} = buildHifzRoot({...input, quran: brokenQuran});
    expect(report.ok).toBe(false);
    expect(report.issues.some(issue => issue.includes('لا يطابق المصادر'))).toBe(true);
  });
});
