import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {USER_DATA_KEYS, clearLocalData, exportLocalBackup, isUserDataKey} from './local-backup';

// الغرض: أي بيانات مستخدم على الجهاز لازم تكون في النسخة الاحتياطية وفي «حذف كل البيانات».
// قبل هذا الاختبار كانت المفاتيح اللي مش ببادئة rabbani- (azkar-counts-v1، quran-*، rb.entitlement.v1)
// تفوت الاتنين: تقدم الأذكار يضيع عند تغيير الجهاز، ويفضل على الجهاز بعد الحذف.

function installMockWindow(seed: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(seed));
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
  };
  (globalThis as unknown as {window: unknown}).window = {localStorage: mockLocalStorage};
  return store;
}

// مفاتيح تُبقى عند الحذف عمدًا (معرّفات المنبهات المجدولة وفهرس التلاوات).
const KEPT_ON_CLEAR = new Set([
  'rabbani-native-prayer-ids-v1',
  'rabbani-native-reminder-ids-v1',
  'rabbani-native-task-ids-v1',
  'rabbani-native-review-ids-v1',
  'rabbani-native-seasonal-ids-v1',
  'rabbani-quran-offline-audio-v1',
]);

// مفاتيح مش بيانات مستخدم ولا بتتخزن في localStorage أصلًا.
const IGNORED_KEYS = new Set([
  'workbox-precache-v2', // كاش الـservice worker
  'rabbani-open-notif-section', // sessionStorage فقط
  'rb.coach.launchCount.v1', // عدّاد فتحات التطبيق لتنويع الحكم تلقائيًا
  'rb.coach.sessionSeed.v1', // بذرة الجلسة في sessionStorage فقط
  'seed_cleanup_v1_done', // علامة تشغيل ترحيل تنظيف البيانات التجريبية مرة واحدة فقط
  'seed_cleanup_tracks_v2_done', // علامة تشغيل مسح المسارات القديمة لمرة واحدة عند التحديث
  'clean_slate_v3_done', // علامة التصفير النظيف لمرة واحدة في هذا الإصدار فقط
  'rb_azkar_target_cat', // sessionStorage فقط لفتح باب أذكار محدد من الرئيسية
]);

describe('قائمة مفاتيح بيانات المستخدم', () => {
  beforeEach(() => installMockWindow());
  afterEach(() => {
    delete (globalThis as unknown as {window?: unknown}).window;
  });

  it('كل مفتاح في القائمة بيتصدّر في النسخة الاحتياطية', () => {
    const seed: Record<string, string> = {};
    for (const key of USER_DATA_KEYS) seed[key] = 'v';
    installMockWindow(seed);
    const backup = exportLocalBackup();
    const missing = USER_DATA_KEYS.filter(key => !(key in backup.storage));
    expect(missing).toEqual([]);
  });

  it('كل مفتاح في القائمة بيتحذف في «حذف كل البيانات» ما عدا المفاتيح المحفوظة عمدًا', () => {
    const seed: Record<string, string> = {};
    for (const key of USER_DATA_KEYS) seed[key] = 'v';
    const store = installMockWindow(seed);
    const removed = new Set(clearLocalData());
    const notRemoved = USER_DATA_KEYS.filter(key => !KEPT_ON_CLEAR.has(key) && !removed.has(key));
    expect(notRemoved).toEqual([]);
    for (const key of USER_DATA_KEYS) {
      if (KEPT_ON_CLEAR.has(key)) expect(store.has(key)).toBe(true);
      else expect(store.has(key)).toBe(false);
    }
  });

  it('بيانات مش ببادئة rabbani- بتتصدّر وبتتحذف (azkar-counts-v1، quran-*، rb.entitlement.v1)', () => {
    const seed = {
      'azkar-counts-v1': '{"sabah":3}',
      'quran-play-scope-v2': 'surah',
      'quran-reading-mode': 'continuous',
      'rb.entitlement.v1': '{"premium":true}',
    };
    const store = installMockWindow(seed);
    const backup = exportLocalBackup();
    expect(Object.keys(backup.storage).sort()).toEqual(Object.keys(seed).sort());
    clearLocalData();
    expect(store.size).toBe(0);
  });

  it('أي مفتاح جديد يُكتب في localStorage لازم يكون مصنّف (حماية من نسيان مفتاح)', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry) && !/\.test\./.test(entry)) files.push(full);
      }
    };
    walk('src');
    const found = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      if (!source.includes('localStorage')) continue;
      for (const match of source.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*'([^']+)'/g)) found.add(match[1]);
      for (const match of source.matchAll(/(?:const|let)\s+\w*(?:KEY|STORAGE)\w*\s*=\s*'([^']+)'/g)) found.add(match[1]);
    }
    const unclassified = [...found].filter(
      key => !isUserDataKey(key) && !key.startsWith('quran-content-cache-v1:') && !IGNORED_KEYS.has(key),
    );
    // لو ظهر مفتاح هنا: أضفه إلى USER_DATA_KEYS في local-backup.ts إن كان بيانات مستخدم،
    // أو إلى IGNORED_KEYS هنا إن كان كاش/جلسة فقط.
    expect(unclassified).toEqual([]);
  });
});
