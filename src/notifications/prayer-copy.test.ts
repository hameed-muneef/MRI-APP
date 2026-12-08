import {describe, expect, it} from 'vitest';
import {
  buildNativeAdhanAlarmInputs,
  buildNativeBeforeAfterPayloads,
} from './native-prayer-scheduler';
import {notificationLocale, prayerName} from './prayer-copy';
import {DEFAULT_NOTIFICATION_PREFERENCE, type NotificationPreference} from './types';
import type {PrayerLocation} from '../prayer-location';

const MAKKAH: PrayerLocation = {
  name: 'Makkah',
  country: 'SA',
  latitude: 21.4225,
  longitude: 39.8262,
  method: 4,
  school: 0,
  timezone: 'Asia/Riyadh',
};

const ARABIC = /[\u0600-\u06FF]/;

function enabledPrefs(): NotificationPreference {
  const prefs: NotificationPreference = structuredClone(DEFAULT_NOTIFICATION_PREFERENCE);
  for (const key of Object.keys(prefs.prayer_settings) as Array<keyof typeof prefs.prayer_settings>) {
    prefs.prayer_settings[key] = {
      ...prefs.prayer_settings[key],
      enabled: true,
      adhan_type: 'full',
      sound_id: 'adhan:madinah',
      remind_before_minutes: 10,
      remind_after_minutes: 10,
    };
  }
  return prefs;
}

const NOW = new Date(2026, 10, 20, 0, 1, 0);

describe('نصوص إشعارات الصلاة بالإنجليزي', () => {
  it('الأذان بالإنجليزي: عنوان ونص إنجليزي بدون أي حرف عربي', () => {
    const alarms = buildNativeAdhanAlarmInputs({
      location: MAKKAH,
      prefs: enabledPrefs(),
      days: 7,
      now: NOW,
      locale: 'en',
    });
    expect(alarms.length).toBeGreaterThan(0);
    for (const alarm of alarms) {
      expect(alarm.title).toMatch(/^Time for (Fajr|Dhuhr|Asr|Maghrib|Isha) prayer$/);
      expect(alarm.body).toMatch(/^(Fajr|Dhuhr|Asr|Maghrib|Isha) at \d{1,2}:\d{2}/);
      expect(alarm.title).not.toMatch(ARABIC);
      expect(alarm.body).not.toMatch(ARABIC);
    }
  });

  it('تذكير قبل/بعد الصلاة بالإنجليزي', () => {
    const reminders = buildNativeBeforeAfterPayloads({
      location: MAKKAH,
      prefs: enabledPrefs(),
      days: 7,
      now: NOW,
      locale: 'en',
    });
    const before = reminders.filter((p) => p.extra?.eventType === 'before');
    const after = reminders.filter((p) => p.extra?.eventType === 'after');
    expect(before.length).toBeGreaterThan(0);
    expect(after.length).toBeGreaterThan(0);
    expect(before[0].title).toMatch(/^(Fajr|Dhuhr|Asr|Maghrib|Isha) in 10 minutes$/);
    expect(before[0].body).toBe('Get ready for prayer.');
    expect(after[0].title).toMatch(/^(Fajr|Dhuhr|Asr|Maghrib|Isha) adhan 10 minutes ago$/);
    expect(after[0].body).toBe('Follow the prayer with remembrance and seeking forgiveness.');
    expect(JSON.stringify(reminders)).not.toMatch(ARABIC);
  });
});

describe('النصوص العربية زي ما هي (تثبيت عدم التغيير)', () => {
  it('الأذان والتذكيرات بالعربي بنفس صياغتها القديمة', () => {
    const alarms = buildNativeAdhanAlarmInputs({
      location: MAKKAH,
      prefs: enabledPrefs(),
      days: 7,
      now: NOW,
      locale: 'ar',
    });
    expect(alarms.length).toBeGreaterThan(0);
    for (const alarm of alarms) {
      const prayer = alarm.prayerKey.split(':')[1] as 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
      expect(alarm.title).toBe(`حان وقت صلاة ${prayerName('ar', prayer)}`);
      expect(alarm.body.startsWith(`وقت ${prayerName('ar', prayer)}: `)).toBe(true);
    }

    const reminders = buildNativeBeforeAfterPayloads({
      location: MAKKAH,
      prefs: enabledPrefs(),
      days: 7,
      now: NOW,
      locale: 'ar',
    });
    const before = reminders.find((p) => p.extra?.eventType === 'before');
    const after = reminders.find((p) => p.extra?.eventType === 'after');
    expect(before?.title).toBe(`تذكير: ${prayerName('ar', before!.extra!.prayer as 'Fajr')} بعد 10 دقيقة`);
    expect(before?.body).toBe('استعد للصلاة.');
    expect(after?.title).toBe(`بعد أذان ${prayerName('ar', after!.extra!.prayer as 'Fajr')} · 10 دقيقة`);
    expect(after?.body).toBe('اتبع الصلاة بالذكر والاستغفار.');
  });

  it('من غير تحديد لغة، الافتراضي عربي (مفيش تغيير سلوك للمستخدم الحالي)', () => {
    expect(notificationLocale()).toBe('ar');
    const alarms = buildNativeAdhanAlarmInputs({location: MAKKAH, prefs: enabledPrefs(), days: 7, now: NOW});
    expect(alarms.length).toBeGreaterThan(0);
    expect(alarms[0].title.startsWith('حان وقت صلاة ')).toBe(true);
  });
});
