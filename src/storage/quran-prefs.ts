// البند 36: تفضيلات قارئ القرآن تمرّ من طبقة التخزين الموحّدة بدل قراءة
// localStorage مباشرة في كل مكوّن. الشكل المحفوظ لم يتغيّر (نص خام كما كان)،
// ويُسجَّل لكل مفتاح إصدار مخطط في مفتاح الوصف، فأي تغيير لاحق في الشكل
// يُهاجَر مرة واحدة على كل جهاز بدل أن يقرأه الكود بصيغتين.

import {migrateKey, schemaVersionOf, setSchemaVersion} from './versioned';

type Store = Pick<Storage, 'getItem' | 'setItem'> | null;

function safeStore(): Store {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** إصدار مخطط كل مفتاح. يزيد عند أي تغيير في شكل القيمة المحفوظة. */
export const QURAN_PREF_VERSIONS = {
  autoScrollSpeed: 1,
  playScope: 1,
  khatmahPace: 1,
  khatmahMaxPage: 1,
  readingMode: 1,
} as const;

function readRaw(key: string, store: Store): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string, store: Store): void {
  try {
    store?.setItem(key, value);
  } catch {
    // الحصة ممتلئة أو التخزين محجوب: لا نُفشل القراءة/الكتابة في الواجهة.
  }
}

/**
 * يقرأ مفتاحًا نصيًا ويثبّت إصداره الحالي. لا يوجد ترحيل بعد (كل الإصدارات 1)،
 * لكن أي إصدار أقدم يمرّ من نفس المسار عند إضافته لاحقًا.
 */
function readVersioned(key: string, store: Store): string | null {
  const target = 1;
  if (schemaVersionOf(key) < target && store) {
    const value = readRaw(key, store);
    if (value === null) setSchemaVersion(key, target);
    else migrateKey(key, target, () => value, next => writeRaw(key, String(next), store), (_from, current) => current);
  }
  return readRaw(key, store);
}

export function readNumber(key: string, fallback: number, isValid: (value: number) => boolean, store: Store = safeStore()): number {
  const raw = readVersioned(key, store);
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && isValid(value) ? value : fallback;
}

export function writeNumber(key: string, value: number, store: Store = safeStore()): void {
  writeRaw(key, String(value), store);
  setSchemaVersion(key, 1);
}

export function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T, store: Store = safeStore()): T {
  const raw = readVersioned(key, store);
  return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

export function writeChoice(key: string, value: string, store: Store = safeStore()): void {
  writeRaw(key, value, store);
  setSchemaVersion(key, 1);
}

// --- تفضيلات محدّدة -----------------------------------------------------------------

const AUTO_SCROLL_KEY = 'quran-autoscroll-speed';
const PLAY_SCOPE_KEY = 'quran-play-scope-v2';
const KHATMAH_PACE_KEY = 'quran-khatmah-pace';
const KHATMAH_MAX_PAGE_KEY = 'quran-khatmah-maxpage';
const READING_MODE_KEY = 'quran-reading-mode';

export const PLAY_SCOPES = ['surah', 'fromHere', 'all'] as const;
export type PlayScope = (typeof PLAY_SCOPES)[number];
export const READING_MODES = ['verse', 'continuous'] as const;
export type ReadingMode = (typeof READING_MODES)[number];

export const DEFAULT_AUTO_SCROLL_SPEED = 240;
export const DEFAULT_KHATMAH_PACE = 10;
export const DEFAULT_KHATMAH_MAX_PAGE = 1;

export function readAutoScrollSpeed(store?: Store): number {
  return readNumber(AUTO_SCROLL_KEY, DEFAULT_AUTO_SCROLL_SPEED, value => value > 0, store === undefined ? safeStore() : store);
}

export function writeAutoScrollSpeed(value: number, store?: Store): void {
  writeNumber(AUTO_SCROLL_KEY, value, store === undefined ? safeStore() : store);
}

export function readPlayScope(store?: Store): PlayScope {
  return readChoice(PLAY_SCOPE_KEY, PLAY_SCOPES, 'fromHere', store === undefined ? safeStore() : store);
}

export function writePlayScope(value: PlayScope, store?: Store): void {
  writeChoice(PLAY_SCOPE_KEY, value, store === undefined ? safeStore() : store);
}

export function readKhatmahPace(store?: Store): number {
  return readNumber(KHATMAH_PACE_KEY, DEFAULT_KHATMAH_PACE, value => value > 0, store === undefined ? safeStore() : store);
}

export function writeKhatmahPace(value: number, store?: Store): void {
  writeNumber(KHATMAH_PACE_KEY, value, store === undefined ? safeStore() : store);
}

export function readKhatmahMaxPage(store?: Store): number {
  return readNumber(KHATMAH_MAX_PAGE_KEY, DEFAULT_KHATMAH_MAX_PAGE, value => value >= 1, store === undefined ? safeStore() : store);
}

export function writeKhatmahMaxPage(value: number, store?: Store): void {
  writeNumber(KHATMAH_MAX_PAGE_KEY, value, store === undefined ? safeStore() : store);
}

export const GHARIB_MODES = ['on', 'off'] as const;
export type GharibMode = (typeof GHARIB_MODES)[number];
const GHARIB_HIGHLIGHT_KEY = 'quran-gharib-highlight-v1';

export function readReadingMode(store?: Store): ReadingMode {
  return readChoice(READING_MODE_KEY, READING_MODES, 'verse', store === undefined ? safeStore() : store);
}

export function writeReadingMode(value: ReadingMode, store?: Store): void {
  writeChoice(READING_MODE_KEY, value, store === undefined ? safeStore() : store);
}

export function readGharibHighlight(store?: Store): boolean {
  return readChoice(GHARIB_HIGHLIGHT_KEY, GHARIB_MODES, 'on', store === undefined ? safeStore() : store) === 'on';
}

export function writeGharibHighlight(enabled: boolean, store?: Store): void {
  writeChoice(GHARIB_HIGHLIGHT_KEY, enabled ? 'on' : 'off', store === undefined ? safeStore() : store);
}
