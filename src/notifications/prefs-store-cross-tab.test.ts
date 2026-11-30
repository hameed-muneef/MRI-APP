import {afterEach, describe, expect, it, vi} from 'vitest';
import {readStoredReminders, REMINDERS_STORAGE_KEY, storeLocalReminder} from './prefs-store';
import type {Reminder} from './types';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const row = (id: string, title: string): Reminder => ({
  id,
  user_id: '',
  title,
  scheduled_at: '2026-12-01T08:00:00.000Z',
  recurrence: 'none',
  category: 'reminder',
  enabled: true,
  created_at: '2026-11-30T10:00:00.000Z',
  updated_at: '2026-11-30T10:00:00.000Z',
} as Reminder);

afterEach(() => vi.unstubAllGlobals());

describe('reminders across tabs', () => {
  it('reads the latest stored list, so a stale tab does not overwrite another tab', () => {
    const shared = fakeStorage();
    vi.stubGlobal('window', {localStorage: shared});
    // tab A and tab B both start from [A1]
    storeLocalReminder([row('a1', 'A1')]);
    const staleInTabB = readStoredReminders()!;
    // tab A adds A2
    storeLocalReminder([...readStoredReminders()!, row('a2', 'A2')]);
    // tab B (stale state staleInTabB) adds B1 using the fixed pattern: read fresh, then update
    storeLocalReminder([...(readStoredReminders() ?? staleInTabB), row('b1', 'B1')]);
    expect(readStoredReminders()!.map(r => r.id)).toEqual(['a1', 'a2', 'b1']);
  });

  it('returns null when storage is unavailable', () => {
    vi.stubGlobal('window', {get localStorage(): Storage { throw new Error('blocked'); }});
    expect(readStoredReminders()).toBeNull();
  });

  it('exposes the storage key used by the cross-tab listener', () => {
    expect(REMINDERS_STORAGE_KEY).toBe('rabbani-notif-reminders-v1');
  });
});
