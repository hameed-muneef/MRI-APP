import {describe, expect, it} from 'vitest';
import {
  DEFAULT_AUTO_SCROLL_SPEED, DEFAULT_KHATMAH_MAX_PAGE, DEFAULT_KHATMAH_PACE,
  readAutoScrollSpeed, readKhatmahMaxPage, readKhatmahPace, readPlayScope, readReadingMode,
  writeAutoScrollSpeed, writeKhatmahMaxPage, writeKhatmahPace, writePlayScope, writeReadingMode,
} from './quran-prefs';

type Fake = Pick<Storage, 'getItem' | 'setItem'> & {map: Map<string, string>};

function fake(initial: Record<string, string> = {}): Fake {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, String(value)); },
  } as Fake;
}

describe('quran-prefs (البند 36)', () => {
  it('يعيد القيم الافتراضية حين لا يوجد تخزين', () => {
    expect(readAutoScrollSpeed(null)).toBe(DEFAULT_AUTO_SCROLL_SPEED);
    expect(readKhatmahPace(null)).toBe(DEFAULT_KHATMAH_PACE);
    expect(readKhatmahMaxPage(null)).toBe(DEFAULT_KHATMAH_MAX_PAGE);
    expect(readPlayScope(null)).toBe('fromHere');
    expect(readReadingMode(null)).toBe('verse');
  });

  it('يقرأ القيم المحفوظة بنفس الصيغة النصية القديمة', () => {
    const store = fake({
      'quran-autoscroll-speed': '320',
      'quran-khatmah-pace': '15',
      'quran-khatmah-maxpage': '120',
      'quran-play-scope-v2': 'surah',
      'quran-reading-mode': 'continuous',
    });
    expect(readAutoScrollSpeed(store)).toBe(320);
    expect(readKhatmahPace(store)).toBe(15);
    expect(readKhatmahMaxPage(store)).toBe(120);
    expect(readPlayScope(store)).toBe('surah');
    expect(readReadingMode(store)).toBe('continuous');
  });

  it('يتجاهل القيم غير الصالحة ويعود للافتراضي', () => {
    const store = fake({
      'quran-autoscroll-speed': '0',
      'quran-khatmah-pace': 'نص',
      'quran-khatmah-maxpage': '-4',
      'quran-play-scope-v2': 'unknown',
      'quran-reading-mode': '',
    });
    expect(readAutoScrollSpeed(store)).toBe(DEFAULT_AUTO_SCROLL_SPEED);
    expect(readKhatmahPace(store)).toBe(DEFAULT_KHATMAH_PACE);
    expect(readKhatmahMaxPage(store)).toBe(DEFAULT_KHATMAH_MAX_PAGE);
    expect(readPlayScope(store)).toBe('fromHere');
    expect(readReadingMode(store)).toBe('verse');
  });

  it('يكتب نفس صيغة التخزين القديمة (نص خام) فلا تفقد بيانات موجودة', () => {
    const store = fake();
    writeAutoScrollSpeed(300, store);
    writeKhatmahPace(12, store);
    writeKhatmahMaxPage(88, store);
    writePlayScope('all', store);
    writeReadingMode('continuous', store);
    expect(store.map.get('quran-autoscroll-speed')).toBe('300');
    expect(store.map.get('quran-khatmah-pace')).toBe('12');
    expect(store.map.get('quran-khatmah-maxpage')).toBe('88');
    expect(store.map.get('quran-play-scope-v2')).toBe('all');
    expect(store.map.get('quran-reading-mode')).toBe('continuous');
  });

  it('لا يسقط عند تخزين محجوب أو ممتلئ', () => {
    const throwing = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
    } as unknown as Pick<Storage, 'getItem' | 'setItem'>;
    expect(readAutoScrollSpeed(throwing)).toBe(DEFAULT_AUTO_SCROLL_SPEED);
    expect(() => writeAutoScrollSpeed(300, throwing)).not.toThrow();
  });
});
