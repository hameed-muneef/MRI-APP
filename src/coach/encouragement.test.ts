import {describe, expect, it} from 'vitest';
import {ENCOURAGEMENT_LINES, isoWeekKey, pickEncouragementLine, shouldShowEncouragement} from './encouragement';

describe('سطور التشجيع', () => {
  it('عددها بين ٨ و١٠', () => {
    expect(ENCOURAGEMENT_LINES.length).toBeGreaterThanOrEqual(8);
    expect(ENCOURAGEMENT_LINES.length).toBeLessThanOrEqual(10);
  });

  it('من غير علامات اقتباس ولا نسبة لقول ولا نص ديني منسوب', () => {
    for (const line of ENCOURAGEMENT_LINES) {
      expect(line).not.toMatch(/["“”«»']/);
      expect(line).not.toMatch(/قال الله|قال رسول|قال النبي|رواه|حديث|رضي الله عنه|آية|سورة/);
    }
  });

  it('قصيرة ومفيش تكرار', () => {
    for (const line of ENCOURAGEMENT_LINES) expect([...line].length).toBeLessThanOrEqual(80);
    expect(new Set(ENCOURAGEMENT_LINES).size).toBe(ENCOURAGEMENT_LINES.length);
  });
});

describe('بوابة الظهور', () => {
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

  it('السطر بيتغير مع الأسبوع', () => {
    const a = pickEncouragementLine(new Date(2026, 11, 8));
    const b = pickEncouragementLine(new Date(2026, 11, 15));
    expect(ENCOURAGEMENT_LINES).toContain(a);
    expect(ENCOURAGEMENT_LINES).toContain(b);
    expect(a).not.toBe(b);
  });
});
