import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {ENCOURAGEMENT_ENTRIES} from './encouragement-data';
import {ayahLabel, generalPool, latenessState, pickEntry, resolveEncouragement} from './encouragement';

const asset = JSON.parse(readFileSync('public/quran/quran-hafs-uthmani.json', 'utf8')) as {
  surahs: {n: number; name: string; ename: string}[];
  verses: {s: number; a: number; t: string}[];
};

const verseEntries = ENCOURAGEMENT_ENTRIES.filter(entry => entry.surah && entry.ayahs?.length);
const lineEntries = ENCOURAGEMENT_ENTRIES.filter(entry => !entry.surah);

describe('ملف المحتوى', () => {
  it('فيه ١٠٣ بند موزّعين على الحالات', () => {
    const count = (state: string) => ENCOURAGEMENT_ENTRIES.filter(entry => entry.state === state).length;
    expect(ENCOURAGEMENT_ENTRIES).toHaveLength(103);
    expect(count('general')).toBe(61);
    expect(count('behind3')).toBe(10);
    expect(count('behindWeek')).toBe(12);
    expect(count('restartFear')).toBe(12);
    expect(count('loadBigger')).toBe(8);
    expect(lineEntries).toHaveLength(19);
    expect(verseEntries).toHaveLength(84);
  });

  it('كل بند له سطر عربي وإنجليزي', () => {
    for (const entry of ENCOURAGEMENT_ENTRIES) {
      expect(entry.lineAr.trim().length).toBeGreaterThan(0);
      expect(entry.lineEn.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('كل آية مطابقة لملف القرآن داخل التطبيق حرف بحرف', () => {
  for (const entry of verseEntries) {
    it(`${entry.surah}:${entry.ayahs?.join(',')}`, () => {
      const expected = (entry.ayahs ?? []).map(ayah => {
        const match = asset.verses.filter(verse => verse.s === entry.surah && verse.a === ayah);
        expect(match).toHaveLength(1);
        return match[0].t;
      }).join(' ');
      const resolved = resolveEncouragement(entry, asset as never);
      expect(resolved).not.toBeNull();
      const stored = [...(resolved?.text ?? '')];
      const source = [...expected];
      const firstDiff = stored.findIndex((ch, index) => ch !== source[index]);
      expect({lenStored: stored.length, lenSource: source.length, firstDiff}).toEqual({
        lenStored: source.length,
        lenSource: source.length,
        firstDiff: -1,
      });
      expect(resolved?.text).toBe(expected);
      expect(resolved?.surahNameAr).toBe(asset.surahs.find(item => item.n === entry.surah)?.name);
    });
  }
});

describe('بنود الحث من غير نسبة', () => {
  it('بتترجع من غير نص آية ومن غير اسم مؤلف أو كتاب في السطر', () => {
    for (const entry of lineEntries) {
      const resolved = resolveEncouragement(entry, asset as never);
      expect(resolved?.text).toBeUndefined();
      for (const line of [entry.lineAr, entry.lineEn]) {
        expect(line).not.toMatch(/["“”«»']/);
        expect(line).not.toMatch(/ابن (الجوزي|القيم|كثير|تيمية)|صيد الخاطر|الفوائد|ص\s*\d+/);
        expect(line).not.toMatch(/قال الله|قال رسول|رواه|حديث/);
      }
    }
  });

  it('كل بند حث له مؤلف معروف، والمؤلف من غير اسم كتاب ولا صفحة', () => {
    for (const entry of lineEntries) {
      const resolved = resolveEncouragement(entry, asset as never);
      expect(resolved?.authorAr).toMatch(/^ابن (الجوزي|القيم)$/);
      expect(resolved?.authorAr).not.toMatch(/صيد الخاطر|الفوائد|ص\s*\d+/);
    }
  });

  it('كل سطور الآيات كذلك من غير نسبة ولا علامات اقتباس', () => {
    for (const entry of verseEntries) {
      for (const line of [entry.lineAr, entry.lineEn]) {
        expect(line).not.toMatch(/["“”«»']/);
        expect(line).not.toMatch(/ابن (الجوزي|القيم)|صيد الخاطر|الفوائد/);
      }
    }
  });
});

describe('اختيار البند', () => {
  it('حالة التأخير حسب المدة', () => {
    expect(latenessState({behindDays: 2, overloaded: false})).toBeNull();
    expect(latenessState({behindDays: 3, overloaded: false})).toBe('behind3');
    expect(latenessState({behindDays: 10, overloaded: false})).toBe('behindWeek');
    expect(latenessState({behindDays: 45, overloaded: false})).toBe('restartFear');
    expect(latenessState({behindDays: 45, overloaded: true})).toBe('loadBigger');
  });

  it('لو مش متأخر بيدور على القائمة العامة', () => {
    const pool = generalPool();
    const first = pickEntry({behindDays: 0, overloaded: false, openCount: 0});
    const second = pickEntry({behindDays: 0, overloaded: false, openCount: 1});
    const wrapped = pickEntry({behindDays: 0, overloaded: false, openCount: pool.length});
    expect(first.state).toBe('general');
    expect(second.state).toBe('general');
    expect(first.id).not.toBe(second.id);
    expect(wrapped.id).toBe(first.id);
  });

  it('لو متأخر بياخد بند الحالة', () => {
    expect(pickEntry({behindDays: 4, overloaded: false, openCount: 0}).state).toBe('behind3');
    expect(pickEntry({behindDays: 10, overloaded: false, openCount: 3}).state).toBe('behindWeek');
    expect(pickEntry({behindDays: 60, overloaded: false, openCount: 7}).state).toBe('restartFear');
    expect(pickEntry({behindDays: 60, overloaded: true, openCount: 7}).state).toBe('loadBigger');
  });

  it('تسمية الآية', () => {
    expect(ayahLabel([5, 6], false)).toBe('٥–٦');
    expect(ayahLabel([69], true)).toBe('69');
  });
});
