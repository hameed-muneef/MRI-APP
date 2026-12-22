// منطق الغفوة في لوحة المنبهات، خالص وقابل للاختبار: المدة تأتي من إعدادات
// الإشعارات (snooze_minutes) لا من رقم ثابت، والحالة المحفوظة لا تتغيّر —
// منبه موقوف يبقى موقوفًا بعد التأجيل.
import {localSnoozeMinutes} from '../../notifications/prefs-store';
import type {Reminder} from '../../notifications/types';

const MIN_MINUTES = 1;
const MAX_MINUTES = 120;

/** المدة المفعّلة في الإعدادات، بنفس الحدود التي يقرأها المنبّه الأصلي. */
export function snoozeMinutes(): number {
  return localSnoozeMinutes();
}

export function clampSnoozeMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 10;
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, Math.round(minutes)));
}

/** يضبط موعد التأجيل فقط، ويترك enabled و alarm_mode كما هما. */
export function applySnooze(reminder: Reminder, minutes: number, now = new Date()): Reminder {
  const until = new Date(now.getTime() + clampSnoozeMinutes(minutes) * 60000).toISOString();
  return {...reminder, snooze_until: until, updated_at: now.toISOString()};
}

/**
 * رد الخادم بعد التأجيل قد يعيد enabled=true. نُعيد عليه الحالة المحلية للمنبه
 * كي لا يستيقظ منبه أوقفه المستخدم.
 */
export function mergeSnoozedReminder(stored: Reminder, local: Reminder): Reminder {
  return {...stored, alarm_mode: local.alarm_mode, enabled: local.enabled};
}
