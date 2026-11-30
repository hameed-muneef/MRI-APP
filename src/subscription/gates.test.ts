import { describe, expect, it } from 'vitest';
import {
  canCreateGoal,
  isMosqueCountryLocked,
  mergeGoalEdits,
  readFreeCountries,
  registerFreeCountry,
  visibleGoals,
} from './gates';

type Goal = { id: string; title: string };
const goals: Goal[] = [
  { id: '1', title: 'أ' },
  { id: '2', title: 'ب' },
  { id: '3', title: 'ج' },
  { id: '4', title: 'د' },
];

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    dump: () => Object.fromEntries(map),
  };
}

describe('canCreateGoal', () => {
  it('blocks the third goal for a free user when enforced', () => {
    expect(canCreateGoal(0, false, true)).toBe(true);
    expect(canCreateGoal(1, false, true)).toBe(true);
    expect(canCreateGoal(2, false, true)).toBe(false);
  });

  it('counts hidden goals too', () => {
    expect(canCreateGoal(goals.length, false, true)).toBe(false);
  });

  it('never limits premium users or an unenforced build', () => {
    expect(canCreateGoal(10, true, true)).toBe(true);
    expect(canCreateGoal(10, false, false)).toBe(true);
  });
});

describe('visibleGoals', () => {
  it('shows the first two goals only for a free user when enforced', () => {
    expect(visibleGoals(goals, false, true).map((g) => g.id)).toEqual(['1', '2']);
  });

  it('shows everything for premium and for an unenforced build', () => {
    expect(visibleGoals(goals, true, true)).toHaveLength(4);
    expect(visibleGoals(goals, false, false)).toHaveLength(4);
    expect(visibleGoals(goals, true, true)).toBe(goals);
  });

  it('keeps a short list untouched', () => {
    const two = goals.slice(0, 2);
    expect(visibleGoals(two, false, true)).toEqual(two);
  });
});

describe('mergeGoalEdits', () => {
  it('keeps hidden goals when the visible ones are edited', () => {
    const shown = visibleGoals(goals, false, true);
    const next = [
      { id: '1', title: 'أ²' },
      { id: '2', title: 'ب' },
    ];
    const merged = mergeGoalEdits(goals, shown, next);
    expect(merged.map((g) => g.id)).toEqual(['1', '2', '3', '4']);
    expect(merged[0].title).toBe('أ²');
  });

  it('does not duplicate a hidden goal that comes back', () => {
    const shown = visibleGoals(goals, false, true);
    const merged = mergeGoalEdits(goals, shown, [
      { id: '3', title: 'ج' },
      { id: '1', title: 'أ' },
    ]);
    // ‏2 حُذف فعلاً من القائمة الظاهرة، و3 لم يتكرر، و4 المخفي بقي.
    expect(merged.map((g) => g.id)).toEqual(['3', '1', '4']);
  });

  it('returns the next list unchanged when nothing is hidden', () => {
    const next = [{ id: '1', title: 'أ' }];
    expect(mergeGoalEdits(goals, goals, next)).toBe(next);
  });

  it('never deletes a goal that is only hidden', () => {
    const shown = visibleGoals(goals, false, true);
    const merged = mergeGoalEdits(goals, shown, []);
    expect(merged.map((g) => g.id)).toEqual(['3', '4']);
  });
});

describe('free mosque countries', () => {
  it('remembers the first two distinct countries', () => {
    const storage = memoryStorage();
    expect(registerFreeCountry(storage, 'eg')).toEqual(['EG']);
    expect(registerFreeCountry(storage, 'EG')).toEqual(['EG']);
    expect(registerFreeCountry(storage, 'sa')).toEqual(['EG', 'SA']);
    expect(registerFreeCountry(storage, 'ae')).toEqual(['EG', 'SA']);
    expect(readFreeCountries(storage)).toEqual(['EG', 'SA']);
  });

  it('ignores codes that are not two letters', () => {
    const storage = memoryStorage();
    expect(registerFreeCountry(storage, '')).toEqual([]);
    expect(registerFreeCountry(storage, 'EGY')).toEqual([]);
    expect(registerFreeCountry(null, 'EG')).toEqual([]);
  });

  it('locks a third country for a free user and nothing else', () => {
    const free = ['EG', 'SA'];
    expect(isMosqueCountryLocked(free, 'EG', false, true)).toBe(false);
    expect(isMosqueCountryLocked(free, 'SA', false, true)).toBe(false);
    expect(isMosqueCountryLocked(free, 'AE', false, true)).toBe(true);
    expect(isMosqueCountryLocked(free, 'AE', true, true)).toBe(false);
    expect(isMosqueCountryLocked(free, 'AE', false, false)).toBe(false);
  });

  it('does not lock anything while fewer than two countries are used', () => {
    expect(isMosqueCountryLocked(['EG'], 'AE', false, true)).toBe(false);
    expect(isMosqueCountryLocked([], 'AE', false, true)).toBe(false);
  });
});
