import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';

// تعديل منبه موقوف يبقيه موقوفًا، والغفوة تأخذ مدتها من الإعدادات وتحفظ حالة المنبه.

function installMockWindow(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const mockLocalStorage = {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  vi.stubGlobal('window', {localStorage: mockLocalStorage, dispatchEvent: () => true});
  return store;
}

vi.mock('../../auth', () => ({authClient: null}));

import {buildReminder, draftFromReminder, emptyDraft} from './reminder-draft';
import {applySnooze, clampSnoozeMinutes, mergeSnoozedReminder, snoozeMinutes} from './reminder-snooze';
import type {Reminder} from '../../notifications/types';

const stored = (patch: Partial<Reminder> = {}): Reminder => ({
  id: 'r1',
  user_id: '',
  title: 'أذكار المساء',
  description: '',
  scheduled_at: new Date(2026, 11, 20, 18, 30, 0).toISOString(),
  recurrence: 'daily',
  recurrence_config: {start_date: '2026-12-20'},
  category: 'worship',
  enabled: false,
  created_at: '',
  updated_at: '',
  ...patch,
});

describe('editing a paused reminder keeps it paused', () => {
  beforeEach(() => {
    installMockWindow();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('carries the stored paused state through the draft and back into the saved reminder', () => {
    const draft = draftFromReminder(stored({enabled: false}));
    expect(draft.enabled).toBe(false);
    expect(buildReminder(draft).enabled).toBe(false);
  });

  it('still creates new reminders as enabled', () => {
    expect(emptyDraft().enabled).toBe(true);
    expect(buildReminder(emptyDraft()).enabled).toBe(true);
  });

  it('keeps an enabled reminder enabled', () => {
    const draft = draftFromReminder(stored({enabled: true}));
    expect(buildReminder(draft).enabled).toBe(true);
  });
});

describe('snooze uses the configured minutes and never re-enables a paused alarm', () => {
  beforeEach(() => {
    installMockWindow();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the snooze_minutes setting instead of a hardcoded ten', () => {
    installMockWindow({'rabbani-notif-prefs-v1': JSON.stringify({reminder_settings: {snooze_minutes: 25}})});
    expect(snoozeMinutes()).toBe(25);
    installMockWindow();
    expect(snoozeMinutes()).toBe(10);
  });

  it('clamps the duration to the range the native alert uses', () => {
    expect(clampSnoozeMinutes(0)).toBe(1);
    expect(clampSnoozeMinutes(500)).toBe(120);
    expect(clampSnoozeMinutes(Number.NaN)).toBe(10);
  });

  it('moves only the snooze time, leaving a paused alarm paused', () => {
    const now = new Date(2026, 11, 20, 18, 0, 0);
    const paused = stored({enabled: false, alarm_mode: true});
    const snoozed = applySnooze(paused, 25, now);
    expect(snoozed.enabled).toBe(false);
    expect(snoozed.alarm_mode).toBe(true);
    expect(snoozed.snooze_until).toBe(new Date(now.getTime() + 25 * 60000).toISOString());
    expect(paused.snooze_until).toBeUndefined();
  });

  it('the panel takes the snooze minutes from settings and never forces the alarm on', () => {
    const panel = readFileSync(new URL('./RemindersPanel.tsx', import.meta.url), 'utf8');
    expect(panel).toContain('snoozeMinutes()');
    expect(panel).not.toMatch(/snoozeReminder\([^)]*,\s*10\)/);
    expect(panel).not.toMatch(/enabled:\s*true,\s*snooze_until/);
    expect(panel).not.toMatch(/snooze_until:\s*undefined,\s*enabled:\s*true/);
  });

  it('keeps the local paused state when the server answers with enabled=true', () => {
    const local = stored({enabled: false});
    const fromServer = stored({enabled: true, snooze_until: '2026-12-20T18:25:00.000Z'});
    const merged = mergeSnoozedReminder(fromServer, local);
    expect(merged.enabled).toBe(false);
    expect(merged.snooze_until).toBe('2026-12-20T18:25:00.000Z');
  });
});
