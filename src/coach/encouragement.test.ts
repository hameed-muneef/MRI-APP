import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {ENCOURAGEMENT_ENTRIES} from './encouragement-data';
import {ayahLabel, generalPool, latenessState, pickEntry, resolveEncouragement} from './encouragement';

const asset = JSON.parse(readFileSync('public/quran/quran-hafs-uthmani.json', 'utf8')) as {
  surahs: {n: number; name: string; ename: string}[];
  verses: {s: number; a: number; t: string}[];
};

describe('كل بند في ملف التشجيع له مرجع حقيقي في ملف القرآن', () => {
  for (const entry of ENCOURAGEMENT_ENTRIES) {
    it(`${entry.id} → ${entry.surah}:${entry.ayahs.join(',')}`, () => {
      const expected = entry.ayahs.map(ayah => {
        const match = asset.verses.filter(v => v.s === entry.surah && v.a === ayah);
        expect(match).toHaveLength(1);
        return match[0].t;
      }).join(' ');
      const resolved = resolveEncouragement(entry, asset as never);
      expect(resolved).not.toBeNull();
      // مقارنة حرف بحرف مع ملف القرآن داخل التطبيق
      const stored = [...(resolved?.text ?? '')];
      const source = [...expected];
      const firstDiff = stored.findIndex((ch, i) => ch !== source[i]);
      expect({lenStored: stored.length, lenSource: source.length, firstDiff}).toEqual({
        lenStored: source.length,
        lenSource: source.length,
        firstDiff: -1,
      });
      expect(resolved?.text).toBe(expected);
      expect(resolved?.surahNameAr).toBe(asset.surahs.find(s => s.n === entry.surah)?.name);
    });
  }
});

describe('سطر الحث', () => {
  it('من غير علامات اقتباس ولا نسبة لأي قول', () => {
    for (const entry of ENCOURAGEMENT_ENTRIES) {
      for (const line of [entry.lineAr, entry.lineEn]) {
        expect(line).not.toMatch(/["“”«»']/);
        expect(line).not.toMatch(/قال الله|قال رسول|قال النبي|رواه|حديث|رضي الله عنه|Bukhari|Muslim/);
      }
      expect([...entry.lineAr].length).toBeLessThanOrEqual(90);
    }
  });
});

describe('سطر الحث بيتعرض من غير نسبة', () => {
  it('مفيش اسم مؤلف ولا كتاب ولا صفحة في النص المعروض', () => {
    for (const entry of ENCOURAGEMENT_ENTRIES) {
      for (const line of [entry.lineAr, entry.lineEn]) {
        expect(line).not.toMatch(/ابن (الجوزي|القيم|كثير|تيمية)/);
        expect(line).not.toMatch(/صيد الخاطر|الفوائد|ص\s*\d+|صفحة/);
        expect(line).not.toMatch(/رحمه الله|رحمهم الله/);
      }
    }
  });
});

describe('اختيار البند', () => {
  it('حالة التأخير حسب المدة', () => {
    expect(latenessState({behindDays: 2, overloaded: false})).toBeNull();
    expect(latenessState({behindDays: 3, overloaded: false})).toBe('behind3');
    expect(latenessState({behindDays: 10, overloaded: false})).toBe('longAbsence');
    expect(latenessState({behindDays: 45, overloaded: false})).toBe('afraidRestart');
    expect(latenessState({behindDays: 45, overloaded: true})).toBe('overloaded');
  });

  it('لو مش متأخر بيدور على القائمة العامة', () => {
    const pool = generalPool();
    const a = pickEntry({behindDays: 0, overloaded: false, openCount: 0});
    const b = pickEntry({behindDays: 0, overloaded: false, openCount: 1});
    if (pool.length > 1) {
      expect(a.state).toBe('general');
      expect(b.state).toBe('general');
      expect(a.id).not.toBe(b.id);
    } else {
      // القائمة العامة لسه بتتعبّى: الدوران بيحصل على الموجود بدل ما يفضل فاضي
      expect(a.id).not.toBe(b.id);
    }
  });

  it('لو متأخر بياخد بند الحالة', () => {
    expect(pickEntry({behindDays: 4, overloaded: false, openCount: 7}).state).toBe('behind3');
    expect(pickEntry({behindDays: 60, overloaded: false, openCount: 7}).state).toBe('afraidRestart');
  });

  it('تسمية الآية', () => {
    expect(ayahLabel([5, 6], false)).toBe('٥–٦');
    expect(ayahLabel([69], true)).toBe('69');
  });
});
