import {describe, expect, it} from 'vitest';
import {
  applyUnifiedAdhanToPrefs,
  summarizePerPrayerExtras,
  summarizePrayer,
} from './PrayerNotifications';
import {DEFAULT_NOTIFICATION_PREFERENCE, PRAYER_NAMES} from '../../notifications/types';

describe('unified prayer Adhan & device notification helpers', () => {
  it('summarizePrayer excludes manual time adjustments and includes custom muezzin when set', () => {
    const base = {...DEFAULT_NOTIFICATION_PREFERENCE.prayer_settings['الفجر'], adjust_minutes: 5, sound_id: 'adhan:madinah', remind_before_minutes: 10};
    const summary = summarizePrayer(base);
    expect(summary).toContain('أذان الحرم المدني');
    expect(summary).toContain('قبل 10 د');
    expect(summary).not.toContain('تعديل');
  });

  it('summarizePerPrayerExtras reports unified voice when no per-prayer sound overrides exist', () => {
    const prefs = structuredClone(DEFAULT_NOTIFICATION_PREFERENCE);
    expect(summarizePerPrayerExtras(prefs, 'مشاري راشد العفاسي')).toBe('جميع الصلوات مفعّلة بصوت «مشاري راشد العفاسي»');

    prefs.prayer_settings['الفجر'].sound_id = 'adhan:madinah';
    prefs.prayer_settings['العصر'].enabled = false;
    const mixed = summarizePerPrayerExtras(prefs, 'مشاري راشد العفاسي');
    expect(mixed).toContain('صلوات متوقفة: العصر');
    expect(mixed).toContain('تخصيص صوت منفرد: الفجر');
  });

  it('applyUnifiedAdhanToPrefs clears per-prayer overrides, clears manual offset, and syncs unified device channel', () => {
    const prefs = structuredClone(DEFAULT_NOTIFICATION_PREFERENCE);
    prefs.reminder_settings.default_channel = 'system';
    prefs.prayer_settings['الفجر'].sound_id = 'adhan:madinah';
    prefs.prayer_settings['الفجر'].adjust_minutes = 7;
    prefs.prayer_settings['الظهر'].channel = 'both';
    prefs.prayer_settings['العشاء'].enabled = false;

    const unified = applyUnifiedAdhanToPrefs(prefs);
    for (const prayer of PRAYER_NAMES) {
      expect(unified.prayer_settings[prayer].sound_id).toBeUndefined();
      expect(unified.prayer_settings[prayer].adjust_minutes).toBe(0);
      expect(unified.prayer_settings[prayer].channel).toBe('system');
    }
    expect(unified.prayer_settings['العشاء'].enabled).toBe(false);
  });
});
