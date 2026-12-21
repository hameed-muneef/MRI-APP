// طبقة تخزين واحدة بإصدار مخطط (البند 36).
// الهدف: بدل 92 موضعًا يقرأ localStorage مباشرة كلٌّ بأسلوبه، نمرّ من هنا:
// يُسجَّل لكل مفتاح رقم إصدار في مفتاح وصف واحد، وتُشغَّل الترحيلات مرة واحدة فقط
// عند اختلاف الإصدار. الشكل المحفوظ لكل قيمة لا يتغيّر، فلا تفقد بيانات موجودة.

export const SCHEMA_META_KEY = 'rabbani-schema-v1';

export type SchemaVersions = Record<string, number>;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSchemaVersions(): SchemaVersions {
  const store = storage();
  if (!store) return {};
  try {
    const raw = store.getItem(SCHEMA_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: SchemaVersions = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function schemaVersionOf(key: string): number {
  return readSchemaVersions()[key] ?? 0;
}

export function setSchemaVersion(key: string, version: number): void {
  const store = storage();
  if (!store) return;
  try {
    const versions = readSchemaVersions();
    versions[key] = version;
    store.setItem(SCHEMA_META_KEY, JSON.stringify(versions));
  } catch {
    // التخزين ممتلئ أو محجوب: لا نُفشل العملية الأصلية بسبب الوصف.
  }
}

/** يقرأ قيمة JSON خام. يعيد undefined إذا غاب المفتاح أو كان المحتوى تالفًا. */
export function readJson(key: string): unknown {
  const store = storage();
  if (!store) return undefined;
  try {
    const raw = store.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // نتجاهل أخطاء الحصة هنا؛ المستدعي يتعامل مع الفشل كما كان.
  }
}

/**
 * يطبّق الترحيلات المطلوبة لمفتاح واحد ثم يثبّت إصداره.
 * `migrate(fromVersion, value)` تُعيد القيمة المرحّلة (أو نفسها إن لم يتغيّر شيء).
 */
export function migrateKey(
  key: string,
  targetVersion: number,
  read: () => unknown,
  write: (value: unknown) => void,
  migrate: (fromVersion: number, value: unknown) => unknown,
): {version: number; value: unknown; migrated: boolean} {
  const current = schemaVersionOf(key);
  const value = read();
  if (value === undefined) {
    if (current !== targetVersion) setSchemaVersion(key, targetVersion);
    return {version: targetVersion, value: undefined, migrated: false};
  }
  if (current >= targetVersion) return {version: current, value, migrated: false};
  let next: unknown = value;
  for (let version = current; version < targetVersion; version += 1) {
    next = migrate(version, next);
  }
  write(next);
  setSchemaVersion(key, targetVersion);
  return {version: targetVersion, value: next, migrated: true};
}
