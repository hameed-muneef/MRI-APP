import {describe, expect, it} from 'vitest';
import {toTimestamptz} from './local-timestamp';

describe('toTimestamptz', () => {
  it('keeps a 07:00 Cairo alarm at 07:00 when the cloud path sends it', () => {
    const value = toTimestamptz('2026-12-22T07:00:00', 120);
    expect(value).toBe('2026-12-22T07:00:00+02:00');
    expect(new Date(value).toISOString()).toBe('2026-12-22T05:00:00.000Z');
  });
  it('handles negative offsets, missing seconds and a date that rolls over in UTC', () => {
    expect(toTimestamptz('2026-07-04T19:30', -240)).toBe('2026-07-04T19:30:00-04:00');
    expect(new Date(toTimestamptz('2026-07-04T19:30', -240)).toISOString()).toBe('2026-07-04T23:30:00.000Z');
    expect(toTimestamptz('2026-01-01T00:15:00', 330)).toBe('2026-01-01T00:15:00+05:30');
  });
  it('leaves values that already carry an offset or are not timestamps alone', () => {
    expect(toTimestamptz('2026-12-22T07:00:00Z')).toBe('2026-12-22T07:00:00Z');
    expect(toTimestamptz('2026-12-22T07:00:00+02:00')).toBe('2026-12-22T07:00:00+02:00');
    expect(toTimestamptz('2026-12-22')).toBe('2026-12-22');
    expect(toTimestamptz('2026-02-31T07:00:00', 120)).toBe('2026-02-31T07:00:00');
  });
  it('uses the device offset for the same wall clock when none is passed', () => {
    const local = new Date(2026, 5, 1, 7, 0, 0);
    const value = toTimestamptz('2026-06-01T07:00:00');
    expect(new Date(value).getTime()).toBe(local.getTime());
    expect(value.startsWith('2026-06-01T07:00:00')).toBe(true);
  });
});
