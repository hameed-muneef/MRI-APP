import {beforeEach, describe, expect, it} from 'vitest';
import {
  HIFZ_MODEL_FLAG_KEY, HIFZ_V2_LIMITS, HIFZ_V2_QUARANTINE_KEY, HIFZ_V2_STORAGE_KEY,
  emptyHifzRoot, type HifzSession, type HifzV2Root,
} from './types';
import {hifzModelEnabled, hifzStorageIssue, loadHifzRoot, pruneHifzRoot, saveHifzRoot, setHifzModelEnabled} from './storage';

function mockWindow(seed: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(seed));
  const localStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => { store.set(key, String(value)); },
    removeItem: (key: string) => { store.delete(key); },
    get length() { return store.size; },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
  };
  (globalThis as unknown as {window: unknown}).window = {localStorage, dispatchEvent: () => true};
  return store;
}

const range = {surah: 2, ayahStart: 1, ayahEnd: 5};

function rootWith(counts: {sessions: number; ratings?: number; records?: number}): HifzV2Root {
  const root = emptyHifzRoot(new Date('2026-03-01T00:00:00.000Z'));
  root.portions = [{
    id: 'legacy:p1', source: 'legacy', sourceId: 'p1', order: 0, ranges: [range], state: 'learning',
    legacyUndated: false, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }];
  root.sessions = Array.from({length: counts.sessions}, (_, index): HifzSession => ({
    id: `s${index}`, portionId: 'legacy:p1', purpose: 'new', ranges: [range],
    startedAt: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T08:00:00.000Z`,
    endedAt: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T08:30:00.000Z`,
    completionReason: 'completed',
  }));
  root.attempts = root.sessions.map(session => ({
    id: `a-${session.id}`, sessionId: session.id, ranges: [range], helpCount: 0,
    difficultVerses: [], createdAt: session.startedAt,
  }));
  root.ratings = Array.from({length: counts.ratings ?? 0}, (_, index) => ({
    id: `r${index}`, sessionId: 's0', portionId: 'legacy:p1', label: 'good' as const, selfReport: false,
    createdAt: `2026-02-${String((index % 28) + 1).padStart(2, '0')}T08:00:00.000Z`,
  }));
  root.records = Array.from({length: counts.records ?? 0}, (_, index) => ({
    id: `rec${index}`, date: '2026-02-01', kind: 'review' as const, refId: 'legacy:p1',
    at: `2026-02-${String((index % 28) + 1).padStart(2, '0')}T08:00:00.000Z`,
  }));
  return root;
}

describe('تخزين hifz-v2', () => {
  beforeEach(() => { mockWindow(); });

  it('يحفظ ويقرأ نفس الحمولة', () => {
    const root = rootWith({sessions: 2, ratings: 1, records: 1});
    saveHifzRoot(root);
    expect(loadHifzRoot()).toEqual(root);
    expect(hifzStorageIssue()).toBe('');
  });

  it('حمولة تالفة تُحجَر كما هي ويُعاد مخزن فارغ', () => {
    const store = mockWindow({[HIFZ_V2_STORAGE_KEY]: '{not json'});
    const root = loadHifzRoot();
    expect(root.portions).toHaveLength(0);
    expect(hifzStorageIssue()).not.toBe('');
    expect(store.get(HIFZ_V2_QUARANTINE_KEY)).toBe('{not json');
  });

  it('إصدار غير مدعوم يُحجَر بدل أن يُقرأ خطأ', () => {
    const store = mockWindow({[HIFZ_V2_STORAGE_KEY]: JSON.stringify({...emptyHifzRoot(), schemaVersion: 99})});
    expect(loadHifzRoot().sessions).toHaveLength(0);
    expect(store.has(HIFZ_V2_QUARANTINE_KEY)).toBe(true);
  });

  it('التقليم يبقي الأحدث ويحدّث المجاميع ويحذف المحاولات اليتيمة', () => {
    const root = rootWith({sessions: HIFZ_V2_LIMITS.sessions + 25});
    const pruned = pruneHifzRoot(root, new Date('2026-04-01T00:00:00.000Z'));
    expect(pruned.sessions).toHaveLength(HIFZ_V2_LIMITS.sessions);
    expect(pruned.totals.sessionsPruned).toBe(25);
    expect(pruned.attempts).toHaveLength(HIFZ_V2_LIMITS.sessions);
    const kept = new Set(pruned.sessions.map(session => session.id));
    expect(pruned.attempts.every(attempt => kept.has(attempt.sessionId))).toBe(true);
    expect(pruned.portions).toHaveLength(1);
  });

  it('لا يقلّم شيئًا تحت السقف', () => {
    const root = rootWith({sessions: 3, ratings: 2, records: 2});
    expect(pruneHifzRoot(root)).toBe(root);
  });

  it('مفتاح النموذج مطفأ افتراضيًا ولا يُفعَّل إلا صريحًا', () => {
    expect(hifzModelEnabled()).toBe(false);
    setHifzModelEnabled(true);
    expect(hifzModelEnabled()).toBe(true);
    expect(window.localStorage.getItem(HIFZ_MODEL_FLAG_KEY)).toBe('on');
    setHifzModelEnabled(false);
    expect(hifzModelEnabled()).toBe(false);
  });
});
