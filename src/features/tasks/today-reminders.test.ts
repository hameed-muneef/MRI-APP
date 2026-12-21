import {describe, expect, it} from 'vitest';
import type {Reminder} from '../../notifications/types';
import {remindersForToday} from './TodayRemindersBlock';

const base = (over: Partial<Reminder>): Reminder => ({
  id: 'r', user_id: 'u', title: 't', scheduled_at: '2026-12-02T08:00:00', recurrence: 'none', category: 'reminder',
  enabled: true, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...over,
});
const now = new Date(2026, 11, 2, 12, 0, 0); // Wed 2026-12-02

describe('remindersForToday', () => {
  it('includes a one-time reminder today even if its time already passed, sorted by time', () => {
    const rows = remindersForToday([
      base({id: 'late', scheduled_at: new Date(2026, 11, 2, 21, 0).toISOString()}),
      base({id: 'early', scheduled_at: new Date(2026, 11, 2, 6, 30).toISOString()}),
    ], now);
    expect(rows.map(r => r.reminder.id)).toEqual(['early', 'late']);
  });
  it('excludes one-time reminders on other days', () => {
    expect(remindersForToday([base({scheduled_at: new Date(2026, 11, 3, 9, 0).toISOString()})], now)).toEqual([]);
    expect(remindersForToday([base({scheduled_at: new Date(2026, 11, 1, 9, 0).toISOString()})], now)).toEqual([]);
  });
  it('includes daily reminders and keeps disabled ones (so they can be switched on)', () => {
    const rows = remindersForToday([base({id: 'd', recurrence: 'daily', enabled: false, scheduled_at: new Date(2026, 10, 20, 9, 0).toISOString()})], now);
    expect(rows).toHaveLength(1);
    expect(rows[0].reminder.enabled).toBe(false);
  });
  it('weekly reminder only on its weekday', () => {
    const wed = base({id: 'w', recurrence: 'weekly', scheduled_at: new Date(2026, 10, 25, 9, 0).toISOString()}); // Wed
    const thu = base({id: 'x', recurrence: 'weekly', scheduled_at: new Date(2026, 10, 26, 9, 0).toISOString()});
    expect(remindersForToday([wed, thu], now).map(r => r.reminder.id)).toEqual(['w']);
  });
});
