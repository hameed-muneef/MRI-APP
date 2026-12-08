import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  BILQURAN_PLANS,
  BILQURAN_PLAN_ARCHIVE_CAP,
  archiveBilQuranPlan,
  loadBilQuranPlanArchive,
  removeArchivedBilQuranPlan,
  type ActiveBilQuranPlanState,
} from './bilquran-plans';

function mockStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const ls = {get length() {return store.size}, key: (i: number) => Array.from(store.keys())[i] ?? null, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear()};
  vi.stubGlobal('window', {localStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true});
  return store;
}
afterEach(() => vi.unstubAllGlobals());

const plan = (planId: string, completed: number[] = [0, 1]): ActiveBilQuranPlanState => ({
  planId,
  direction: 'baqarah',
  currentIndex: completed.length,
  completedIndices: completed,
  startedAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-02T08:00:00Z',
});

describe('hifz plan archive', () => {
  it('returns an empty archive when nothing was archived, and ignores a null plan', () => {
    mockStorage();
    expect(loadBilQuranPlanArchive()).toEqual([]);
    expect(archiveBilQuranPlan(null)).toEqual([]);
    expect(loadBilQuranPlanArchive()).toEqual([]);
  });

  it('keeps the plan with its step progress instead of dropping it', () => {
    mockStorage();
    const archived = archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0, 1, 2]));
    expect(archived).toHaveLength(1);
    expect(archived[0].planId).toBe(BILQURAN_PLANS[0].id);
    expect(archived[0].completedIndices).toEqual([0, 1, 2]);
    expect(archived[0].currentIndex).toBe(3);
    expect(typeof archived[0].archivedAt).toBe('string');
    expect(loadBilQuranPlanArchive()[0].completedIndices).toEqual([0, 1, 2]);
  });

  it('updates the same plan and direction in place rather than duplicating it', () => {
    mockStorage();
    archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0]));
    const archived = archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0, 1, 2, 3]));
    expect(archived).toHaveLength(1);
    expect(archived[0].completedIndices).toEqual([0, 1, 2, 3]);
  });

  it('keeps the newest entries up to the cap', () => {
    mockStorage();
    BILQURAN_PLANS.forEach(p => archiveBilQuranPlan(plan(p.id, [0])));
    const archived = loadBilQuranPlanArchive();
    expect(archived).toHaveLength(Math.min(BILQURAN_PLANS.length, BILQURAN_PLAN_ARCHIVE_CAP));
    expect(archived[0].planId).toBe(BILQURAN_PLANS[BILQURAN_PLANS.length - 1].id);
  });

  it('removes an archived plan when it is resumed', () => {
    mockStorage();
    archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id));
    archiveBilQuranPlan(plan(BILQURAN_PLANS[1].id));
    const rest = removeArchivedBilQuranPlan(BILQURAN_PLANS[0].id, 'baqarah');
    expect(rest).toHaveLength(1);
    expect(rest[0].planId).toBe(BILQURAN_PLANS[1].id);
  });

  it('drops archived entries whose plan no longer exists', () => {
    mockStorage({['rabbani-bilquran-plan-archive-v1']: JSON.stringify([{...plan('gone-plan'), archivedAt: '2026-12-02T08:00:00Z'}])});
    expect(loadBilQuranPlanArchive()).toEqual([]);
  });
});
