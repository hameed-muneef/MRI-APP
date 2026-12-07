import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { ar } from './translations/ar';
import { en } from './translations/en';
import {
  LOCALE_STORAGE_KEY,
  applyLocale,
  currentLocale,
  deviceLocale,
  installLocale,
  setLocale,
  t,
  toggleLocale,
} from './locale';
import { translateUiPhrase } from './phrase-map';
import { hijriDate } from '../hijri';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function setDeviceLanguages(langs: string[]) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: langs[0] ?? 'en-US', languages: langs },
    configurable: true,
    writable: true,
  });
}

describe('i18n locale manager & dictionaries', () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    const docEl = { lang: 'ar', dir: 'rtl', dataset: {} as Record<string, string> };
    const fakeDocument = { documentElement: docEl, title: '' };
    const fakeWindow = {
      localStorage,
      dispatchEvent: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    (globalThis as unknown as Record<string, unknown>).window = fakeWindow;
    (globalThis as unknown as Record<string, unknown>).document = fakeDocument;
    setDeviceLanguages(['ar-EG', 'en-US']);
    applyLocale('ar');
  });

  afterEach(() => {
    (globalThis as unknown as Record<string, unknown>).window = origWindow;
    (globalThis as unknown as Record<string, unknown>).document = origDocument;
    if (origNavigator) {
      Object.defineProperty(globalThis, 'navigator', origNavigator);
    } else {
      delete (globalThis as unknown as Record<string, unknown>).navigator;
    }
  });

  it('keeps complete key parity between Arabic and English dictionaries with no empty values', () => {
    const arKeys = Object.keys(ar).sort();
    const enKeys = Object.keys(en).sort();
    expect(enKeys).toEqual(arKeys);

    for (const key of arKeys) {
      expect(ar[key as keyof typeof ar].trim().length).toBeGreaterThan(0);
      expect(en[key as keyof typeof en].trim().length).toBeGreaterThan(0);
    }
  });

  it('uses authentic Islamic English terminology', () => {
    expect(en['nav.quran']).toBe('Quran');
    expect(en['quran.surahs']).toBe('Surahs');
    expect(en['nav.azkar']).toBe('Adhkar');
    expect(en['home.dua']).toBe('Dua');
    expect(en['nav.hadith']).toBe('Hadiths');
    expect(en['prayer.times']).toBe('Prayer Times');
    expect(en['nav.qibla']).toBe('Qibla');
    expect(en['home.tasbeeh']).toBe('Tasbeeh');
    expect(en['home.sadaqah']).toBe('Sadaqah');
    expect(en['home.zakat']).toBe('Zakat');
  });

  it('maps the device language on first launch: Arabic stays Arabic', () => {
    setDeviceLanguages(['ar-EG', 'en-US']);
    expect(deviceLocale()).toBe('ar');
    expect(installLocale()).toBe('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('maps the device language on first launch: English becomes English', () => {
    setDeviceLanguages(['en-US', 'ar-EG']);
    expect(deviceLocale()).toBe('en');
    expect(installLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.title).toContain('Al-Rabbaniyyun');
  });

  it('falls back to English for any other device language', () => {
    setDeviceLanguages(['fr-FR']);
    expect(deviceLocale()).toBe('en');
    expect(installLocale()).toBe('en');
  });

  it('does not persist the device-derived locale', () => {
    setDeviceLanguages(['en-GB']);
    installLocale();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    expect(currentLocale()).toBe('en');
  });

  it('lets a stored choice win over the device language in both directions', () => {
    setDeviceLanguages(['en-US']);
    installLocale();
    setLocale('ar');
    setDeviceLanguages(['en-US', 'ar-EG']);
    expect(installLocale()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');

    setLocale('en');
    setDeviceLanguages(['ar-EG']);
    expect(installLocale()).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });

  it('switches cleanly to English LTR with persistence and back', () => {
    expect(installLocale()).toBe('ar');

    setLocale('en');
    expect(currentLocale()).toBe('en');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.title).toContain('Al-Rabbaniyyun');

    // Simulates restart
    expect(installLocale()).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');

    // Toggle back to Arabic
    toggleLocale();
    expect(currentLocale()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.title).toContain('الربانيون');
  });

  it('interpolates translation variables cleanly in both languages', () => {
    expect(t('notif.snooze', { mins: 10 }, 'ar')).toBe('تأجيل 10 د');
    expect(t('notif.snooze', { mins: 10 }, 'en')).toBe('Snooze 10m');
    expect(t('prayer.remainingTime', { time: '15m' }, 'en')).toBe('15m remaining');
  });

  it('translates curated UI phrases and structured patterns accurately', () => {
    expect(translateUiPhrase('مواقيت الصلاة')).toBe('Prayer Times');
    expect(translateUiPhrase('أذكار الصباح')).toBe('Morning Adhkar');
    expect(translateUiPhrase('الجزء 30')).toBe('Juz 30');
    expect(translateUiPhrase('صفحة 12')).toBe('Page 12');
    expect(translateUiPhrase('5 من 10')).toBe('5 of 10');
    expect(translateUiPhrase('تأجيل 10 د')).toBe('Snooze 10m');
    // Unmapped Quranic verse must NOT be altered
    expect(translateUiPhrase('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')).toBeNull();
  });

  it('formats Hijri dates in both Arabic and English when ICU Umm al-Qura is available', () => {
    const sample = new Date('2026-03-15T12:00:00Z');
    const arHijri = hijriDate(sample, 'ar');
    const enHijri = hijriDate(sample, 'en');
    if (arHijri) {
      expect(enHijri).toBeTruthy();
      expect(enHijri).toMatch(/[A-Za-z]/);
    }
  });
});
