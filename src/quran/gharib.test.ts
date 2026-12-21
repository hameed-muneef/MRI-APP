import {describe, expect, it} from 'vitest';
import {buildGharibIndex, normalizeGharibStem, tokenizeAyahWithGharib} from './gharib';
import type {WordMeaningsData} from './content-api';

describe('gharib index and Uthmani tokenization', () => {
  const sampleData: WordMeaningsData = {
    '33:10': [
      ['إذ', 'ظرف يدل في أكثر الحالات على الزمن الماضي.'],
      ['زاغت', 'زاغت الأبصار: اضطربت فزعا وخوفا.'],
      ['الأبصار', 'العيون المبصرة.'],
      ['الحناجر', 'مفردها الحنجرة: الحلقوم، وبلغت القلوب الحناجر عبارة عن الضيق الشديد.'],
      ['بالله', 'الباء حرف جر، والله المألوه المعبود.'],
      ['الظنونا', 'الظنون السيئة بأن الله لا ينصر دينه، ولا يعلي كلمته.'],
    ],
    '113:3': [
      ['ومن', 'من: حرف جر يفيد معنى ابتداء الغاية.'],
      ['غاسق', 'الليل شديد الظلام حين يغشى الناس بظلمته.'],
      ['وقب', 'دخل ظلامه وتغلغل في الأرجاء.'],
    ],
  };

  it('selects genuine Gharib words while skipping grammatical particles', () => {
    const index = buildGharibIndex(sampleData);
    const v10 = index.get('33:10');
    expect(v10?.has(0)).toBe(false); // إذ (ظرف)
    expect(v10?.has(1)).toBe(true); // زاغت
    expect(v10?.has(3)).toBe(true); // الحناجر
    expect(v10?.has(4)).toBe(false); // بالله (الباء حرف جر)
    expect(v10?.has(5)).toBe(true); // الظنونا

    const v3 = index.get('113:3');
    expect(v3?.has(0)).toBe(false); // ومن
    expect(v3?.get(1)?.word).toBe('غاسق');
    expect(v3?.get(2)?.word).toBe('وقب');
  });

  it('preserves Uthmani script character-for-character including standalone marks and spacing', () => {
    const index = buildGharibIndex(sampleData);
    const uthmani = '۞ وَمِن   غَاسِقٍ  وَقَبَ';
    const segments = tokenizeAyahWithGharib(uthmani, index.get('113:3'));
    expect(segments.map((s) => s.text).join('')).toBe(uthmani);
    const highlighted = segments.filter((s) => s.gharib).map((s) => s.text);
    expect(highlighted).toEqual(['غَاسِقٍ', 'وَقَبَ']);
  });

  it('normalizes Arabic prefixes and orthographic forms consistently', () => {
    expect(normalizeGharibStem('وَزُلْزِلُوا')).toBe('زلزلوا');
    expect(normalizeGharibStem('الظنونا')).toBe('ظنونا');
  });
});
