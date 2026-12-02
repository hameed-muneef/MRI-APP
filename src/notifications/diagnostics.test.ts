import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearNotifFailures,
  latestNotifFailure,
  noteNotifFailure,
  notifFailureText,
  readNotifFailures,
} from './diagnostics';

const KEY = 'rabbani-notif-diagnostics-v1';

function installMockStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const mock = {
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
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {localStorage: mock},
  });
  return store;
}

describe('تشخيص فشل الإشعارات', () => {
  beforeEach(() => {
    installMockStorage();
  });

  afterEach(() => {
    clearNotifFailures();
  });

  it('يسجّل أحدث فشل ويصفه بجملة عربية مفهومة', () => {
    expect(latestNotifFailure()).toBeNull();
    noteNotifFailure('schedule');
    const failure = latestNotifFailure();
    expect(failure?.kind).toBe('schedule');
    const text = notifFailureText(failure!);
    expect(text).toContain('ما قدرناش نجدول منبه');
    expect(text).not.toContain('schedule');
  });

  it('يحتفظ بآخر خمسين حدثًا فقط', () => {
    for (let i = 0; i < 60; i += 1) noteNotifFailure('reminders-save');
    expect(readNotifFailures()).toHaveLength(50);
  });

  it('الحذف يمسح كل الأحداث', () => {
    noteNotifFailure('sound-preview');
    expect(readNotifFailures()).toHaveLength(1);
    clearNotifFailures();
    expect(readNotifFailures()).toHaveLength(0);
    expect(globalThis.window.localStorage.getItem(KEY)).toBeNull();
  });
});
