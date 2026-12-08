import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  BILQURAN_PLANS,
  BILQURAN_PLAN_ARCHIVE_CAP,
  BILQURAN_PLAN_ARCHIVE_KEY,
  archiveBilQuranPlan,
  loadBilQuranPlanArchive,
  removeArchivedBilQuranPlan,
  type ActiveBilQuranPlanState,
} from './bilquran-plans';

function mockStorage(initial: Record<string, string> = {}, failWrites = false) {
  const store = new Map(Object.entries(initial));
  const ls = {
    get length() {return store.size},
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {if (failWrites) throw new Error('QuotaExceededError'); store.set(k, String(v));},
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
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
    expect(archiveBilQuranPlan(null)).toEqual({ok: true, list: []});
    expect(loadBilQuranPlanArchive()).toEqual([]);
  });

  it('keeps the plan with its step progress instead of dropping it', () => {
    mockStorage();
    const result = archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0, 1, 2]));
    expect(result.ok).toBe(true);
    expect(result.list).toHaveLength(1);
    expect(result.list[0].completedIndices).toEqual([0, 1, 2]);
    expect(result.list[0].currentIndex).toBe(3);
    expect(loadBilQuranPlanArchive()[0].completedIndices).toEqual([0, 1, 2]);
  });

  it('updates the same plan and direction in place rather than duplicating it', () => {
    mockStorage();
    archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0]));
    const result = archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0, 1, 2, 3]));
    expect(result.list).toHaveLength(1);
    expect(result.list[0].completedIndices).toEqual([0, 1, 2, 3]);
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
    mockStorage({[BILQURAN_PLAN_ARCHIVE_KEY]: JSON.stringify([{...plan('gone-plan'), archivedAt: '2026-12-02T08:00:00Z'}])});
    expect(loadBilQuranPlanArchive()).toEqual([]);
  });

  it('reports a failed write so the caller can abort instead of pretending it saved', () => {
    mockStorage({}, true);
    const result = archiveBilQuranPlan(plan(BILQURAN_PLANS[0].id, [0, 1]));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.reason).toBe('storage');
    expect(result.list).toEqual([]);
    expect(loadBilQuranPlanArchive()).toEqual([]);
  });

  it('refuses a new archive when the store is full instead of dropping the oldest', () => {
    const full = Array.from({length: BILQURAN_PLAN_ARCHIVE_CAP}, () => ({...plan(BILQURAN_PLANS[0].id), archivedAt: '2026-12-02T08:00:00Z'}));
    mockStorage({[BILQURAN_PLAN_ARCHIVE_KEY]: JSON.stringify(full)});
    const result = archiveBilQuranPlan(plan(BILQURAN_PLANS[1].id, [0]));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.reason).toBe('full');
    expect(loadBilQuranPlanArchive()).toHaveLength(BILQURAN_PLAN_ARCHIVE_CAP);
    expect(loadBilQuranPlanArchive()[0].planId).toBe(BILQURAN_PLANS[0].id);
  });
});
