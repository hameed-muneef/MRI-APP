// ملخص «القادم» للصفحة الرئيسية: أقرب صلاة وأقرب التذكيرات (نطاق عمل خالص).

import {effectiveNextDueDate} from './scheduler';
import {hhmmToDate} from './prayer-planner';
import {PRAYER_NAMES, type PrayerName, type Reminder} from './types';

export type NextPrayer = {prayer: PrayerName; at: Date; time: string; tomorrow: boolean};

/** أقرب صلاة بعد الآن؛ إن انتهت صلوات اليوم فهي فجر الغد */
export function nextPrayer(prayers: Record<string, string> | undefined, now = new Date()): NextPrayer | null {
  if (!prayers) return null;
  let first: NextPrayer | null = null;
  for (const prayer of PRAYER_NAMES) {
    const time = prayers[prayer];
    const at = hhmmToDate(time, now);
    if (!at) continue;
    if (at.getTime() > now.getTime()) return {prayer, at, time, tomorrow: false};
    if (!first) {
      const tomorrow = hhmmToDate(time, now, 1);
      if (tomorrow) first = {prayer, at: tomorrow, time, tomorrow: true};
    }
  }
  return first;
}

export type UpcomingReminder = {reminder: Reminder; at: Date; isSnoozed?: boolean};

/** التذكيرات المفعّلة القادمة مرتبة بالأقرب (بما فيها المؤجلة مؤقتًا) */
export function upcomingReminders(reminders: Reminder[], now = new Date(), limit = 3): UpcomingReminder[] {
  const items: UpcomingReminder[] = [];
  for (const reminder of reminders) {
    if (!reminder.enabled) continue;
    const at = effectiveNextDueDate(reminder, now);
    if (at && at.getTime() > now.getTime()) {
      const snoozeMs = reminder.snooze_until ? new Date(reminder.snooze_until).getTime() : NaN;
      const isSnoozed = Number.isFinite(snoozeMs) && snoozeMs > now.getTime() && at.getTime() === snoozeMs;
      items.push({reminder, at, isSnoozed});
    }
  }
  return items.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, Math.max(0, limit));
}

/** «بعد 25 د» / «بعد ساعتين و5 د» (or English "in 25 min" / "in 2 hr 5 min") */
export function formatRemaining(ms: number, locale: 'ar' | 'en' = 'ar'): string {
  const isEn = locale === 'en';
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 1) return isEn ? 'Now' : 'الآن';
  if (minutes < 60) return isEn ? `in ${minutes} min` : `بعد ${minutes} د`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (isEn) return m ? `in ${h} hr ${m} min` : `in ${h} hr`;
  return m ? `بعد ${h} س و${m} د` : `بعد ${h} س`;
}
