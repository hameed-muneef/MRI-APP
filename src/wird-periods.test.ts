import {describe, expect, it} from 'vitest';
import type {Period, Wird} from './app-state';
import {goalPeriodKey} from './goal-plan';
import {changeWirdCount, normalizeWirds, periodKey} from './wird-periods';

const wird = (period: Period, now: Date): Wird => ({id: 'wird', title: 'Dhikr', target: 100, count: 30, period, periodKey: periodKey(period, now)});

describe('dhikr period rollover', () => {
  it.each([
    ['daily', new Date(2026, 10, 23, 23, 59), new Date(2026, 10, 24, 0, 1)],
    ['weekly', new Date(2026, 10, 20, 12), new Date(2026, 10, 23, 12)],
    ['monthly', new Date(2026, 10, 30, 23, 59), new Date(2026, 11, 1, 0, 1)],
  ] as [Period, Date, Date][])('normalizes %s before increment and preserves it on reload', (period, before, after) => {
    const original = [wird(period, before)];
    const updated = changeWirdCount(original, 'wird', 1, after);
    expect(updated[0].count).toBe(1);
    expect(updated[0].periodKey).toBe(periodKey(period, after));
    expect(normalizeWirds(JSON.parse(JSON.stringify(updated)), after)[0].count).toBe(1);
    expect(original[0].count).toBe(30);
  });
  it('does not reset within a period and never decrements below zero', () => {
    const now = new Date(2026, 10, 23, 12);
    const original = [wird('daily', now)];
    expect(normalizeWirds(original, now)).toBe(original);
    expect(changeWirdCount(original, 'wird', 10, now)[0].count).toBe(40);
    expect(changeWirdCount(original, 'wird', -100, now)[0].count).toBe(0);
  });
  it('rolls weekly wirds over on Saturday and keeps Saturday through Friday in the same week', () => {    const fri = new Date(2026, 10, 20, 23, 59);
    const sat = new Date(2026, 10, 21, 0, 1);
    const nextFri = new Date(2026, 10, 27, 23, 59);
    const nextSat = new Date(2026, 10, 28, 0, 1);
    expect(periodKey('weekly', fri)).not.toBe(periodKey('weekly', sat));
    expect(periodKey('weekly', sat)).toBe(periodKey('weekly', nextFri));
    expect(periodKey('weekly', nextFri)).not.toBe(periodKey('weekly', nextSat));
  });
});

describe('dhikr week start matches the weekly plan', () => {
  it('rolls over on exactly the same day as goalPeriodKey("weekly")', () => {
    let previousWird = periodKey('weekly', new Date(2026, 0, 1, 12));
    let previousPlan = goalPeriodKey('weekly', new Date(2026, 0, 1, 12));
    for (let index = 1; index <= 400; index += 1) {
      const day = new Date(2026, 0, 1 + index, 12);
      const wirdKey = periodKey('weekly', day);
      const planKey = goalPeriodKey('weekly', day);
      expect(wirdKey !== previousWird).toBe(planKey !== previousPlan);
      if (wirdKey !== previousWird) expect(day.getDay()).toBe(6);
      previousWird = wirdKey;
      previousPlan = planKey;
    }
  });
  it('keeps the stored key format, so a count from earlier this week is not wiped', () => {
    const saturday = new Date(2026, 11, 19, 0, 30);
    expect(periodKey('weekly', saturday)).toBe('2026-W51');
    const stored = wird('weekly', saturday);
    const monday = new Date(2026, 11, 21, 9);
    expect(periodKey('weekly', monday)).toBe(stored.periodKey);
    expect(normalizeWirds([stored], monday)[0]).toBe(stored);
    expect(normalizeWirds([stored], monday)[0].count).toBe(30);
  });
});
