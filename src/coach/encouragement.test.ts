import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {
  ENCOURAGEMENTS,
  ayahLabel,
  isoWeekKey,
  pickEncouragement,
  pickEncouragementState,
  shouldShowEncouragement,
} from './encouragement';

const asset = JSON.parse(readFileSync('public/quran/quran-hafs-uthmani.json', 'utf8')) as {
  verses: {s: number; a: number; t: string}[];
};

describe('الآيات مطابقة لملف القرآن في التطبيق حرف بحرف', () => {
  for (const item of ENCOURAGEMENTS) {
    it(`${item.state}: ${item.surah}:${item.ayahs.join(',')}`, () => {
      const source = item.ayahs.map(ayah => {
        const match = asset.verses.filter(v => v.s === item.surah && v.a === ayah);
        expect(match).toHaveLength(1);
        return match[0].t;
      }).join(' ');
      const stored = [...item.text];
      const expected = [...source];
      const firstDiff = stored.findIndex((ch, i) => ch !== expected[i]);
      expect({lenStored: stored.length, lenSource: expected.length, firstDiff}).toEqual({
        lenStored: expected.length,
        lenSource: expected.length,
        firstDiff: -1,
      });
      expect(item.text).toBe(source);
    });
  }
});

describe('سطر الحث', () => {
  it('من غير علامات اقتباس ولا نسبة لأي قول', () => {
    for (const item of ENCOURAGEMENTS) {
      for (const line of [item.lineAr, item.lineEn]) {
        expect(line).not.toMatch(/["“”«»']/);
        expect(line).not.toMatch(/قال الله|قال رسول|قال النبي|رواه|حديث|رضي الله عنه|Bukhari|Muslim/);
      }
      expect([...item.lineAr].length).toBeLessThanOrEqual(90);
    }
  });

  it('أربع حالات مختلفة، كل واحدة ليها آية', () => {
    expect(ENCOURAGEMENTS).toHaveLength(4);
    expect(new Set(ENCOURAGEMENTS.map(i => i.state)).size).toBe(4);
    expect(new Set(ENCOURAGEMENTS.map(i => `${i.surah}:${i.ayahs.join(',')}`)).size).toBe(4);
  });
});

describe('البوابة والحالة', () => {
  it('isoWeekKey', () => {
    expect(isoWeekKey(new Date(2026, 11, 8))).toBe('2026-W50');
    expect(isoWeekKey(new Date(2026, 11, 14))).toBe('2026-W51');
    expect(isoWeekKey(new Date(2026, 11, 1))).toBe('2026-W49');
  });

  it('مش بيظهر قبل ٣ أيام تأخير', () => {
    expect(shouldShowEncouragement({behindDays: 2, now: new Date(2026, 11, 8), lastShownWeek: null})).toBe(false);
    expect(shouldShowEncouragement({behindDays: 3, now: new Date(2026, 11, 8), lastShownWeek: null})).toBe(true);
  });

  it('مرة واحدة في الأسبوع', () => {
    expect(shouldShowEncouragement({behindDays: 5, now: new Date(2026, 11, 8), lastShownWeek: '2026-W50'})).toBe(false);
    expect(shouldShowEncouragement({behindDays: 5, now: new Date(2026, 11, 8), lastShownWeek: '2026-W49'})).toBe(true);
  });

  it('اختيار الحالة', () => {
    expect(pickEncouragementState({behindDays: 3, overloaded: false})).toBe('behind3');
    expect(pickEncouragementState({behindDays: 10, overloaded: false})).toBe('longAbsence');
    expect(pickEncouragementState({behindDays: 45, overloaded: false})).toBe('afraidRestart');
    expect(pickEncouragementState({behindDays: 45, overloaded: true})).toBe('overloaded');
    expect(pickEncouragement({behindDays: 4, overloaded: false}).state).toBe('behind3');
  });

  it('تسمية الآية', () => {
    expect(ayahLabel([5, 6], false)).toBe('٥–٦');
    expect(ayahLabel([69], true)).toBe('69');
  });
});
