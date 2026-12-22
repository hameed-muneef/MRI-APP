import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {azkarSummaryText, azkarTotals} from './summary';
import type {AzkarCategory} from './types';

const read = (lang: 'ar' | 'en' | 'tr') =>
  JSON.parse(readFileSync(resolve(process.cwd(), `public/azkar/${lang}.json`), 'utf8')) as AzkarCategory[];

describe('أعداد الأذكار في الواجهة', () => {
  it('تتطابق مع بيانات الأصل العربي (132 فئة، 267 ذكرًا)', () => {
    const totals = azkarTotals(read('ar'));
    expect(totals).toEqual({categories: 132, items: 267});
    expect(azkarSummaryText(totals, false)).toContain('132 فئة، 267 ذكرًا ودعاءً');
    expect(azkarSummaryText(totals, true)).toContain('132 categories, 267 authentic adhkar');
  });

  it('الجملة بتتحسب من البيانات مش مكتوبة بالإيد', () => {
    const sample: AzkarCategory[] = [
      {id: 1, category: 'أ', array: [{id: 1, text: 'x', count: 1}, {id: 2, text: 'y', count: 3}]},
      {id: 2, category: 'ب', array: [{id: 3, text: 'z', count: 1}]},
    ];
    const totals = azkarTotals(sample);
    expect(totals).toEqual({categories: 2, items: 3});
    expect(azkarSummaryText(totals, false)).toContain('2 فئة، 3 ذكرًا');
    expect(azkarSummaryText(totals, true)).toContain('2 categories, 3 authentic');
  });

  it('النسخ الإنجليزية والتركية عندها نفس عدد الفئات والأذكار', () => {
    expect(azkarTotals(read('en'))).toEqual({categories: 132, items: 267});
    expect(azkarTotals(read('tr'))).toEqual({categories: 132, items: 267});
  });
});
