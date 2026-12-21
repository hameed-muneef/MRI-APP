// التقدم والسجل: مشتقان عند القراءة من المقاطع والجلسات، ولا يُخزَّنان كحقيقة.
// نفس مفتاح الآية المستخدم في بقية التطبيق: `${surah}:${ayah}`.
import {localDay} from '../quran-mastery/planning';
import {rangeVerseKeys, type HifzPortionState, type HifzV2Root} from './types';

export type HifzCoverage = {started: number; mastered: number; weak: number; undated: number};
export type HifzVerseState = {state: HifzPortionState; at: string; undated: boolean};

const RANK: Record<HifzPortionState, number> = {needs_reinforcement: 3, learning: 2, new: 1, mastered: 0};

/** اتحاد مفاتيح الآيات من المقاطع: الأحدث دليلًا يغلب، وعند التساوي الأحوط. */
export function hifzVerseStates(root: HifzV2Root): Map<string, HifzVerseState> {
  const map = new Map<string, HifzVerseState>();
  for (const portion of root.portions) {
    const candidate: HifzVerseState = {state: portion.state, at: portion.updatedAt, undated: portion.legacyUndated};
    for (const key of rangeVerseKeys(portion.ranges)) {
      const existing = map.get(key);
      if (!existing) { map.set(key, candidate); continue; }
      if (candidate.at > existing.at) { map.set(key, candidate); continue; }
      if (candidate.at === existing.at && RANK[candidate.state] > RANK[existing.state]) map.set(key, candidate);
    }
  }
  return map;
}

export function hifzCoverage(root: HifzV2Root): HifzCoverage {
  let started = 0, mastered = 0, weak = 0, undated = 0;
  for (const value of hifzVerseStates(root).values()) {
    if (value.undated) undated += 1;
    if (value.state === 'new') continue;
    started += 1;
    if (value.state === 'mastered') mastered += 1;
    if (value.state === 'needs_reinforcement') weak += 1;
  }
  return {started, mastered, weak, undated};
}

export type HifzRecordEntry = {
  id: string;
  date: string;
  kind: 'session' | 'review' | 'rating';
  refId: string;
  label?: string;
  at: string;
};

/**
 * سجل موحّد للعرض: السجلات المحفوظة (مراجعات قديمة) + ما يُشتق من الجلسات والتقييمات.
 * لا يُكتب أي شيء منه في سجل الإنجاز، ولا يُخزَّن في المخزن.
 */
export function hifzRecordEntries(root: HifzV2Root, zone = Intl.DateTimeFormat().resolvedOptions().timeZone): HifzRecordEntry[] {
  const entries = new Map<string, HifzRecordEntry>();
  for (const record of root.records) entries.set(record.id, record);

  const titleOf = new Map(root.plans.map(plan => [plan.id, plan.title]));
  for (const session of root.sessions) {
    const at = session.endedAt ?? session.startedAt;
    const planTitle = session.planId ? titleOf.get(session.planId) : undefined;
    entries.set(session.id, {
      id: session.id,
      date: localDay(new Date(at), zone),
      kind: 'session',
      refId: session.portionId,
      ...(planTitle ? {label: planTitle} : {}),
      at,
    });
  }
  for (const rating of root.ratings) {
    entries.set(rating.id, {
      id: rating.id, date: localDay(new Date(rating.createdAt), zone), kind: 'rating',
      refId: rating.portionId, label: rating.label, at: rating.createdAt,
    });
  }
  return [...entries.values()].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

/** ما يخص خطة بعينها، للاستخدام في شاشة الخطة. */
export function hifzPortionsOfPlan(root: HifzV2Root, planId: string) {
  return root.portions.filter(portion => portion.planId === planId).sort((a, b) => a.order - b.order);
}
