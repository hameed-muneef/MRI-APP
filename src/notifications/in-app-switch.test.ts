import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';

// مفتاح «تفعيل الإشعارات داخل المنصة»: يوقف التسليم داخل التطبيق فعلًا، ويُقرأ من
// المرآة المحلية التي تكتبها صفحة الحساب.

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
  const mockWindow = {
    localStorage: mockLocalStorage,
    dispatchEvent() {
      return true;
    },
  };
  vi.stubGlobal('window', mockWindow);
  vi.stubGlobal('CustomEvent', class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  });
  return store;
}

vi.mock('../auth', () => ({authClient: null}));

import {IN_APP_NOTIFICATIONS_KEY, isInAppNotificationsEnabled, setInAppNotificationsEnabled} from './in-app-switch';
import {recordNotification} from './delivery';
import {listLocalNotifications} from './local-inbox';

describe('in-app notifications switch', () => {
  beforeEach(() => {
    installMockWindow();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is on unless it was switched off', () => {
    expect(isInAppNotificationsEnabled()).toBe(true);
    setInAppNotificationsEnabled(false);
    expect(isInAppNotificationsEnabled()).toBe(false);
    setInAppNotificationsEnabled(true);
    expect(isInAppNotificationsEnabled()).toBe(true);
  });

  it('treats an unreadable or missing value as on', () => {
    expect(isInAppNotificationsEnabled(null)).toBe(true);
    expect(isInAppNotificationsEnabled({getItem: () => { throw new Error('blocked'); }, setItem: () => {}})).toBe(true);
  });

  it('is written by the account page switch and read by the live watcher', () => {
    const profile = readFileSync(new URL('../features/account/ProfileView.tsx', import.meta.url), 'utf8');
    expect(profile).toContain('setInAppNotificationsEnabled');

    const watcher = readFileSync(new URL('./LiveNotifications.tsx', import.meta.url), 'utf8');
    expect(watcher).toContain('isInAppNotificationsEnabled');
    // كل تنبيه عائم داخل التطبيق يمر من المفتاح، فلا يظهر شيء وهو مغلق.
    const gated = watcher.match(/channel === 'both' && inApp/g) ?? [];
    const ungated = watcher.match(/channel === 'both'(?! && inApp)/g) ?? [];
    expect(gated.length).toBe(6);
    expect(ungated).toEqual([]);
  });

  it('stops in-app delivery: nothing new reaches the notification centre while it is off', async () => {
    await recordNotification('reminder', 'تذكير', 'نص');
    expect(listLocalNotifications()).toHaveLength(1);

    setInAppNotificationsEnabled(false);
    expect(window.localStorage.getItem(IN_APP_NOTIFICATIONS_KEY)).toBe('off');
    const written = await recordNotification('reminder', 'تذكير آخر', 'نص');
    expect(written).toBe(false);
    expect(listLocalNotifications()).toHaveLength(1);
  });
});
