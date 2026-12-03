import {existsSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {NOTIFICATION_TONES, findNotificationTone} from './notification-tones';
import {planSound} from '../notifications/sound-selection';
import {channelIdForRawSound, resolveNativeReminderChannel, soundExtra, GENERAL_CHANNEL_ID} from '../notifications/native-prayer-scheduler';

describe('نغمات التنبيه الإسلامية الأصلية (آمنة لـ Google Play)', () => {
  it('تضم 6 نغمات أصلية بمعرّفات وأسماء موارد أندرويد صحيحة وبلا حقوق طرف ثالث', () => {
    expect(NOTIFICATION_TONES).toHaveLength(6);
    expect(new Set(NOTIFICATION_TONES.map(t => t.soundId)).size).toBe(6);
    expect(new Set(NOTIFICATION_TONES.map(t => t.rawName)).size).toBe(6);
    for (const tone of NOTIFICATION_TONES) {
      expect(tone.isOriginal).toBe(true);
      expect(tone.credit).toBeUndefined();
      expect(tone.soundId).toBe(`tone:${tone.id}`);
      expect(tone.rawName).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(tone.rawName.startsWith('tone_')).toBe(true);
      expect(tone.fileName).toBe(`${tone.id}.ogg`);
      expect(tone.url).toBe(`/sounds/tones/${tone.fileName}`);
      expect(tone.durationSec).toBeGreaterThan(0);
      expect(existsSync(`public${tone.url}`), tone.url).toBe(true);
    }
  });

  it('البحث يقبل معرّف الصوت أو الـid أو اسم المورد ويرفض المحذوفة بأمان', () => {
    expect(findNotificationTone('tone:hijaz-dawn')?.id).toBe('hijaz-dawn');
    expect(findNotificationTone('hijaz-dawn')?.id).toBe('hijaz-dawn');
    expect(findNotificationTone('tone_hijaz_dawn')?.id).toBe('hijaz-dawn');
    expect(findNotificationTone('tone:bismillah')).toBeUndefined();
    expect(findNotificationTone('tone:dua-iftitah')).toBeUndefined();
    expect(findNotificationTone(undefined)).toBeUndefined();
  });

  it('خطة التشغيل تفتح ملف النغمة الأصلية، والمجهول/المحذوف يرجع للنغمة الافتراضية', () => {
    expect(planSound('tone:hijaz-dawn', [], 'builtin:soft')).toEqual({
      mode: 'file',
      id: 'tone:hijaz-dawn',
      url: '/sounds/tones/hijaz-dawn.ogg',
    });
    expect(planSound('tone:bismillah', [], 'builtin:soft')).toEqual({mode: 'tone', id: 'builtin:soft'});
  });

  it('الإشعارات المجدولة ووضع المنبه يوجّهان كل نغمة إسلامية لقناتها وموردها الأصلي', () => {
    for (const tone of NOTIFICATION_TONES) {
      expect(resolveNativeReminderChannel(tone.soundId, GENERAL_CHANNEL_ID)).toBe(channelIdForRawSound(tone.rawName));
      expect(channelIdForRawSound(tone.rawName)).toBe(`al-rabbani-adhan-${tone.rawName}-v2`);
      expect(soundExtra(tone.soundId, true)).toEqual({rawSound: tone.rawName});
      expect(soundExtra(tone.soundId, false)).toEqual({});
    }
  });
});
