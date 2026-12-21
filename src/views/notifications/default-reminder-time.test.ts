import {describe, expect, it} from 'vitest';
import {nextHourSlot} from './default-reminder-time';

describe('nextHourSlot', () => {
  it('returns the next full hour today', () => {
    expect(nextHourSlot(new Date(2026, 10, 30, 10, 7))).toEqual({date: '2026-11-30', time: '11:00'});
  });
  it('moves on from an exact hour', () => {
    expect(nextHourSlot(new Date(2026, 10, 30, 7, 0))).toEqual({date: '2026-11-30', time: '08:00'});
  });
  it('rolls to tomorrow after 23:00', () => {
    expect(nextHourSlot(new Date(2026, 10, 30, 23, 30))).toEqual({date: '2026-12-01', time: '00:00'});
  });
  it('rolls over the end of the year', () => {
    expect(nextHourSlot(new Date(2026, 11, 31, 23, 59))).toEqual({date: '2027-01-01', time: '00:00'});
  });
});
