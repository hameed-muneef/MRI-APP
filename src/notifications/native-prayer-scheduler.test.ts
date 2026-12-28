import { describe, it, expect } from 'vitest';
import {
  buildNativeAdhanAlarmInputs,
  buildNativeBeforeAfterPayloads,
  buildNativePrayerPayloads,
  buildNativeReminderPayloads,
  channelIdForRawSound,
  GENERAL_CHANNEL_ID,
  SILENT_REMINDER_CHANNEL_ID,
} from './native-prayer-scheduler';
import { DEFAULT_NOTIFICATION_PREFERENCE, isQuietHoursActive, type NotificationPreference, type Reminder } from './types';
import type { PrayerLocation } from '../prayer-location';

const MAKKAH: PrayerLocation = {
  name: 'Makkah',
  country: 'SA',
  latitude: 21.4225,
  longitude: 39.8262,
  method: 4,
  school: 0,
  timezone: 'Asia/Riyadh',
};

function makePrefs(patch: Partial<NotificationPreference> = {}): NotificationPreference {
  return {
    ...structuredClone(DEFAULT_NOTIFICATION_PREFERENCE),
    ...patch,
  };
}

describe('buildNativeAdhanAlarmInputs', () => {
  it('resolves per-prayer bundled Adhan voices and never substitutes Eid Takbeerat or a chime', () => {
    const now = new Date(2026, 10, 20, 0, 10, 0);
    const prefs = makePrefs();
    prefs.prayer_settings['الفجر'] = {
      ...prefs.prayer_settings['الفجر'],
      enabled: true,
      adhan_type: 'full',
      sound_id: 'adhan:madinah',
    };
    prefs.prayer_settings['الظهر'] = {
      ...prefs.prayer_settings['الظهر'],
      enabled: true,
      channel: 'both',
      adhan_type: 'short',
      sound_id: 'takbeer:eid', // Must NOT schedule takbeerat_eid for an ordinary prayer
    };

    const alarms = buildNativeAdhanAlarmInputs({
      location: MAKKAH,
      prefs,
      days: 7,
      now,
      defaultAdhanId: 'ahmad',
    });

    const fajr = alarms.filter((a) => a.prayerKey.endsWith(':Fajr'));
    const dhuhr = alarms.filter((a) => a.prayerKey.endsWith(':Dhuhr'));

    expect(fajr.length).toBeGreaterThan(0);
    expect(fajr[0].rawSound).toBe('adhan_madinah');
    expect(fajr[0].soundTitle).toBe('أذان الحرم المدني');
    expect(fajr[0].adhanType).toBe('full');

    expect(dhuhr.length).toBeGreaterThan(0);
    expect(dhuhr[0].rawSound).toBe('adhan_ahmad');
    expect(dhuhr[0].rawSound).not.toBe('takbeerat_eid');
    expect(dhuhr[0].adhanType).toBe('short');
  });
});

describe('buildNativePrayerPayloads', () => {
  it('filters strictly future events so past prayers never fire immediately', () => {
    const now = new Date(2026, 10, 20, 23, 50, 0);
    const payloads = buildNativePrayerPayloads({
      location: MAKKAH,
      prefs: makePrefs(),
      days: 7,
      now,
      generalChannelId: GENERAL_CHANNEL_ID,
      exactAlarm: true,
      defaultAdhanId: 'almulla',
    });

    expect(payloads.length).toBeGreaterThan(0);
    for (const p of payloads) {
      expect(p.schedule.at.getTime()).toBeGreaterThan(now.getTime() + 1000);
      expect(p.id).toBeGreaterThanOrEqual(1);
    }
    for (let i = 1; i < payloads.length; i++) {
      expect(payloads[i].schedule.at.getTime()).toBeGreaterThanOrEqual(payloads[i - 1].schedule.at.getTime());
    }
  });

  it('respects global_enabled, dnd_enabled, and categories.prayer', () => {
    const now = new Date(2026, 10, 20, 1, 0, 0);
    expect(buildNativePrayerPayloads({ location: MAKKAH, prefs: makePrefs({ global_enabled: false }), now })).toEqual([]);
    expect(buildNativePrayerPayloads({ location: MAKKAH, prefs: makePrefs({ dnd_enabled: true }), now })).toEqual([]);
    expect(
      buildNativePrayerPayloads({
        location: MAKKAH,
        prefs: makePrefs({ categories: { prayer: false, reminder: true, worship: true, goal: true, task: true } }),
        now,
      }),
    ).toEqual([]);
  });

  it('silent prayers still arm a no-audio device alarm; disabled are skipped and keeps before/after reminders properly routed', () => {
    const now = new Date(2026, 10, 20, 0, 10, 0);
    const prefs = makePrefs();
    prefs.prayer_settings['الفجر'] = {
      ...prefs.prayer_settings['الفجر'],
      enabled: true,
      adhan_type: 'silent',
      remind_before_minutes: 10,
      remind_after_minutes: 5,
    };
    prefs.prayer_settings['العصر'] = {
      ...prefs.prayer_settings['العصر'],
      enabled: true,
      adhan_type: 'full',
      channel: 'in_app',
    };
    prefs.prayer_settings['الظهر'] = {
      ...prefs.prayer_settings['الظهر'],
      enabled: true,
      adhan_type: 'full',
      channel: 'both',
      sound_id: 'adhan:hamad',
      remind_before_minutes: 15,
      remind_after_minutes: 10,
    };

    const payloads = buildNativePrayerPayloads({
      location: MAKKAH,
      prefs,
      days: 7,
      now,
      generalChannelId: GENERAL_CHANNEL_ID,
      exactAlarm: false,
      defaultAdhanId: 'almulla',
    });

    const fajr = payloads.filter((p) => p.extra?.prayer === 'Fajr');
    expect(fajr.length).toBeGreaterThan(0);
    expect(fajr.some((p) => p.extra?.eventType === 'before' || p.extra?.eventType === 'after')).toBe(true); // before/after reminders ARE delivered for silent prayers
    expect(fajr.filter((p) => p.extra?.eventType !== 'at').every((p) => p.channelId === SILENT_REMINDER_CHANNEL_ID)).toBe(true); // silent channel: no sound, no vibration
    const fajrExtra = fajr.filter((p) => p.extra?.eventType !== 'at');
    expect(fajrExtra.some((p) => p.extra?.eventType === 'before') && fajrExtra.some((p) => p.extra?.eventType === 'after')).toBe(true);
    const disabledPrefs = JSON.parse(JSON.stringify(prefs));
    disabledPrefs.prayer_settings['الفجر'].enabled = false;
    expect(buildNativePrayerPayloads({ location: MAKKAH, prefs: disabledPrefs, days: 7, now, generalChannelId: GENERAL_CHANNEL_ID, exactAlarm: false, defaultAdhanId: 'almulla' }).filter((p) => p.extra?.prayer === 'Fajr')).toEqual([]); // fully off stays off
    const silentAlarms = buildNativeAdhanAlarmInputs({ location: MAKKAH, prefs, days: 7, now }).filter((a) => a.prayerKey.endsWith(':fajr') || a.prayerKey.toLowerCase().endsWith(':fajr'));
    expect(silentAlarms.length).toBeGreaterThan(0);
    expect(silentAlarms.every((a) => a.adhanType === 'silent' && !a.body.includes('·'))).toBe(true);
    const asr = payloads.filter((p) => p.extra?.prayer === 'Asr');
    expect(asr.length).toBeGreaterThan(0); // in_app القديمة لا تُسقط تنبيه الجهاز

    const dhuhrMain = payloads.filter((p) => p.extra?.prayer === 'Dhuhr' && p.extra?.eventType === 'at');
    const dhuhrBefore = payloads.filter((p) => p.extra?.prayer === 'Dhuhr' && p.extra?.eventType === 'before');
    const dhuhrAfter = payloads.filter((p) => p.extra?.prayer === 'Dhuhr' && p.extra?.eventType === 'after');

    expect(dhuhrMain.length).toBeGreaterThan(0);
    expect(dhuhrBefore.length).toBe(dhuhrMain.length);
    expect(dhuhrAfter.length).toBe(dhuhrMain.length);
    expect(dhuhrMain[0].channelId).toBe(channelIdForRawSound('adhan_hamad'));
    expect(dhuhrBefore[0].channelId).toBe(GENERAL_CHANNEL_ID);
    expect(dhuhrMain[0].isExactNotification).toBe(false);

    const beforeAfterOnly = buildNativeBeforeAfterPayloads({ location: MAKKAH, prefs, days: 7, now });
    expect(beforeAfterOnly.every((p) => p.extra?.eventType !== 'at')).toBe(true);
  });

  it('never mutes the adhan for quiet hours, and defers before/after reminders past the window', () => {
    const now = new Date(2026, 10, 20, 0, 1, 0);
    const prefs = makePrefs({
      quiet_hours: { enabled: true, start: '22:00', end: '06:00' },
    });
    prefs.prayer_settings['الفجر'] = {
      ...prefs.prayer_settings['الفجر'],
      enabled: true,
      adhan_type: 'full',
      remind_before_minutes: 30,
      remind_after_minutes: 0,
    };
    const payloads = buildNativePrayerPayloads({ location: MAKKAH, prefs, days: 7, now });

    // الأذان ومنبّه الصلاة مستثنيان: يبقى أذان الفجر في موعده داخل ساعات الهدوء.
    const fajrAt = payloads.filter((p) => p.extra?.prayer === 'Fajr' && p.extra?.eventType === 'at');
    expect(fajrAt.length).toBeGreaterThan(0);
    expect(fajrAt.every((p) => p.schedule.at.getHours() < 6)).toBe(true);

    // تذكير «قبل الفجر» يقع داخل النافذة، فيُزاح إلى أول دقيقة بعدها ولا يُحذف.
    const fajrBefore = payloads.filter((p) => p.extra?.prayer === 'Fajr' && p.extra?.eventType === 'before');
    expect(fajrBefore.length).toBeGreaterThan(0);
    for (const p of fajrBefore) {
      expect(p.schedule.at.getHours()).toBe(6);
      expect(p.schedule.at.getMinutes()).toBe(1);
    }
  });

  it('caps payloads safely under Android AlarmManager limit', () => {
    const now = new Date(2026, 10, 20, 0, 1, 0);
    const prefs = makePrefs();
    for (const key of Object.keys(prefs.prayer_settings) as Array<keyof typeof prefs.prayer_settings>) {
      prefs.prayer_settings[key] = {
        ...prefs.prayer_settings[key],
        enabled: true,
        remind_before_minutes: 10,
        remind_after_minutes: 10,
      };
    }
    const payloads = buildNativePrayerPayloads({ location: MAKKAH, prefs, days: 14, now });
    expect(payloads.length).toBeLessThanOrEqual(350);
  });
});

describe('buildNativeReminderPayloads', () => {
  const baseReminder: Reminder = {
    id: 'rem-1',
    user_id: '',
    title: 'أذكار الصباح',
    description: 'قراءة الأذكار',
    scheduled_at: '2026-11-20T07:00:00',
    recurrence: 'daily',
    category: 'worship',
    enabled: true,
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
  };

  it('builds upcoming occurrences and snooze alarms for enabled reminders', () => {
    const now = new Date(2026, 10, 20, 6, 0, 0);
    const snoozed: Reminder = {
      ...baseReminder,
      snooze_until: new Date(now.getTime() + 10 * 60000).toISOString(),
    };
    const payloads = buildNativeReminderPayloads([snoozed], makePrefs(), now, GENERAL_CHANNEL_ID, true);
    expect(payloads.length).toBeGreaterThanOrEqual(2);
    expect(payloads[0].extra?.rabbaniKind).toBe('reminder');
    expect(payloads[0].channelId).toBe(GENERAL_CHANNEL_ID);
  });

  it('still schedules a device notification when a legacy default_channel in_app reaches the builder', () => {
    const now = new Date(2026, 10, 20, 6, 0, 0);
    const prefs = makePrefs({
      reminder_settings: {
        default_sound_id: 'chime',
        default_channel: 'in_app',
        snooze_minutes: 10,
      },
    });
    expect(buildNativeReminderPayloads([baseReminder], prefs, now).length).toBeGreaterThan(0);
  });
});

describe('personal reminder scheduling regressions',()=>{
 const reminder:Reminder={id:'q',user_id:'',title:'Morning',scheduled_at:new Date(2026,10,24,8).toISOString(),recurrence:'daily',category:'reminder',enabled:true,created_at:'',updated_at:''};
 it('schedules tomorrow morning even if scheduling occurs during quiet hours',()=>{
  const prefs=makePrefs({quiet_hours:{enabled:true,start:'22:00',end:'06:00'}});
  const results=buildNativeReminderPayloads([reminder],prefs,new Date(2026,10,23,23));
  expect(results.length).toBeGreaterThan(0);expect(results[0].schedule.at.getHours()).toBe(8);
 });
 it('does not schedule both the original alarm and its snoozed replacement',()=>{
  const at=new Date(2026,10,24,8,10);
  const results=buildNativeReminderPayloads([{...reminder,snooze_until:at.toISOString()}],makePrefs(),new Date(2026,10,24,7));
  expect(results.filter(r=>r.schedule.at.getDate()===24)).toHaveLength(1);
  expect(results[0].schedule.at.getTime()).toBe(at.getTime());
 });
});

import {nativeMasteryReminders} from '../quran-mastery/reminders';
import {createEmptyMasteryState} from '../quran-mastery/storage';
it('mastery native payloads honor preferences and stable IDs without private learning data',()=>{
 const now=new Date(2026,10,23,7),root=createEmptyMasteryState(now);root.schedules=[{passageId:'x',dueDate:'2026-11-23',timezone:'UTC',intervalIndex:0,lapses:0,deferrals:[],updatedAt:''}];
 const source:Reminder={id:'quran-mastery-daily-review',user_id:'',title:'Review',scheduled_at:new Date(2026,10,23,9).toISOString(),recurrence:'daily',category:'worship',enabled:true,created_at:'',updated_at:''};
 const expanded=nativeMasteryReminders([source],root,now),prefs=makePrefs();const a=buildNativeReminderPayloads(expanded,prefs,now);expect(a.length).toBeGreaterThan(0);expect(a.map(x=>x.id)).toEqual(buildNativeReminderPayloads(expanded,prefs,now).map(x=>x.id));expect(new Set(a.map(x=>x.id)).size).toBe(a.length);
 expect(buildNativeReminderPayloads(expanded,makePrefs({global_enabled:false}),now)).toEqual([]);expect(buildNativeReminderPayloads(expanded,makePrefs({dnd_enabled:true}),now)).toEqual([]);expect(buildNativeReminderPayloads(expanded,makePrefs({categories:{...prefs.categories,worship:false}}),now)).toEqual([]);expect(buildNativeReminderPayloads(expanded,makePrefs({reminder_settings:{...prefs.reminder_settings,default_channel:'in_app'}}),now).length).toBeGreaterThan(0);
 const quiet=makePrefs({quiet_hours:{enabled:true,start:'06:00',end:'10:00'}});const deferred=buildNativeReminderPayloads(expanded,quiet,now);expect(deferred.length).toBeGreaterThan(0);expect(deferred.every(x=>!isQuietHoursActive(quiet,x.schedule.at))).toBe(true);expect(deferred.every(x=>x.schedule.at.getHours()===10&&x.schedule.at.getMinutes()===1)).toBe(true);
});
