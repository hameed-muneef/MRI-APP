import {masteryRootSchema} from './quran-mastery/storage';
import {z} from 'zod';
import {prefsSchema,reminderSchema} from './notifications/storage-schema';
import {parseStoredState} from './state-schema';
import {loadFromRaw, type State} from './app-state';
import {installAppearance} from './appearance';
import {installLocale} from './i18n/locale';
import {notifyNativePrefsChanged} from './notifications/native-prayer-scheduler';
import {LOCAL_NOTIFICATIONS_EVENT} from './notifications/local-inbox';

const BACKUP_FORMAT_VERSION = 1;
const BACKUP_APP_ID = 'al-rabbaniyyun-local';
// ذاكرة محتوى القرآن: ليست بيانات مستخدم، تُصدَّر مع النسخة لكن لا تُمسح عند حذف البيانات.
const CONTENT_CACHE_PREFIX = 'quran-content-cache-v1:';

/**
 * مفاتيح بيانات المستخدم المحلية — مصدر واحد يستخدمه التصدير والاستيراد و«حذف كل البيانات».
 * أي مفتاح جديد يحمل بيانات مستخدم لازم يُضاف هنا. اختبار local-backup-keys.test.ts بيفشل
 * لو فيه مفتاح بيتكتب في localStorage ومش مصنّف هنا، عشان مفيش تقدم يضيع بصمت.
 */
export const USER_DATA_KEYS: readonly string[] = [
  // حالة التطبيق الأساسية (بما فيها النسخة القديمة al-rabbani-general-v2)
  'rabbani-v1',
  'al-rabbani-general-v2',
  // الخطط والمهام والالتزام والمحاسبة
  'rabbani-bilquran-plan-v1',
  'rabbani-coach-howto-v2',
  'rabbaniyyun_muhasabah_v1',
  // الإشعارات والمنبهات
  'rabbani-notif-prefs-v1',
  'rabbani-notif-reminders-v1',
  'rabbani-notif-fired-v1',
  'rabbani-local-notifications-v1',
  'rabbani-system-notif-asked-v1',
  // تشخيص محلي: فشل الإشعارات وأخطاء الواجهة (بلا نصوص مستخدم)
  'rabbani-notif-diagnostics-v1',
  'rabbani-js-errors-v1',
  'al-rabbani-reminder-silent-v1',
  'al-rabbani-adhan-adhan_almulla-v1',
  'rabbani-native-prayer-ids-v1',
  'rabbani-native-reminder-ids-v1',
  'rabbani-native-task-ids-v1',
  'rabbani-native-review-ids-v1',
  'rabbani-native-seasonal-ids-v1',
  // الأذان والتلاوة
  'rabbani-adhan-id',
  'rabbani-external-adhan-slot',
  'rabbani-quran-reciters-v1',
  'rabbani-quran-selected-reciter-v1',
  'quran-reciter-id',
  'rabbani.mushaf.sleepTimerFadeOut',
  // الصلاة والقبلة والموقع
  'rabbani-central-location-v1',
  'rabbani-central-location-manual-v1',
  'rabbani-qibla-location-v1',
  'rabbani-location-asked-v1',
  'rabbani-qibla-steps-dismissed-v1',
  'rabbani-prayer-times-v1',
  // الحفظ والإتقان والمصحف
  'rabbani-mastery-v1',
  'rabbani-hifz-v2',
  'rabbani-hifz-v2:quarantine',
  'rabbani-hifz-v2:pre-migration',
  'rabbani-hifz-model-v1',
  'rabbani-mastery-audio-packs-v1',
  'rabbani-mastery-recordings-v1',
  'rabbani-hifz-mushaf-v1',
  'rabbani-bilquran-plan-archive-v1',
  'rabbani-hifz-pending-range-v1',
  'rabbani-verse-notes-v1',
  'rabbani-quran-offline-audio-v1',
  'quran-play-scope-v2',
  'quran-reading-mode',
  'quran-autoscroll-speed',
  'quran-khatmah-pace',
  'quran-khatmah-maxpage',
  'quran-gharib-highlight-v1',
  // الأذكار
  'azkar-counts-v1',
  'azkar-daily-v2',
  'azkar-favorites-v1',
  'azkar-font-v1',
  // المظهر واللغة والاشتراك
  'rabbani-theme-v1',
  'rb.locale.v1',
  'rb.entitlement.v1',
];

// مفاتيح متغيّرة: حالة التطبيق لكل مستخدم على الجهاز، وملفات الحفظ المؤقتة/المعزولة.
const USER_DATA_PREFIXES = ['rabbani-v1-user-', 'rabbani-mastery-v1:'];

const USER_DATA_KEY_SET = new Set(USER_DATA_KEYS);

/**
 * هل هذا المفتاح بيانات مستخدم؟ يشمل القائمة الصريحة، والمفاتيح المتغيّرة المعروفة،
 * وأي مفتاح قديم ببادئة rabbani- (توافق خلفي مع نسخ وبيانات سابقة، فمافيش بيانات تتبقى بصمت).
 */
export function isUserDataKey(key: string): boolean {
  if (USER_DATA_KEY_SET.has(key)) return true;
  if (USER_DATA_PREFIXES.some(prefix => key.startsWith(prefix))) return true;
  return key.startsWith('rabbani-');
}

/** المفاتيح التي تُصدَّر: بيانات المستخدم + ذاكرة محتوى القرآن (كما كان قبل هذا التغيير). */
function isExportableKey(key: string): boolean {
  return isUserDataKey(key) || key.startsWith(CONTENT_CACHE_PREFIX);
}

export type LocalBackupPayload = {
  version: number;
  app: string;
  exportedAt: string;
  storage: Record<string, string>;
};

export type LocalStorageSummary = {
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
  localKeysCount: number;
};

export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage) return null;
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
    }
    if (typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
    return null;
  } catch {
    return null;
  }
}

export async function getLocalStorageSummary(): Promise<LocalStorageSummary> {
  let localKeysCount = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && isExportableKey(key)) {
          localKeysCount += 1;
        }
      }
    }
  } catch { /* ignore */ }

  let persisted: boolean | null = null;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const estimate = await navigator.storage.estimate();
        usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
        quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
      }
    }
  } catch { /* ignore */ }

  return {persisted, usageBytes, quotaBytes, localKeysCount};
}

export function exportLocalBackup(): LocalBackupPayload {
  const storage: Record<string, string> = {};
  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !isExportableKey(key)) continue;
      const value = window.localStorage.getItem(key);
      if (typeof value === 'string') storage[key] = value;
    }
  }
  return {
    version: BACKUP_FORMAT_VERSION,
    app: BACKUP_APP_ID,
    exportedAt: new Date().toISOString(),
    storage,
  };
}

/**
 * يمسح كل بيانات المستخدم المحلية التي تشملها النسخة الاحتياطية (المفاتيح التي تبدأ بـ «rabbani-»).
 * ذاكرة محتوى القرآن (quran-content-cache-v1:) لا تُمسح: ليست بيانات شخصية، ومسحها يعطّل القراءة دون إنترنت.
 * يُعيد المفاتيح التي أُزيلت.
 */
// تبقى هذه المفاتيح عمدًا: معرّفات المنبهات الأصلية يحتاجها المجدوِل لإلغاء المنبهات المجدولة فعلًا
// (حذفها يترك منبهات يتيمة تدق بعد الحذف)، وفهرس التلاوات المحمّلة يرتبط بملفات صوت باقية.
const KEEP_KEYS = new Set([
  'rabbani-native-prayer-ids-v1',
  'rabbani-native-reminder-ids-v1',
  'rabbani-native-task-ids-v1',
  'rabbani-native-review-ids-v1',
  'rabbani-native-seasonal-ids-v1',
  'rabbani-quran-offline-audio-v1',
]);

export function clearLocalData(): string[] {
  const removed: string[] = [];
  if (typeof window === 'undefined' || !window.localStorage) return removed;
  const keys: string[] = [];
  let failed = false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && isUserDataKey(key) && !KEEP_KEYS.has(key)) keys.push(key);
    }
  } catch { failed = true; }
  for (const key of keys) {
    try {
      window.localStorage.removeItem(key);
      removed.push(key);
    } catch { failed = true; }
  }
  // لا نُخفي الفشل: المستدعي يعرض حالة الخطأ بدل رسالة نجاح.
  if (failed) throw new Error('local-data-clear-failed');
  return removed;
}

export type DeletionReport = {
  storageKeys: string[];
  databases: string[];
  caches: string[];
  failed: string[];
};

// قواعد IndexedDB التي يكتب فيها التطبيق. تُضاف إليها أي قاعدة أخرى تُعلن عن نفسها
// عبر indexedDB.databases()، فلا تبقى قاعدة قديمة بعد إعادة التسمية.
const KNOWN_DATABASES = ['rabbani-mastery-recordings-v1', 'rabbani-sounds'];

async function knownDatabases(): Promise<string[]> {
  const names = new Set(KNOWN_DATABASES);
  try {
    const factory = indexedDB as IDBFactory & {databases?: () => Promise<{name?: string}[]>};
    if (typeof factory.databases === 'function') {
      for (const info of await factory.databases()) {
        if (info.name && info.name.startsWith('rabbani')) names.add(info.name);
      }
    }
  } catch { /* غير مدعومة: نكتفي بالأسماء المعروفة */ }
  return [...names];
}

function deleteDatabase(name: string): Promise<boolean> {
  return new Promise(resolve => {
    try {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch { resolve(false); }
  });
}

async function deleteAppCaches(): Promise<{deleted: string[]; failed: string[]}> {
  const deleted: string[] = [];
  const failed: string[] = [];
  if (typeof caches === 'undefined') return {deleted, failed};
  try {
    for (const name of await caches.keys()) {
      if (!name.startsWith('rabbani')) continue;
      if (await caches.delete(name)) deleted.push(name); else failed.push(`cache:${name}`);
    }
  } catch { failed.push('cache'); }
  return {deleted, failed};
}

/**
 * «حذف كل البيانات» في طبقة واحدة: مفاتيح localStorage، وقواعد IndexedDB (التسجيلات
 * والأصوات المخصّصة)، وذاكرات Cache التي نزّلتها التلاوات. يعيد تقريرًا بما حُذف ليُعرض للمستخدم.
 */
export async function deleteAllLocalData(): Promise<DeletionReport> {
  const report: DeletionReport = {storageKeys: [], databases: [], caches: [], failed: []};
  try {
    report.storageKeys = clearLocalData();
  } catch {
    report.failed.push('localstorage');
  }
  // clearLocalData يُبقي فهرس التلاوات المحمّلة عمدًا (المنبهات تحتاجه)، لكن ملفاته تُحذف هنا،
  // فالفهرس بلا ملفات كذب على المستخدم.
  try {
    window.localStorage.removeItem('rabbani-quran-offline-audio-v1');
    if (!report.storageKeys.includes('rabbani-quran-offline-audio-v1')) report.storageKeys.push('rabbani-quran-offline-audio-v1');
  } catch { /* التخزين غير متاح */ }

  for (const name of await knownDatabases()) {
    if (await deleteDatabase(name)) report.databases.push(name); else report.failed.push(`indexeddb:${name}`);
  }
  const cachesReport = await deleteAppCaches();
  report.caches = cachesReport.deleted;
  report.failed.push(...cachesReport.failed);
  return report;
}

export function importLocalBackup(rawJson: string, activeStateKey = 'rabbani-v1'): State | null {
  let parsed: Partial<LocalBackupPayload> | null;
  try {
    parsed = JSON.parse(rawJson) as Partial<LocalBackupPayload> | null;
  } catch {
    // ملف ليس JSON أصلًا: رسالة عربية مفهومة بدل خطأ المحلل بالإنجليزية.
    throw new Error('ملف النسخة الاحتياطية غير صالح أو لا يخص تطبيق الربانيون.');
  }
  if (!parsed || typeof parsed !== 'object' || parsed.app !== BACKUP_APP_ID || parsed.version !== BACKUP_FORMAT_VERSION || typeof parsed.storage !== 'object' || !parsed.storage || Array.isArray(parsed.storage)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو لا يخص تطبيق الربانيون.');
  }

  const entries = Object.entries(parsed.storage).filter(
    ([key, val]) => typeof val === 'string' && isExportableKey(key),
  );
  if (entries.length === 0) {
    throw new Error('لم يُعثر على بيانات قابلة للاستيراد داخل الملف.');
  }

  // Validate all app-state snapshots before writing even a single key.
  for (const [key, value] of entries) {
    if (/^rabbani-v1(?:-user-.+)?$/.test(key)) parseStoredState(value as string);
    if (key==='rabbani-mastery-v1') masteryRootSchema.parse(JSON.parse(value as string));
    if (key==='rabbani-notif-prefs-v1') prefsSchema.parse(JSON.parse(value as string));
    if (key==='rabbani-notif-reminders-v1') z.array(reminderSchema).parse(JSON.parse(value as string));
  }
  const mainRaw = parsed.storage[activeStateKey] ?? parsed.storage['rabbani-v1'] ?? null;
  const restored = mainRaw ? loadFromRaw(mainRaw) : null;
  const previous = entries.map(([key]) => [key, window.localStorage.getItem(key)] as const);
  try {
    for (const [key, value] of entries) window.localStorage.setItem(key, value as string);
    // A backup from a different storage key must also survive a reload.
    if (mainRaw && !entries.some(([key]) => key === activeStateKey)) {
      previous.push([activeStateKey, window.localStorage.getItem(activeStateKey)]);
      window.localStorage.setItem(activeStateKey, mainRaw);
    }
  } catch (error) {
    for (const [key, value] of previous) {
      try {if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value)} catch { /* original quota failure wins */ }
    }
    throw error;
  }

  installAppearance();
  installLocale();
  notifyNativePrefsChanged();
  window.dispatchEvent(new CustomEvent(LOCAL_NOTIFICATIONS_EVENT));
  if(entries.some(([key])=>key==='rabbani-mastery-v1'))window.dispatchEvent(new Event('rabbani-mastery-changed'));

  return restored;
}

export function formatStorageBytes(bytes: number | null, isEn = false): string {
  if (bytes === null || !Number.isFinite(bytes)) return isEn ? 'Unavailable' : 'غير متاح';
  if (bytes < 1024) return isEn ? `${bytes} B` : `${bytes} بايت`;
  if (bytes < 1024 * 1024) return isEn ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024).toFixed(1)} ك.ب`;
  return isEn ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${(bytes / (1024 * 1024)).toFixed(2)} م.ب`;
}
