import {describe, expect, it} from 'vitest';
import {
  computeCategoryProgress,
  createEmptyDailyState,
  formatAzkarTimes,
  getEssentialCategoryProgress,
  recommendedAzkarForHour,
  resetAzkarCategoryCounts,
  updateAzkarItemCount,
} from './azkar-store';
import type {AzkarCategory} from './types';

const sampleCategory: AzkarCategory = {
  id: 25,
  category: 'الأذكار بعد السلام من الصلاة',
  array: [
    {id: 1, text: 'أستغفر الله', count: 3},
    {id: 2, text: 'اللهم أنت السلام', count: 1},
  ],
};

describe('azkar-store', () => {
  it('tracks daily item counts and category completion cleanly', () => {
    let state = createEmptyDailyState('2026-12-27');
    state = updateAzkarItemCount(state, 25, 1, 3, 2);
    expect(computeCategoryProgress(state, sampleCategory)).toEqual({
      doneItems: 0,
      totalItems: 2,
      percent: 0,
      isComplete: false,
    });

    state = updateAzkarItemCount(state, 25, 1, 3, 3);
    expect(computeCategoryProgress(state, sampleCategory)).toEqual({
      doneItems: 1,
      totalItems: 2,
      percent: 50,
      isComplete: false,
    });
    expect(getEssentialCategoryProgress(state, 25, 2)).toEqual({
      doneItems: 1,
      totalItems: 2,
      percent: 50,
      isComplete: false,
    });

    state = updateAzkarItemCount(state, 25, 2, 1, 1);
    expect(computeCategoryProgress(state, sampleCategory).isComplete).toBe(true);
    expect(getEssentialCategoryProgress(state, 25, 2).isComplete).toBe(true);
  });

  it('clamps counts and removes completed ID when reset to zero', () => {
    let state = createEmptyDailyState('2026-12-27');
    state = updateAzkarItemCount(state, 25, 1, 3, 99);
    expect(state.counts['25:1']).toBe(3);
    expect(state.completedByCat['25']).toEqual([1]);

    state = updateAzkarItemCount(state, 25, 1, 3, 0);
    expect(state.counts['25:1']).toBe(0);
    expect(state.completedByCat['25']).toEqual([]);
  });

  it('resets an entire category cleanly without touching other categories', () => {
    let state = createEmptyDailyState('2026-12-27');
    state = updateAzkarItemCount(state, 25, 1, 3, 3);
    state = updateAzkarItemCount(state, 25, 2, 1, 1);
    state = updateAzkarItemCount(state, 27, 1, 1, 1);

    state = resetAzkarCategoryCounts(state, sampleCategory);
    expect(computeCategoryProgress(state, sampleCategory).doneItems).toBe(0);
    expect(getEssentialCategoryProgress(state, 27, 24).doneItems).toBe(1);
  });

  it('recommends time-appropriate adhkar across the 24-hour cycle', () => {
    expect(recommendedAzkarForHour(6).slot).toBe('morning');
    expect(recommendedAzkarForHour(6).categoryId).toBe(27);
    expect(recommendedAzkarForHour(13).slot).toBe('midday');
    expect(recommendedAzkarForHour(13).categoryId).toBe(25);
    expect(recommendedAzkarForHour(17).slot).toBe('evening');
    expect(recommendedAzkarForHour(17).categoryId).toBe(27);
    expect(recommendedAzkarForHour(22).slot).toBe('night');
    expect(recommendedAzkarForHour(22).categoryId).toBe(28);
    expect(recommendedAzkarForHour(2).slot).toBe('night');
  });

  it('formats repetition counts with accurate Arabic and English grammar', () => {
    expect(formatAzkarTimes(1, false)).toBe('مرة واحدة');
    expect(formatAzkarTimes(2, false)).toBe('مرتان');
    expect(formatAzkarTimes(3, false)).toBe('3 مرات');
    expect(formatAzkarTimes(10, false)).toBe('10 مرات');
    expect(formatAzkarTimes(33, false)).toBe('33 مرة');
    expect(formatAzkarTimes(100, false)).toBe('100 مرة');
    expect(formatAzkarTimes(1, true)).toBe('Once');
    expect(formatAzkarTimes(33, true)).toBe('33 times');
  });
});
