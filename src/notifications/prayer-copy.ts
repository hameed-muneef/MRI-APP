// src/notifications/prayer-copy.ts
// نصوص إشعارات الصلاة (الأذان + التذكير قبل/بعد) بالعربي والإنجليزي.
// قبل كده كانت كلها عربي ثابت، فمستخدم واجهة إنجليزي كان بياخد إشعار عربي على شاشة القفل،
// وهي المكان الوحيد اللي ما يقدرش يغيّر اللغة منه.
import type {ScheduledPrayer} from '../lib/prayer-schedule';

export type NotificationLocale = 'ar' | 'en';

export type PrayerCopyKey = ScheduledPrayer['prayer'];

// نفس مفتاح التخزين اللي في src/i18n/locale.ts، واللغة كمان بتتقرأ من document.lang
// اللي applyLocale بيظبطه، زي ما ErrorBoundary بيعمل.
const LOCALE_STORAGE_KEY = 'rb.locale.v1';

function normalize(value: unknown): NotificationLocale | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) return 'en';
  if (clean === 'ar' || clean.startsWith('ar-') || clean.startsWith('ar_')) return 'ar';
  return null;
}

export function notificationLocale(): NotificationLocale {
  if (typeof document !== 'undefined') {
    const fromHtml = normalize(document.documentElement?.lang);
    if (fromHtml) return fromHtml;
  }
  try {
    const stored = normalize(window.localStorage.getItem(LOCALE_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // بيئة اختبار أو WebView بلا تخزين
  }
  return 'ar';
}

const PRAYER_NAMES: Record<NotificationLocale, Record<PrayerCopyKey, string>> = {
  ar: {Fajr: 'الفجر', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء'},
  en: {Fajr: 'Fajr', Dhuhr: 'Dhuhr', Asr: 'Asr', Maghrib: 'Maghrib', Isha: 'Isha'},
};

export function prayerName(locale: NotificationLocale, prayer: PrayerCopyKey): string {
  return PRAYER_NAMES[locale][prayer];
}

export function adhanTitle(locale: NotificationLocale, prayer: PrayerCopyKey): string {
  const name = prayerName(locale, prayer);
  return locale === 'en' ? `Time for ${name} prayer` : `حان وقت صلاة ${name}`;
}

export function adhanBody(
  locale: NotificationLocale,
  prayer: PrayerCopyKey,
  hhmm: string,
  adhanName?: string,
): string {
  const name = prayerName(locale, prayer);
  const base = locale === 'en' ? `${name} at ${hhmm}` : `وقت ${name}: ${hhmm}`;
  return adhanName ? `${base} · ${adhanName}` : base;
}

export function beforeTitle(locale: NotificationLocale, prayer: PrayerCopyKey, minutes: number): string {
  const name = prayerName(locale, prayer);
  return locale === 'en' ? `${name} in ${minutes} minutes` : `تذكير: ${name} بعد ${minutes} دقيقة`;
}

export function beforeBody(locale: NotificationLocale): string {
  return locale === 'en' ? 'Get ready for prayer.' : 'استعد للصلاة.';
}

export function afterTitle(locale: NotificationLocale, prayer: PrayerCopyKey, minutes: number): string {
  const name = prayerName(locale, prayer);
  return locale === 'en' ? `${name} adhan ${minutes} minutes ago` : `بعد أذان ${name} · ${minutes} دقيقة`;
}

export function afterBody(locale: NotificationLocale): string {
  return locale === 'en'
    ? 'Follow the prayer with remembrance and seeking forgiveness.'
    : 'اتبع الصلاة بالذكر والاستغفار.';
}
