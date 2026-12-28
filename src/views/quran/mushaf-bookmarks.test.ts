import {describe, expect, it} from 'vitest';
import type {QuranBookmark, QuranVerse} from '../../quran/types';
import {
  findBookmarksOnPage,
  formatBookmarkTime,
  getLatestBookmark,
  removeBookmarksOnPage,
  resolveBookmarkPage,
  sortBookmarksNewestFirst,
  upsertBookmarkAsLatest,
} from './mushaf-bookmarks';

const sampleAsset = {
  verses: [
    {s: 1, a: 1, j: 1, p: 1, h: 1, t: '', e: ''},
    {s: 2, a: 255, j: 3, p: 42, h: 9, t: '', e: ''},
    {s: 18, a: 1, j: 15, p: 293, h: 30, t: '', e: ''},
    {s: 18, a: 10, j: 15, p: 294, h: 30, t: '', e: ''},
  ] as QuranVerse[],
};

const mk = (
  id: string,
  surah: number,
  ayah: number,
  page: number | undefined,
  createdAt: string,
): QuranBookmark => ({
  id,
  surah,
  ayah,
  label: `${surah}:${ayah}`,
  name: `${surah} · ${ayah}`,
  page,
  createdAt,
});

describe('mushaf-bookmarks helpers', () => {
  it('sorts bookmarks newest-first and returns the newest as latest bookmark', () => {
    const older = mk('bm-1', 1, 1, 1, '2026-12-20T08:00:00.000Z');
    const newest = mk('bm-3', 18, 1, 293, '2026-12-27T09:30:00.000Z');
    const middle = mk('bm-2', 2, 255, 42, '2026-12-24T12:00:00.000Z');

    const sorted = sortBookmarksNewestFirst([older, middle, newest]);
    expect(sorted.map((b) => b.id)).toEqual(['bm-3', 'bm-2', 'bm-1']);
    expect(getLatestBookmark([older, middle, newest])?.id).toBe('bm-3');
    expect(getLatestBookmark([])).toBeNull();
  });

  it('promotes a re-saved bookmark to latest without creating duplicates', () => {
    const older = mk('bm-2-255', 2, 255, 42, '2026-12-20T08:00:00.000Z');
    const recent = mk('bm-18-1', 18, 1, 293, '2026-12-25T10:00:00.000Z');

    const next = upsertBookmarkAsLatest([recent, older], {
      surah: 2,
      ayah: 255,
      label: 'البقرة: ٢٥٥',
      name: 'آية الكرسي',
      page: 42,
      createdAt: '2026-12-27T11:00:00.000Z',
    });

    expect(next).toHaveLength(2);
    expect(next[0].surah).toBe(2);
    expect(next[0].ayah).toBe(255);
    expect(next[0].name).toBe('آية الكرسي');
    expect(next[1].id).toBe('bm-18-1');
  });

  it('resolves legacy bookmarks missing a stored page number and toggles by page', () => {
    const legacy = mk('bm-legacy', 2, 255, undefined, '2026-12-22T08:00:00.000Z');
    const other = mk('bm-18-1', 18, 1, 293, '2026-12-27T08:00:00.000Z');

    expect(resolveBookmarkPage(legacy, sampleAsset)).toBe(42);
    expect(findBookmarksOnPage([legacy, other], 42, sampleAsset)).toHaveLength(1);

    const afterRemove = removeBookmarksOnPage([legacy, other], 42, sampleAsset);
    expect(afterRemove.map((b) => b.id)).toEqual(['bm-18-1']);
  });

  it('formats bookmark saved timestamps cleanly in Arabic and English', () => {
    const now = new Date(2026, 11, 27, 14, 30, 0);
    const justNow = new Date(2026, 11, 27, 14, 29, 40).toISOString();
    const earlierToday = new Date(2026, 11, 27, 9, 5, 0).toISOString();
    const yesterday = new Date(2026, 11, 26, 20, 15, 0).toISOString();
    const older = new Date(2026, 11, 20, 10, 0, 0).toISOString();

    expect(formatBookmarkTime(justNow, false, now)).toBe('الآن');
    expect(formatBookmarkTime(justNow, true, now)).toBe('Just now');
    expect(formatBookmarkTime(earlierToday, false, now)).toContain('اليوم');
    expect(formatBookmarkTime(earlierToday, true, now)).toContain('Today');
    expect(formatBookmarkTime(yesterday, false, now)).toContain('أمس');
    expect(formatBookmarkTime(yesterday, true, now)).toContain('Yesterday');
    expect(formatBookmarkTime(older, false, now)).toBe('٢٠ ديسمبر');
    expect(formatBookmarkTime(older, true, now)).toBe('Dec 20');
  });
});
