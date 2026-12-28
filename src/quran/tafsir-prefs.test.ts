import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampTafsirFontStep,
  DEFAULT_TAFSIR_FONT_STEP,
  loadTafsirFontStep,
  saveTafsirFontStep,
  TAFSIR_FONT_PERCENTS,
} from './tafsir-prefs';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  });
});

describe('tafsir font size preference', () => {
  it('defaults to the middle size and persists valid steps', () => {
    expect(loadTafsirFontStep()).toBe(DEFAULT_TAFSIR_FONT_STEP);
    saveTafsirFontStep(3);
    expect(loadTafsirFontStep()).toBe(TAFSIR_FONT_PERCENTS.length - 1);
    saveTafsirFontStep(0);
    expect(loadTafsirFontStep()).toBe(0);
  });

  it('clamps out-of-range, fractional and corrupt stored values safely', () => {
    expect(clampTafsirFontStep(-4)).toBe(0);
    expect(clampTafsirFontStep(99)).toBe(TAFSIR_FONT_PERCENTS.length - 1);
    expect(clampTafsirFontStep(Number.NaN)).toBe(DEFAULT_TAFSIR_FONT_STEP);
    localStorage.setItem('rabbani-tafsir-font-v1', '{broken');
    expect(loadTafsirFontStep()).toBe(DEFAULT_TAFSIR_FONT_STEP);
    localStorage.setItem('rabbani-tafsir-font-v1', '2.5');
    expect(loadTafsirFontStep()).toBe(DEFAULT_TAFSIR_FONT_STEP);
  });

  it('does not throw when storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    });
    expect(loadTafsirFontStep()).toBe(DEFAULT_TAFSIR_FONT_STEP);
    expect(() => saveTafsirFontStep(2)).not.toThrow();
  });
});
