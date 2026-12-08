import {describe, expect, it} from 'vitest';
import {createEmptyMasteryState} from './storage';
import {buildDaySet, DEFAULT_DAY_SET_LIMITS, NEAR_WINDOW_DAYS} from './day-set';
import type {MasteryStateRoot} from './types';

const now = new Date('2026-12-08T09:00:00Z');
const zone = 'Africa/Cairo';

type Seed = {id: string; surah: number; from: number; to: number; dueDate?: string; intervalIndex?: number; lastEvidenceDate?: string; planId?: string};

function root(seeds: Seed[], pausedPlanId?: string): MasteryStateRoot {
  const base = createEmptyMasteryState(now);
  seeds.forEach((seed, order) => {
    base.passages.push({id: seed.id, range: {surah: seed.surah, ayahStart: seed.from, ayahEnd: seed.to}, order, schemaVersion: 1, createdAt: '', updatedAt: '', ...(seed.planId ? {planId: seed.planId} : {})});
    base.schedules.push({passageId: seed.id, dueDate: seed.dueDate ?? '2026-12-08', timezone: zone, intervalIndex: seed.intervalIndex ?? 0, lapses: 0, deferrals: [], updatedAt: '', ...(seed.lastEvidenceDate ? {lastEvidenceDate: seed.lastEvidenceDate} : {})});
  });
  if (pausedPlanId) base.plans.push({id: pausedPlanId, title: 'paused', range: {surah: 1, ayahStart: 1, ayahEnd: 1}, dailyTargetVerses: 1, repeatPreset: 3, status: 'paused', schemaVersion: 1, weekdays: [0, 1, 2, 3, 4, 5, 6], timezone: zone, createdAt: '', updatedAt: ''});
  return base;
}

describe('the day set', () => {
  it('lists the four parts of the day in order with their verse counts', () => {
    const r = root([
      {id: 'near1', surah: 2, from: 1, to: 5, intervalIndex: 0},
      {id: 'far1', surah: 2, from: 6, to: 9, intervalIndex: 4, lastEvidenceDate: '2026-10-01'},
    ]);
    const set = buildDaySet({root: r, now, zone, newRanges: [{surah: 2, from: 10, to: 12}], linkRanges: [{surah: 2, from: 8, to: 9}]});
    expect(set.items.map(item => item.kind)).toEqual(['new', 'near', 'far', 'link']);
    expect(set.items.map(item => item.verseCount)).toEqual([3, 5, 4, 2]);
    expect(set.deferred).toBe(0);
  });

  it('treats the first ladder steps and fresh evidence as near review, the rest as far', () => {
    const fresh = '2026-12-06';
    const r = root([
      {id: 'ladder', surah: 3, from: 1, to: 2, intervalIndex: 1},
      {id: 'fresh', surah: 3, from: 3, to: 4, intervalIndex: 4, lastEvidenceDate: fresh},
      {id: 'old', surah: 3, from: 5, to: 6, intervalIndex: 4, lastEvidenceDate: '2026-11-01'},
    ]);
    const set = buildDaySet({root: r, now, zone, newRanges: [{surah: 3, from: 7, to: 8}]});
    const near = set.items.find(item => item.kind === 'near')!;
    const far = set.items.find(item => item.kind === 'far')!;
    expect(near.ranges).toEqual([{surah: 3, from: 1, to: 2}, {surah: 3, from: 3, to: 4}]);
    expect(far.ranges).toEqual([{surah: 3, from: 5, to: 6}]);
    expect(NEAR_WINDOW_DAYS).toBe(3);
  });

  it('caps each review part and reports what it deferred instead of dropping it', () => {
    const seeds: Seed[] = [];
    for (let i = 0; i < DEFAULT_DAY_SET_LIMITS.near + 2; i += 1) seeds.push({id: `n${i}`, surah: 4, from: i * 3 + 1, to: i * 3 + 3, intervalIndex: 0});
    for (let i = 0; i < DEFAULT_DAY_SET_LIMITS.far + 1; i += 1) seeds.push({id: `f${i}`, surah: 5, from: i * 2 + 1, to: i * 2 + 2, intervalIndex: 5, lastEvidenceDate: '2026-09-01'});
    const set = buildDaySet({root: root(seeds), now, zone, newRanges: [{surah: 6, from: 1, to: 2}]});
    expect(set.items.find(item => item.kind === 'near')!.ranges).toHaveLength(DEFAULT_DAY_SET_LIMITS.near);
    expect(set.items.find(item => item.kind === 'far')!.ranges).toHaveLength(DEFAULT_DAY_SET_LIMITS.far);
    expect(set.deferred).toBe(3);
  });

  it('leaves out material from a paused plan', () => {
    const r = root([
      {id: 'live', surah: 7, from: 1, to: 2, intervalIndex: 0},
      {id: 'paused', surah: 7, from: 3, to: 4, intervalIndex: 0, planId: 'plan-paused'},
    ], 'plan-paused');
    const set = buildDaySet({root: r, now, zone, newRanges: [{surah: 7, from: 5, to: 6}]});
    const near = set.items.find(item => item.kind === 'near')!;
    expect(near.ranges).toEqual([{surah: 7, from: 1, to: 2}]);
  });

  it('keeps only the new portion and the link when nothing is due', () => {
    const r = root([{id: 'later', surah: 8, from: 1, to: 2, dueDate: '2027-01-01', intervalIndex: 2}]);
    const set = buildDaySet({root: r, now, zone, newRanges: [{surah: 8, from: 3, to: 4}], linkRanges: [{surah: 8, from: 1, to: 2}]});
    expect(set.items.map(item => item.kind)).toEqual(['new', 'link']);
    expect(set.deferred).toBe(0);
  });

  it('does not repeat the link when that range is already in another part of the day', () => {
    const r = root([{id: 'near1', surah: 9, from: 1, to: 4, intervalIndex: 0}]);
    const set = buildDaySet({root: r, now, zone, newRanges: [{surah: 9, from: 5, to: 8}], linkRanges: [{surah: 9, from: 1, to: 4}]});
    expect(set.items.map(item => item.kind)).toEqual(['new', 'near']);
  });
});
