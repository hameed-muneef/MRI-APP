// اختبار سكربت الإقلاع في index.html: يجب أن يختار نفس لغة واتجاه src/i18n/locale.ts
// قبل أول رسم، وإلا رجع وميض RTL على جهاز لغته غير العربية.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALE_STORAGE_KEY, deviceLocale, readStoredLocale } from './locale';

const html = readFileSync('index.html', 'utf8');
const bootBody = /<script>(\s*\/\/ اللغة والاتجاه[\s\S]*?)<\/script>/.exec(html)?.[1];

type Case = { stored: string | null; languages: string[] };

function memoryStorage(initial: Record<string, string>): Storage {
  const store = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
  } as Storage;
}

/** يشغّل سكربت الإقلاع بنفس مدخلات المتصفح ويعيد ما يثبته على <html>. */
function runBootScript({ stored, languages }: Case) {
  const attributes: Record<string, string> = {};
  const documentElement = {
    lang: '',
    dir: '',
    setAttribute(name: string, value: string) {
      attributes[name] = value;
    },
  };
  const fakeWindow = {
    localStorage: memoryStorage(stored === null ? {} : { [LOCALE_STORAGE_KEY]: stored }),
  };
  const fakeNavigator = { language: languages[0] ?? '', languages };
  const fakeDocument = { documentElement };
  // eslint-disable-next-line no-new-func
  new Function('window', 'navigator', 'document', bootBody as string)(
    fakeWindow,
    fakeNavigator,
    fakeDocument,
  );
  return {
    lang: documentElement.lang,
    dir: documentElement.dir,
    dataLocale: attributes['data-locale'],
  };
}

/** ما يقوله منطق التطبيق (locale.ts) لنفس المدخلات. */
function expectedLocale({ stored, languages }: Case) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: languages[0] ?? '', languages },
    configurable: true,
    writable: true,
  });
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: memoryStorage(stored === null ? {} : { [LOCALE_STORAGE_KEY]: stored }),
  };
  try {
    return readStoredLocale() ?? deviceLocale();
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
  }
}

const cases: Case[] = [
  { stored: null, languages: ['ar-EG', 'en-US'] },
  { stored: null, languages: ['ar'] },
  { stored: null, languages: ['AR-eg'] },
  { stored: null, languages: ['en-US', 'ar-EG'] },
  { stored: null, languages: ['en'] },
  { stored: null, languages: ['fr-FR'] },
  { stored: null, languages: [] },
  { stored: 'en', languages: ['ar-EG'] },
  { stored: 'en-GB', languages: ['ar-EG'] },
  { stored: 'ar', languages: ['en-US'] },
  { stored: ' AR ', languages: ['en-US'] },
  { stored: 'xx', languages: ['en-US'] },
];

describe('سكربت إقلاع اللغة في index.html', () => {
  it('موجود داخل <head> قبل أول عنصر في <body>', () => {
    expect(bootBody, 'سكربت الإقلاع مفقود من index.html').toBeTruthy();
    const bootAt = html.indexOf('// اللغة والاتجاه قبل أول رسم');
    expect(bootAt).toBeGreaterThan(html.indexOf('<head>'));
    expect(bootAt).toBeLessThan(html.indexOf('<body>'));
    // يجب أن يسبق أي ورقة أنماط أو عنصر مرئي: لا شيء يرسم قبل ضبط الاتجاه.
    expect(bootAt).toBeLessThan(html.indexOf('id="root"'));
  });

  it('يختار نفس لغة واتجاه locale.ts لكل حالة إقلاع', () => {
    for (const testCase of cases) {
      const locale = expectedLocale(testCase);
      const result = runBootScript(testCase);
      const label = JSON.stringify(testCase);
      expect(result.lang, label).toBe(locale);
      expect(result.dir, label).toBe(locale === 'ar' ? 'rtl' : 'ltr');
      expect(result.dataLocale, label).toBe(locale);
    }
  });

  it('لا يفشل لو كان localStorage محجوبًا', () => {
    const documentElement = { lang: '', dir: '', setAttribute: () => {} };
    const throwingWindow = {
      get localStorage(): Storage {
        throw new Error('blocked');
      },
    };
    expect(() =>
      // eslint-disable-next-line no-new-func
      new Function('window', 'navigator', 'document', bootBody as string)(
        throwingWindow,
        { language: 'en-US', languages: ['en-US'] },
        { documentElement },
      ),
    ).not.toThrow();
    expect(documentElement.dir).toBe('ltr');
  });
});
