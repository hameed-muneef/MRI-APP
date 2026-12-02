// عقد مع الجانب الأصلي: القناة اللي بتحمل صوت الأذان/التنبيه بتتعمل في NativeAdhanStore.java
// بالـid اللي بيتحسب هناك. لو الـJS حسب id مختلف، الإشعار بيتشحن على قناة مش موجودة فيضيع الصوت
// (وده اللي كان حاصل: Java كانت -v2 والـJS كانت -v1 من 22 نوفمبر).
import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {ADHAN_CHANNEL_ID, GENERAL_CHANNEL_ID, channelIdForRawSound, resolveNativeReminderChannel} from './native-prayer-scheduler';

const JAVA = readFileSync('android/app/src/main/java/com/alrabbaniyoon/app/NativeAdhanStore.java', 'utf8');

/** بادئة ونسخة القناة كما هي مكتوبة في channelIdForRaw داخل الجافا. */
function javaChannelTemplate(): {prefix: string; suffix: string} {
  const match = /return\s+"([^"]+)"\s*\+\s*sanitizeAdhanRawName\(rawName\)\s*\+\s*"([^"]+)"/.exec(JAVA);
  if (!match) throw new Error('channelIdForRaw not found in NativeAdhanStore.java');
  return {prefix: match[1], suffix: match[2]};
}

describe('notification channel id contract (JS ↔ Android)', () => {
  it('the Java channel id template is found and versioned', () => {
    const {prefix, suffix} = javaChannelTemplate();
    expect(prefix).toBe('al-rabbani-adhan-');
    expect(suffix).toBe('-v2');
  });

  it('JS computes exactly the channel id Java creates', () => {
    const {prefix, suffix} = javaChannelTemplate();
    expect(channelIdForRawSound('adhan_almulla')).toBe(`${prefix}adhan_almulla${suffix}`);
    expect(ADHAN_CHANNEL_ID).toBe(channelIdForRawSound('adhan_almulla'));
    expect(channelIdForRawSound('adhan_alafasy')).toBe(`${prefix}adhan_alafasy${suffix}`);
  });

  it('scheduled reminders and tasks target that same channel', () => {
    const {prefix, suffix} = javaChannelTemplate();
    expect(resolveNativeReminderChannel('adhan:alafasy', GENERAL_CHANNEL_ID)).toBe(`${prefix}adhan_alafasy${suffix}`);
    expect(resolveNativeReminderChannel('adhan_hadrawi', GENERAL_CHANNEL_ID)).toBe(`${prefix}adhan_hadrawi${suffix}`);
  });

  it('silent and plain tones keep their own channels', () => {
    expect(resolveNativeReminderChannel('builtin:silent', GENERAL_CHANNEL_ID)).toBe('al-rabbani-reminder-silent-v1');
    expect(resolveNativeReminderChannel('builtin:soft', GENERAL_CHANNEL_ID)).toBe(GENERAL_CHANNEL_ID);
  });
});
