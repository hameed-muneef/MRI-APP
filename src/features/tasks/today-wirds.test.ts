import {describe, expect, it} from 'vitest';
import type {Task, Wird} from '../../app-state';
import {periodKey} from '../../wird-periods';
import {wirdsForAgendaPeriod, wirdsForToday} from './TodayWirdsBlock';

const now = new Date(2026, 11, 2, 12, 0, 0);
const wird = (over: Partial<Wird>): Wird => ({id: 'z', title: 'ورد', target: 100, count: 0, period: 'daily', periodKey: periodKey('daily', now), ...over});
const task = (id: string): Task => ({id, title: 't', period: 'daily', done: false, optional: false});

describe('wirdsForToday', () => {
  it('lists incomplete wirds of the current period', () => {
    expect(wirdsForToday([wird({count: 40})], [], now)).toHaveLength(1);
  });
  it('drops completed wirds', () => {
    expect(wirdsForToday([wird({count: 100})], [], now)).toHaveLength(0);
  });
  it('treats a count from an old period as zero (still listed)', () => {
    expect(wirdsForToday([wird({count: 100, periodKey: 'old'})], [], now)).toHaveLength(1);
  });
  it('skips a wird that already has its own task row', () => {
    expect(wirdsForToday([wird({id: 'q'})], [task('wird-task-q')], now)).toHaveLength(0);
  });
});

describe('wirdsForAgendaPeriod', () => {
  it('filters incomplete wirds cleanly into daily, weekly, and monthly agenda tabs', () => {
    const list: Wird[] = [
      wird({id: 'd', period: 'daily', periodKey: periodKey('daily', now), count: 0}),
      wird({id: 'w', period: 'weekly', periodKey: periodKey('weekly', now), count: 0}),
      wird({id: 'm', period: 'monthly', periodKey: periodKey('monthly', now), count: 0}),
      wird({id: 'm-done', period: 'monthly', periodKey: periodKey('monthly', now), count: 100}),
    ];
    expect(wirdsForAgendaPeriod(list, [], 'daily', now).map(x => x.id)).toEqual(['d']);
    expect(wirdsForAgendaPeriod(list, [], 'weekly', now).map(x => x.id)).toEqual(['w']);
    expect(wirdsForAgendaPeriod(list, [], 'monthly', now).map(x => x.id)).toEqual(['m']);
  });
});
