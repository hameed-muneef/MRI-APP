import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {OPEN_SURAH_KEY, clearOpenSurah, openQuranAt, queueOpenSurah, readOpenSurah} from './open-surah';
import {PENDING_RANGE_KEY} from './pending-range-key';

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('فتح المصحف على سورة من بره شاشة القرآن', () => {
  it('يسجّل طلب سورة واحدة ويقرأه من غير ما يستهلكه', () => {
    expect(queueOpenSurah(18)).toBe(true);
    expect(store.has(OPEN_SURAH_KEY)).toBe(true);
    expect(readOpenSurah()).toBe(18);
    expect(readOpenSurah()).toBe(18);
    clearOpenSurah();
    expect(readOpenSurah()).toBeNull();
  });

  it('يرفض رقم مش سورة صحيحة', () => {
    expect(queueOpenSurah(0)).toBe(false);
    expect(queueOpenSurah(115)).toBe(false);
    expect(queueOpenSurah(2.5)).toBe(false);
    expect(store.has(OPEN_SURAH_KEY)).toBe(false);
    expect(readOpenSurah()).toBeNull();
  });

  it('يتجاهل قيمة تالفة في التخزين', () => {
    store.set(OPEN_SURAH_KEY, 'not json');
    expect(readOpenSurah()).toBeNull();
    store.set(OPEN_SURAH_KEY, JSON.stringify({surah: 'الكهف'}));
    expect(readOpenSurah()).toBeNull();
  });

  it('يفتح الكهف على المصحف من غير ما يكتب نطاق حفظ معلّق', () => {
    const setSection = vi.fn();
    const navigate = vi.fn();
    openQuranAt(18, {setSection, navigate});

    expect(setSection).toHaveBeenCalledWith('mushaf');
    expect(navigate).toHaveBeenCalledWith('quran');
    expect(readOpenSurah()).toBe(18);
    // المفتاح اللي شاشة الحفظ بتقرأه ما اتكتبش خالص، فمافيش نطاق بيتسرّب لشاشة تانية.
    expect(store.has(PENDING_RANGE_KEY)).toBe(false);
  });

  it('من غير سورة يفتح مصحف الحفظ', () => {
    const setSection = vi.fn();
    const navigate = vi.fn();
    openQuranAt(undefined, {setSection, navigate});

    expect(setSection).toHaveBeenCalledWith('hifz');
    expect(navigate).toHaveBeenCalledWith('quran');
    expect(store.has(OPEN_SURAH_KEY)).toBe(false);
    expect(store.has(PENDING_RANGE_KEY)).toBe(false);
  });
});
