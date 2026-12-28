import type {QuranAsset, QuranBookmark} from '../../quran/types';
import {toArabicNumber} from '../../quran/content';

function parseStamp(value: string | undefined): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

/**
 * Sorts Mushaf bookmarks newest-first so index 0 is always "آخر علامة" (latest bookmark).
 * Equal timestamps preserve existing array order.
 */
export function sortBookmarksNewestFirst(bookmarks: readonly QuranBookmark[]): QuranBookmark[] {
  return bookmarks
    .map((bm, idx) => ({bm, idx, ts: parseStamp(bm.createdAt)}))
    .sort((a, b) => (b.ts !== a.ts ? b.ts - a.ts : a.idx - b.idx))
    .map((entry) => entry.bm);
}

export function getLatestBookmark(bookmarks: readonly QuranBookmark[]): QuranBookmark | null {
  if (bookmarks.length === 0) return null;
  return sortBookmarksNewestFirst(bookmarks)[0] ?? null;
}

export function resolveBookmarkPage(
  bm: QuranBookmark,
  asset: Pick<QuranAsset, 'verses'>,
): number {
  if (typeof bm.page === 'number' && Number.isFinite(bm.page) && bm.page >= 1) {
    return bm.page;
  }
  return asset.verses.find((v) => v.s === bm.surah && v.a === bm.ayah)?.p ?? 1;
}

export function findBookmarksOnPage(
  bookmarks: readonly QuranBookmark[],
  page: number,
  asset: Pick<QuranAsset, 'verses'>,
): QuranBookmark[] {
  return sortBookmarksNewestFirst(bookmarks).filter(
    (bm) => resolveBookmarkPage(bm, asset) === page,
  );
}

/**
 * Inserts or refreshes a bookmark for (surah, ayah) at the very top with the newest timestamp,
 * ensuring it immediately becomes the latest bookmark ("آخر علامة") without duplicates.
 */
export function upsertBookmarkAsLatest(
  list: readonly QuranBookmark[],
  input: Omit<QuranBookmark, 'id' | 'createdAt'> & {id?: string; createdAt?: string},
): QuranBookmark[] {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const id = input.id ?? `bm-${input.surah}-${input.ayah}`;
  const filtered = list.filter(
    (item) => !(item.surah === input.surah && item.ayah === input.ayah),
  );
  const next: QuranBookmark = {
    id,
    surah: input.surah,
    ayah: input.ayah,
    label: input.label,
    name: input.name,
    page: input.page,
    createdAt,
  };
  return sortBookmarksNewestFirst([next, ...filtered]);
}

export function removeBookmarksOnPage(
  list: readonly QuranBookmark[],
  page: number,
  asset: Pick<QuranAsset, 'verses'>,
): QuranBookmark[] {
  return list.filter((bm) => resolveBookmarkPage(bm, asset) !== page);
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatClock(date: Date, isEn: boolean): string {
  const h24 = date.getHours();
  const m = date.getMinutes();
  const h12 = h24 % 12 || 12;
  const mm = String(m).padStart(2, '0');
  if (isEn) {
    return `${h12}:${mm} ${h24 >= 12 ? 'PM' : 'AM'}`;
  }
  return `${toArabicNumber(h12)}:${toArabicNumber(Number(mm[0]))}${toArabicNumber(Number(mm[1]))} ${h24 >= 12 ? 'م' : 'ص'}`;
}

const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** Formats a bookmark's saved timestamp as concise, human-friendly text. */
export function formatBookmarkTime(
  createdAt: string | undefined,
  isEn: boolean,
  now: Date = new Date(),
): string {
  if (!createdAt) return '';
  const ms = Date.parse(createdAt);
  if (!Number.isFinite(ms)) return '';

  const diffMs = now.getTime() - ms;
  if (diffMs >= -60_000 && diffMs < 60_000) {
    return isEn ? 'Just now' : 'الآن';
  }

  const date = new Date(ms);
  if (sameDay(date, now)) {
    return isEn ? `Today · ${formatClock(date, true)}` : `اليوم · ${formatClock(date, false)}`;
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) {
    return isEn
      ? `Yesterday · ${formatClock(date, true)}`
      : `أمس · ${formatClock(date, false)}`;
  }

  const month = isEn ? EN_MONTHS[date.getMonth()] : AR_MONTHS[date.getMonth()];
  const day = isEn ? String(date.getDate()) : toArabicNumber(date.getDate());
  if (date.getFullYear() !== now.getFullYear()) {
    const year = isEn ? String(date.getFullYear()) : toArabicNumber(date.getFullYear());
    return isEn ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;
  }
  return isEn ? `${month} ${day}` : `${day} ${month}`;
}
