import {describe, expect, it} from 'vitest';
import type {QuranSurah} from '../../quran/types';
import {filterSurahs, resolveCurrentSurah} from './SurahPickerSheet';

const SAMPLE_SURAHS: QuranSurah[] = [
  {n: 1, name: 'الفاتحة', ename: 'Al-Fatihah', ayahs: 7, type: 'مكية', order: 5},
  {n: 2, name: 'البقرة', ename: 'Al-Baqarah', ayahs: 286, type: 'مدنية', order: 87},
  {n: 18, name: 'الكهف', ename: 'Al-Kahf', ayahs: 110, type: 'مكية', order: 69},
  {n: 36, name: 'يس', ename: 'Ya-Sin', ayahs: 83, type: 'مكية', order: 41},
  {n: 67, name: 'الملك', ename: 'Al-Mulk', ayahs: 30, type: 'مكية', order: 77},
  {n: 112, name: 'الإخلاص', ename: 'Al-Ikhlas', ayahs: 4, type: 'مكية', order: 22},
  {n: 113, name: 'الفلق', ename: 'Al-Falaq', ayahs: 5, type: 'مكية', order: 20},
  {n: 114, name: 'الناس', ename: 'An-Nas', ayahs: 6, type: 'مكية', order: 21},
];

describe('SurahPickerSheet helpers', () => {
  it('returns all surahs when query is empty', () => {
    expect(filterSurahs(SAMPLE_SURAHS, '   ')).toHaveLength(SAMPLE_SURAHS.length);
  });

  it('matches Arabic names with or without leading سورة / ال / hamza', () => {
    expect(filterSurahs(SAMPLE_SURAHS, 'كهف').map(s => s.n)).toEqual([18]);
    expect(filterSurahs(SAMPLE_SURAHS, 'سورة الكهف').map(s => s.n)).toEqual([18]);
    expect(filterSurahs(SAMPLE_SURAHS, 'الاخلاص').map(s => s.n)).toEqual([112]);
    expect(filterSurahs(SAMPLE_SURAHS, 'يس').map(s => s.n)).toEqual([36]);
  });

  it('matches English transliteration names', () => {
    expect(filterSurahs(SAMPLE_SURAHS, 'kahf').map(s => s.n)).toEqual([18]);
    expect(filterSurahs(SAMPLE_SURAHS, 'Al-Mulk').map(s => s.n)).toEqual([67]);
  });

  it('matches both Latin and Arabic-Indic surah numbers with exact match first', () => {
    expect(filterSurahs(SAMPLE_SURAHS, '18').map(s => s.n)).toEqual([18]);
    expect(filterSurahs(SAMPLE_SURAHS, '١١٤').map(s => s.n)).toEqual([114]);
    expect(filterSurahs(SAMPLE_SURAHS, '1')[0].n).toBe(1);
  });

  it('preserves mid-page preferred surah (e.g. An-Nas on page 604) and falls back when scrolling away', () => {
    const page604 = [{s: 112}, {s: 113}, {s: 114}];
    expect(resolveCurrentSurah(page604, 114)).toBe(114);
    expect(resolveCurrentSurah(page604, 113)).toBe(113);
    expect(resolveCurrentSurah(page604, null)).toBe(112);

    const page1 = [{s: 1}];
    expect(resolveCurrentSurah(page1, 114)).toBe(1);
  });
});
