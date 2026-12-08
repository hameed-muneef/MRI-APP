import {describe, expect, it} from 'vitest';
import {readerSurahQueue} from './reader-queue';

const full = Array.from({length: 114}, (_, i) => i + 1);

describe('readerSurahQueue', () => {
  it('يبدأ من السورة الحالية ويكمّل لآخر المصحف', () => {
    const q = readerSurahQueue(full, 5);
    expect(q[0]).toBe(5);
    expect(q[q.length - 1]).toBe(114);
    expect(q).toHaveLength(110);
  });

  it('من آخر سورة يبقى سورة واحدة', () => {
    expect(readerSurahQueue(full, 114)).toEqual([114]);
  });

  it('لو القارئ مالوش سور متاحة بعد الموضع، يشغّل السورة الحالية وحدها', () => {
    expect(readerSurahQueue([1, 2, 3], 10)).toEqual([10]);
    expect(readerSurahQueue([], 7)).toEqual([7]);
  });

  it('يتجاهل السور الناقصة عند القارئ ويرتّب تصاعديًا بدون تكرار', () => {
    expect(readerSurahQueue([9, 3, 7, 7, 2, 12], 3)).toEqual([3, 7, 9, 12]);
  });

  it('يصلّح المدخلات غير الصالحة', () => {
    expect(readerSurahQueue(full, 0)[0]).toBe(1);
    expect(readerSurahQueue(full, -4)[0]).toBe(1);
    expect(readerSurahQueue(full, 200)).toEqual([114]);
    expect(readerSurahQueue(full, Number.NaN)[0]).toBe(1);
  });
});
