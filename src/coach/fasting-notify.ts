// إشعارات الصيام التلقائية من المدرّب الذكي — الإثنين والخميس والأيام البيض.
// تبني المرشحين من detectSeasonalPrompts نفسها (فتحمل حماية الفقه: لا صيام في
// محرم التراويح ولا في أيام التشريق ولا في رمضان، وتُحترم تفضيلات المستخدم)
// ثم تمرّرهم عبر سياسة الإشعارات المركزية evaluateCoachNotification
// (ساعات السكوت، الميزانية اليومية، منع التكرار، إيقاف المدرّب).
//
// المواعيد (بتوقيت الجهاز):
//  - مساء اليوم السابق للصيام (الأحد والأربعاء 18:00) — تهيئة النية والسحور.
//  - صباح يوم الصيام (الإثنين والخميس 04:30) — يُدفع إلى نهاية ساعات السكوت
//    إن وقعت داخلها كي لا يُبتلع التنبيه الافتراضي (22:00–06:00).
//  - الأبيض الواحد: الثالث عشر من الشهر الهجري فقط (10:00) — لا تحضير الـ12
//    ولا تكرار الـ14 و15، والشهر الهجري يُحسب بتقويم أم القرى عبر hijriParts.

import {localDateKey} from '../day-tracking';
import {deferPastQuietHours} from '../notifications/quiet-hours-defer';
import type {NotificationPreference} from '../notifications/types';
import {detectSeasonalPrompts} from './motivator';
import {
  evaluateCoachNotification,
  isWithinQuietHours,
  type CoachNotificationCandidate,
} from './notification-policy';
import {
  resolveCoachPreferences,
  resolveHijriOffset,
  type CoachPreferences,
  type CoachSettings,
} from './types';

/** تذكير تهيئة الصيام مساء اليوم السابق (الأحد والأربعاء). */
export const PREP_SLOT = {hour: 18, minute: 0} as const;
/** تذكير صباح يوم الصيام (الإثنين والخميس) — يُدفع لاحقًا إذا سبقته ساعات السكوت. */
export const MORNING_SLOT = {hour: 4, minute: 30} as const;
/** يوم الأبيض الواحد: الثالث عشر من الشهر الهجري. */
export const WHITE_DAY_SLOT = {hour: 10, minute: 0} as const;
/** نافذة التسامح: يصل التنبيه متأخرًا إذا فتح التطبيق بعد موعده بقليل (4 ساعات). */
export const FASTING_SLOT_GRACE_MS = 4 * 60 * 60 * 1000;
/** يسبق الموعد هذا الحد فلا يُطلق قبل وقته إلا بـ30 ثانية (فاصل tick). */
const EARLY_TOLERANCE_MS = 30_000;

type ClockSlot = {hour: number; minute: number};

function atHourOn(base: Date, slot: ClockSlot): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), slot.hour, slot.minute, 0, 0);
}

/** يدفع موعد الصيام الصباحي إلى نهاية ساعات السكوت إن وقع داخلها (لا إلى الوراء). */
function shiftPastCoachQuietHours(at: Date, prefs: Required<CoachPreferences>): Date {
  if (!prefs.quietHoursEnabled) return at;
  if (!isWithinQuietHours(at, prefs.quietStart, prefs.quietEnd)) return at;
  const [endHour, endMinute] = prefs.quietEnd.split(':').map(Number);
  const end = atHourOn(at, {hour: endHour, minute: endMinute});
  return end.getTime() > at.getTime() ? end : at;
}

/**
 * ساعات سكوت المدرّب نافذة مستقلة عن ساعات هدوء التطبيق، ونهايتها غير محسوبة داخلها
 * (isWithinQuietHours: current < end)، فالتأجيل يقع على النهاية نفسها. start === end
 * تعني «بلا سكوت».
 */
export function deferPastCoachQuietHours(at: Date, prefs: Required<CoachPreferences>): Date {
  if (!prefs.quietHoursEnabled || prefs.quietStart === prefs.quietEnd) return at;
  if (!isWithinQuietHours(at, prefs.quietStart, prefs.quietEnd)) return at;
  const [endHour, endMinute] = prefs.quietEnd.split(':').map(Number);
  const end = atHourOn(at, {hour: endHour, minute: endMinute});
  if (end.getTime() > at.getTime()) return end;
  return atHourOn(new Date(at.getTime() + 24 * 60 * 60 * 1000), {hour: endHour, minute: endMinute});
}

/** يوم الأبيض في معرّف الموسم `season:white-days:<month>:<day>`، أو null إن لم يكن. */
function whiteDayIdDay(id: string): number | null {
  const match = /^season:white-days:\d+:(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

export type FastingSlot = {at: Date; candidate: CoachNotificationCandidate};

/**
 * مواعيد تنبيهات الصيام لليوم نفسه — خالص وبلا سياسة. يعيد ما يولّده محرّك
 * المواسم لليوم الحالي بتوقيت موعده: تهيئة المساء، صباح الصيام، ويوم الأبيض
 * (13 هجري فقط). تفضيل «صيام السنة» ومعطّل والماضي (رمضان/الحرام) تُلغى هنا أصلًا.
 */
export function fastingSlotsForDay(now: Date, settings?: CoachSettings): FastingSlot[] {
  const prefs = resolveCoachPreferences(settings);
  const prompts = detectSeasonalPrompts(now, {
    hijriOffsetDays: resolveHijriOffset(settings),
    preferences: settings?.preferences,
  });
  const slots: FastingSlot[] = [];
  for (const prompt of prompts) {
    if (prompt.kind !== 'sunnah_fasting') continue;
    let at: Date | null = null;
    if (prompt.id === 'season:prep-monday' || prompt.id === 'season:prep-thursday') {
      at = atHourOn(now, PREP_SLOT);
    } else if (prompt.id === 'season:monday' || prompt.id === 'season:thursday') {
      at = shiftPastCoachQuietHours(atHourOn(now, MORNING_SLOT), prefs);
    } else if (prompt.id.startsWith('season:white-days:')) {
      // يوم واحد فقط (13 هجري)؛ تحضير الـ12 وتكرار الـ14 و15 بلا إشعار.
      if (whiteDayIdDay(prompt.id) !== 13) continue;
      at = atHourOn(now, WHITE_DAY_SLOT);
    }
    if (!at) continue;
    slots.push({
      at,
      candidate: {
        id: prompt.responseKey,
        suggestionId: prompt.responseKey,
        category: 'sunnah_fasting',
        dateKey: prompt.dateKey,
        targetId: prompt.id,
        titleAr: prompt.titleAr,
        titleEn: prompt.titleEn,
        bodyAr: prompt.subtitleAr,
        bodyEn: prompt.subtitleEn,
        priority: 70,
        alreadyCompleted: prompt.response === 'done',
      },
    });
  }
  return slots;
}

export type FastingNotifyInput = {
  now: Date;
  coachSettings?: CoachSettings;
  prefs: NotificationPreference;
  /** false يمنع الإرسال حتى يُمنح إذن النظام؛ undefined = غير معروف فيسمح والسياسة تقرّر. */
  systemPermissionGranted?: boolean;
  /** مفاتيح idempotency المُسلَّمة سابقًا (من مخزن المفاتيح المحترقة في المحرك). */
  sentKeys?: readonly string[];
};

export type DueFastingNotification = {
  /** مفتاح idempotency: coach:sunnah_fasting:<dateKey>:<promptId> */
  key: string;
  candidate: CoachNotificationCandidate;
  at: Date;
};

/**
 * التنبيهات المستحقة الآن من فئة الصيام فقط، بعد تطبيق السياسة المركزية
 * (إذن النظام، السكوت، الفئة، التهدئة، الميزانية اليومية، منع التكرار).
 */
export function dueFastingNotifications(input: FastingNotifyInput): DueFastingNotification[] {
  const {now, coachSettings, prefs} = input;
  const dateKey = localDateKey(now);
  const sentToday = (input.sentKeys ?? []).filter(key => key.includes(`:${dateKey}:`));
  const coachPrefs = resolveCoachPreferences(coachSettings);
  const due: DueFastingNotification[] = [];
  for (const slot of fastingSlotsForDay(now, coachSettings)) {
    // ساعات السكوت تؤجل التنبيه إلى ما بعد النافذة ولا تحذفه: سكوت المدرّب أولًا
    // ثم ساعات هدوء التطبيق. الموعد المؤجل هو ما يظهر في التنبيه القادم.
    const at = deferPastQuietHours(prefs, deferPastCoachQuietHours(slot.at, coachPrefs));
    const late = now.getTime() - at.getTime();
    if (late < -EARLY_TOLERANCE_MS || late > FASTING_SLOT_GRACE_MS) continue;
    const decision = evaluateCoachNotification(slot.candidate, {
      now,
      coachSettings,
      globalNotificationsEnabled: prefs.global_enabled,
      dndEnabled: prefs.dnd_enabled,
      systemPermissionGranted: input.systemPermissionGranted,
      externalQuietHours: prefs.quiet_hours
        ? {
            enabled: prefs.quiet_hours.enabled,
            start: prefs.quiet_hours.start,
            end: prefs.quiet_hours.end,
          }
        : undefined,
      // الموعد صار خارج ساعات السكوت أعلاه، فلا تمنعه السياسة مرة ثانية.
      quietHoursDeferred: true,
      sentTodayCount: sentToday.length,
      sentKeysToday: sentToday,
    });
    if (decision.allowed) {
      due.push({key: decision.idempotencyKey, candidate: slot.candidate, at});
    }
  }
  return due;
}
