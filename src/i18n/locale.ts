import { useEffect, useState, useCallback } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ar, type TranslationKey } from './translations/ar';
import { en } from './translations/en';

export type Locale = 'ar' | 'en';

export const LOCALE_STORAGE_KEY = 'rb.locale.v1';
export const LOCALE_EVENT = 'rb:locale-change';

interface NativeLocalePlugin {
  getLocale(): Promise<{ locale: string }>;
  setLocale(options: { locale: Locale }): Promise<{ locale: string }>;
}

const NativeLocale = registerPlugin<NativeLocalePlugin>('LocalePlugin');

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = { ar, en };

let activeLocale: Locale = 'ar';

function normalizeLocale(value: unknown): Locale {
  if (typeof value !== 'string') return 'ar';
  const clean = value.trim().toLowerCase();
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) return 'en';
  return 'ar';
}

export function readStoredLocale(): Locale | null {
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (!raw) return null;
    return normalizeLocale(raw);
  } catch {
    return null;
  }
}

/**
 * The device/browser language, used only when the user has not chosen one yet.
 * Arabic device languages get Arabic; every other device language gets English,
 * because the app ships exactly two UI languages and Android's default resources
 * (`values/`) are English.
 */
export function deviceLocale(): Locale {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const primary = (nav?.languages && nav.languages[0]) || nav?.language || '';
  const clean = String(primary).trim().toLowerCase();
  if (clean === 'ar' || clean.startsWith('ar-') || clean.startsWith('ar_')) return 'ar';
  return 'en';
}

export function currentLocale(): Locale {
  const stored = readStoredLocale();
  if (stored) {
    activeLocale = stored;
    return stored;
  }
  return activeLocale;
}

export function isRtl(locale: Locale = currentLocale()): boolean {
  return locale === 'ar';
}

export function intlLocale(locale: Locale = currentLocale()): string {
  return locale === 'en' ? 'en-US' : 'ar-SA';
}

export function applyLocale(locale: Locale): void {
  activeLocale = locale;
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = locale;
  html.dir = locale === 'ar' ? 'rtl' : 'ltr';
  html.dataset.locale = locale;
  document.title = DICTIONARIES[locale]['app.title'];
}

function syncNativeLocale(locale: Locale): void {
  try {
    if (Capacitor.isNativePlatform()) {
      void NativeLocale.setLocale({ locale }).catch(() => {
        // Ignore if plugin is unavailable in webview preview
      });
    }
  } catch {
    // Web / test environment
  }
}

export function setLocale(locale: Locale): Locale {
  const next = normalizeLocale(locale);
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Storage quota or private browsing
  }
  applyLocale(next);
  syncNativeLocale(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<Locale>(LOCALE_EVENT, { detail: next }));
  }
  return next;
}

export function toggleLocale(): Locale {
  return setLocale(currentLocale() === 'ar' ? 'en' : 'ar');
}

/**
 * Called once at app startup (src/main.tsx) before React mounts.
 * Loads persisted language immediately and reconciles with native Android SharedPreferences.
 */
export function installLocale(): Locale {
  const stored = readStoredLocale();
  // A stored choice always wins; only a first launch with no choice follows the device.
  const initial: Locale = stored ?? deviceLocale();
  applyLocale(initial);

  // Sync with native Android locale store when running inside Capacitor shell
  try {
    if (Capacitor.isNativePlatform()) {
      if (stored) {
        syncNativeLocale(stored);
      } else {
        // No stored choice: the native shell resolves the same device language. Apply its
        // answer so the WebView and Android cannot disagree, but never persist it, so the
        // app keeps following the device until the user picks a language.
        void NativeLocale.getLocale()
          .then((res) => {
            if (!res || !res.locale) return;
            const nativeLoc = normalizeLocale(res.locale);
            if (nativeLoc !== activeLocale) {
              applyLocale(nativeLoc);
              window.dispatchEvent(new CustomEvent<Locale>(LOCALE_EVENT, { detail: nativeLoc }));
            }
          })
          .catch(() => {
            // Keep the device language resolved in the web layer
          });
      }
    }
  } catch {
    // Web / unit test environment
  }

  return initial;
}

export function t(
  key: TranslationKey,
  vars?: Record<string, string | number>,
  locale: Locale = currentLocale(),
): string {
  const dict = DICTIONARIES[locale] ?? ar;
  let template = dict[key] ?? ar[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      template = template.split(`{{${k}}}`).join(String(v));
    }
  }
  return template;
}

export function useLocale(): Locale {
  const [locale, setLoc] = useState<Locale>(() => currentLocale());

  useEffect(() => {
    const onChange = (ev: Event) => {
      const detail = (ev as CustomEvent<Locale>).detail;
      setLoc(detail ? normalizeLocale(detail) : currentLocale());
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === LOCALE_STORAGE_KEY) {
        const next = currentLocale();
        applyLocale(next);
        setLoc(next);
      }
    };
    window.addEventListener(LOCALE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LOCALE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return locale;
}

export function useT() {
  const locale = useLocale();
  const translate = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => t(key, vars, locale),
    [locale],
  );
  return { t: translate, locale, isRtl: locale === 'ar', setLocale, toggleLocale };
}

export type { TranslationKey };
