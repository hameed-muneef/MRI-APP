import {describe, expect, it} from 'vitest';
import {
  FONT_SCALE_STORAGE_KEY,
  applyFontScale,
  isFontScale,
  readFontScale,
  saveFontScale,
} from './font-scale';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('font-scale preference', () => {
  it('defaults to normal when storage is empty or invalid', () => {
    const storage = createMemoryStorage();
    expect(readFontScale(storage)).toBe('normal');
    storage.setItem(FONT_SCALE_STORAGE_KEY, 'huge');
    expect(readFontScale(storage)).toBe('normal');
    expect(readFontScale(null)).toBe('normal');
  });

  it('validates allowed scale options', () => {
    expect(isFontScale('normal')).toBe(true);
    expect(isFontScale('large')).toBe(true);
    expect(isFontScale('xlarge')).toBe(true);
    expect(isFontScale('small')).toBe(false);
    expect(isFontScale(null)).toBe(false);
  });

  it('persists and reads back selected scale', () => {
    const storage = createMemoryStorage();
    saveFontScale(storage, 'large');
    expect(readFontScale(storage)).toBe('large');
    saveFontScale(storage, 'xlarge');
    expect(readFontScale(storage)).toBe('xlarge');
  });

  it('applies data-font-scale attribute to documentElement', () => {
    const attrs = new Map<string, string>();
    const fakeDoc = {
      documentElement: {
        setAttribute: (name: string, value: string) => attrs.set(name, value),
      },
    } as unknown as Document;

    applyFontScale('xlarge', fakeDoc);
    expect(attrs.get('data-font-scale')).toBe('xlarge');
  });
});
