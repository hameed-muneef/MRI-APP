// محرك التسليم الحي — يستدعي أحداث المنبهات وأذان الصلاة عند استحقاقها.
// صريح بشأن قيود المتصفح: التسليم يعمل فقط أثناء فتح التطبيق، ولا يوازي أذان
// الجهاز الأصلي. هذا موثق في صفحة الإعدادات ويُوحَّد مع المستقبل عبر PlatformAdapter.

import {useEffect, useRef} from 'react';
import {nextDueDate} from './scheduler';
import {dailyPrayerEvents, isPrayerEventAllowed, type PrayerEvent} from './prayer-planner';
import {dailyTaskEvents, isTaskEventAllowed, type TaskEvent, type TaskScheduleContext} from './task-planner';
import {isReminderAllowed} from './rules';
import {deferPastQuietHours, quietHoursSpanMinutes} from './quiet-hours-defer';
import type {NotificationPreference, Reminder} from './types';
import type {MemorizationPassage} from '../quran/types';
import {dueFastingNotifications} from '../coach/fasting-notify';
import type {CoachNotificationCandidate} from '../coach/notification-policy';
import type {CoachSettings} from '../coach/types';

export type DueItem =
  | {kind: 'reminder'; key: string; reminder: Reminder; at: Date}
  | {kind: 'prayer'; key: string; event: PrayerEvent; at: Date; silent: boolean}
  | {kind: 'review'; key: string; passage: MemorizationPassage; at: Date}
  | {kind: 'task'; key: string; event: TaskEvent; at: Date}
  | {kind: 'coach'; key: string; candidate: CoachNotificationCandidate; at: Date};

/** مدخلات فئة صيام المدرّب التي تُقيَّم داخل pickDueItems بنفس سياسة الإشعارات المركزية. */
export type CoachDueInput = {
  settings?: CoachSettings;
  systemPermissionGranted?: boolean;
};

/**
 * نطاق عمل خالص: يجمع المستحقات الآن (يسمح بالأحداث المتأخرة حتى 60 دقيقة للمنبهات
 * و10 دقائق للصلاة والمهام كي لا يفلت حدث جاء التطبيق بعده بقليل) ويستثني ما سُلِّم سابقًا.
 */
export function pickDueItems(
  reminders: Reminder[],
  prayers: Record<string, string> | null,
  prefs: NotificationPreference,
  fired: ReadonlySet<string>,
  now = new Date(),
  passages?: MemorizationPassage[],
  taskContext?: TaskScheduleContext,
  coach?: CoachDueInput,
): DueItem[] {
  const due: DueItem[] = [];
  if (prefs.global_enabled) {
    // نافذة الالتقاط تمتد بقدر ساعات الهدوء: تذكير أُزيل من داخل النافذة إلى ما بعدها
    // يبقى مرشحًا حتى موعده المؤجَّل، فلا يضيع بينما يمشي المؤشر إلى اليوم التالي.
    const quietSpanMs = quietHoursSpanMinutes(prefs) * 60 * 1000;
    const probe = new Date(now.getTime() - 60 * 60 * 1000 - 1 - quietSpanMs);
    for (const reminder of reminders) {
      if (!reminder.enabled) continue;
      const next = nextDueDate(reminder, probe);
      const snoozeRaw = reminder.snooze_until ? new Date(reminder.snooze_until) : null;
      const snooze = snoozeRaw && !isNaN(snoozeRaw.getTime()) ? snoozeRaw : null;
      const candidates: Date[] = [];
      if (snooze) {
        candidates.push(snooze);
      }
      if (next) {
        // إذا وُجد تأجيل لاحق لوقت الموعد القريب نفسه، قدّم وقت التأجيل فقط لهذا الاستحقاق
        const supersededBySnooze = Boolean(
          snooze
          && snooze.getTime() > next.getTime()
          && snooze.getTime() - next.getTime() <= 60 * 60 * 1000,
        );
        if (!supersededBySnooze && (!snooze || snooze.getTime() !== next.getTime())) {
          candidates.push(next);
        }
      }
      if (candidates.length === 0) continue;
      if (!isReminderAllowed(reminder, prefs, now)) continue;
      for (const planned of candidates) {
        // ساعات الهدوء تؤجل ولا تحذف: الموعد المؤجَّل هو ما يُسلَّم ويُخزَّن في المفتاح.
        const effective = deferPastQuietHours(prefs, planned);
        const late = now.getTime() - effective.getTime();
        if (late > 60 * 60 * 1000) continue; // ضاع موعده منذ أكثر من ساعة
        const key = `rem:${reminder.id}:${effective.toISOString()}`;
        if (fired.has(key)) continue;
        // أطلق فقط إذا كان مستحقًا (≤2 دقائق متأخر) أو خلال 30 ثانية في المستقبل (فاصل tick)
        if (late >= -30000 && late <= 60 * 60 * 1000) {
          due.push({kind: 'reminder', key, reminder, at: effective});
        }
      }
    }
  }
  if (prayers) {
    for (const event of dailyPrayerEvents(prayers, prefs, now)) {
      if (!isPrayerEventAllowed(event, prefs, now)) continue;
      // الأذان ومنبّه الصلاة لا يُكتمان بساعات الهدوء أبدًا. تذكيرا «قبل» و«بعد»
      // يُزاحان بعد النافذة بدل أن يُسقطا.
      const at = event.kind === 'at' ? event.at : deferPastQuietHours(prefs, event.at);
      const late = now.getTime() - at.getTime();
      if (late > 10 * 60 * 1000) continue;
      if (late < -30000 || late > 10 * 60 * 1000) continue;
      if (fired.has(event.key) || fired.has(`${event.key}:done`)) continue;
      const silent = prefs.prayer_settings?.[event.prayer]?.adhan_type === 'silent';
      due.push({kind: 'prayer', key: event.key, event: {...event, at}, at, silent});
    }
  }
  // Memorization review notifications
  if (passages && passages.length > 0) {
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (const passage of passages) {
      if (!passage.dueDate || passage.dueDate > today) continue;
      const key = `review:${passage.id}:${passage.dueDate}`;
      if (fired.has(key) || fired.has(`${key}:done`)) continue;
      if (!prefs.global_enabled) continue;
      if (prefs.categories?.['reminder'] === false) continue;
      if (prefs.dnd_enabled) continue;
      const nine = new Date(now);
      nine.setHours(9, 0, 0, 0);
      if (now < nine) continue;
      // ساعات الهدوء تؤجل مراجعة الحفظ ولا تحذفها: لا تُسلَّم قبل موعدها المؤجل.
      const at = deferPastQuietHours(prefs, nine < now ? now : nine);
      if (now < at) continue;
      due.push({kind: 'review', key, passage, at});
    }
  }
  if (taskContext) {
    for (const event of dailyTaskEvents(taskContext, prefs, now, 1)) {
      if (!isTaskEventAllowed(event, prefs, now)) continue;
      // تذكير المهمة يؤجل بعد ساعات الهدوء ولا يُحذف.
      const at = deferPastQuietHours(prefs, event.at);
      const late = now.getTime() - at.getTime();
      if (late > 10 * 60 * 1000) continue;
      if (late < -30000 || late > 10 * 60 * 1000) continue;
      if (fired.has(event.key) || fired.has(`${event.key}:done`)) continue;
      due.push({kind: 'task', key: event.key, event: {...event, at}, at});
    }
  }
  if (coach) {
    // مفاتيح الصيام المُسلَّمة سابقًا (مفتاح coach:* يُخزَّن بلا لاحق :done)
    const sentKeys: string[] = [];
    for (const key of fired) {
      if (!key.startsWith('coach:')) continue;
      sentKeys.push(key.endsWith(':done') ? key.slice(0, -':done'.length) : key);
    }
    for (const item of dueFastingNotifications({
      now,
      coachSettings: coach.settings,
      prefs,
      systemPermissionGranted: coach.systemPermissionGranted,
      sentKeys,
    })) {
      due.push({kind: 'coach', key: item.key, candidate: item.candidate, at: item.at});
    }
  }
  return due.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export const FIRED_KEY = 'rabbani-notif-fired-v1';

export function dayKeyOf(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export type FiredStore = Record<string, string[]>;

/** مفاتيح الأحداث المُسلَّمة محليًا — تمنع التكرار حتى بعد إعادة فتح التطبيق */
export function loadFiredKeys(storage: Pick<Storage, 'getItem'> | null): Set<string> {
  try {
    if (!storage) return new Set();
    const raw = storage.getItem(FIRED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as FiredStore;
    const merged = new Set<string>();
    for (const list of Object.values(parsed)) for (const key of list ?? []) merged.add(key);
    return merged;
  } catch {
    return new Set();
  }
}

/** يحفظ المفاتيح مقدمة اليوم الحالي، ويحتفظ بيوم أمس ومفاتيح المنبهات الأخيرة فقط */
export function saveFiredKeys(storage: Pick<Storage, 'getItem'|'setItem'> | null, keys: ReadonlySet<string>): void {
  try {
    if (!storage || !keys.size) return;
    const today = dayKeyOf();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = dayKeyOf(yesterdayDate);
    const store: FiredStore = {
      [today]: [],
      [yesterday]: [],
    };
    const reminderKeys: string[] = [];
    for (const key of keys) {
      if (key.startsWith('prayer:') || key.startsWith('task:')) {
        const match = /^(?:prayer|task):(\d{4}-\d{2}-\d{2}):/.exec(key);
        if (!match) continue;
        const bucket = match[1] === today ? today : match[1] === yesterday ? yesterday : null;
        if (bucket && store[bucket].length < 200) store[bucket].push(key);
      } else {
        reminderKeys.push(key);
      }
    }
    store[today].push(...reminderKeys.slice(-300));
    storage.setItem(FIRED_KEY, JSON.stringify(store));
  } catch {
    // التخزين قد يكون غير متاح؛ التكرار محتمل لكن لا عطل وظيفي
  }
}

type WatcherInput = {
  reminders: Reminder[];
  prayers: Record<string, string> | null;
  prefs: NotificationPreference;
  passages?: MemorizationPassage[];
  taskContext?: TaskScheduleContext;
  coachSettings?: CoachSettings;
  coachPermissionGranted?: boolean;
};

/**
 * يراقب المستحقات كل 30 ثانية ويستدعي رد التسليم لكل حدث مستحق مرة واحدة فقط.
 * المُغلّفات القيمة تُمرر عبر refs فتبقى دائمًا آخر قيمة.
 */
export function useDueWatcher(
  getInput: () => WatcherInput | null,
  deliver: (item: DueItem) => void,
  storage: Pick<Storage, 'getItem'|'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  const inputRef = useRef<() => WatcherInput | null>(getInput);
  const deliverRef = useRef<(item: DueItem) => void>(deliver);
  inputRef.current = getInput;
  deliverRef.current = deliver;

  useEffect(() => {
    const fired = loadFiredKeys(storage);
    const tick = () => {
      const input = inputRef.current();
      if (!input) return;
      const now = new Date();
      const due = pickDueItems(input.reminders, input.prayers, input.prefs, fired, now, input.passages, input.taskContext, {
        settings: input.coachSettings,
        systemPermissionGranted: input.coachPermissionGranted,
      });
      if (!due.length) return;
      for (const item of due) {
        // مفاتيح المدرّب (coach:*) تُخزَّن بلا :done كي تُقرأ كمفاتيح idempotency في السياسة.
        fired.add(item.kind === 'reminder' || item.kind === 'coach' ? item.key : `${item.key}:done`);
        try {deliverRef.current(item)} catch {/* فشل توصيل واحد لا يعطل بقية المستحقات */}
      }
      saveFiredKeys(storage, fired);
    };
    tick();
    const timer = window.setInterval(tick, 30000);
    const onVisible = () => {if (document.visibilityState === 'visible') tick()};
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [storage]);
}

export type {PrayerEvent, TaskEvent, TaskScheduleContext};
