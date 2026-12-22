// مخزن مشترك لتفضيلات الإشعارات والتذكيرات الشخصية.
// الوضع الأول: السحابة (Supabase RPC). الوضع الاحتياطي: التخزين المحلي — يعمل
// بلا حساب/قاعدة بيانات ويُزامَن لاحقًا. نفس الحقول والجداول تخدم تطبيقات
// الجوال المستقبلية دون تغيير نموذج البيانات.

import {prefsSchema,reminderSchema} from './storage-schema';
import {noteNotifFailure} from './diagnostics';
import {migrateKey, setSchemaVersion} from '../storage/versioned';
import {authClient} from '../auth';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  DEFAULT_SEASONAL_NOTIFICATION_SETTINGS,
  DEFAULT_TASK_NOTIFICATION_SETTINGS,
  type NotificationPreference,
  type Reminder,
} from './types';

const PREFS_CACHE = 'rabbani-notif-prefs-v1';
const REMINDERS_CACHE = 'rabbani-notif-reminders-v1';
// البند 36: إصدار مخطط هذا المفتاح. يزيد عند أي تغيير في شكل التذكير المحفوظ،
// وتُشغَّل الترحيلات في readStoredReminders مرة واحدة فقط لكل جهاز.
const REMINDERS_SCHEMA_VERSION = 1;
/** مفتاح تخزين التذكيرات، لتتبّع تغييراتها من تبويب آخر عبر حدث storage. */
export const REMINDERS_STORAGE_KEY = REMINDERS_CACHE;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** يدمج المُحفَّظ على الطبقات الافتراضية بشكل آمن (بلا حقول تالفة) */
function mergePrefs(stored: unknown, fallback: NotificationPreference): NotificationPreference {
  const checked=prefsSchema.safeParse(stored);
  const value = (checked.success ? checked.data : {}) as Partial<NotificationPreference>;
  const merged: NotificationPreference = {
    ...fallback,
    ...value,
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : fallback.updated_at,
    // فئات الإشعارات موحّدة تحت المفتاح العام الواحد؛ لا تُسترجع تعطيلات فئات محفوظة قديمة.
    categories: {...fallback.categories},
    prayer_settings: {...fallback.prayer_settings, ...(value.prayer_settings ?? {})},
    reminder_settings: {
      ...fallback.reminder_settings,
      ...(value.reminder_settings ?? {}),
      task_notifications: {
        ...DEFAULT_TASK_NOTIFICATION_SETTINGS,
        ...(fallback.reminder_settings?.task_notifications ?? {}),
        ...(value.reminder_settings?.task_notifications ?? {}),
      },
      seasonal_notifications: {
        ...DEFAULT_SEASONAL_NOTIFICATION_SETTINGS,
        ...(fallback.reminder_settings?.seasonal_notifications ?? {}),
        ...(value.reminder_settings?.seasonal_notifications ?? {}),
      },
    },
    quiet_hours: {...fallback.quiet_hours, ...(value.quiet_hours ?? {})},
  };
  for (const prayer of Object.keys(fallback.prayer_settings) as (keyof NotificationPreference['prayer_settings'])[]) {
    merged.prayer_settings[prayer]={...fallback.prayer_settings[prayer],...value.prayer_settings?.[prayer]};
  }
  // لا يوجد خيار «داخل التطبيق فقط»: أي قيمة محفوظة قديمة تُرحَّل إلى «النظام + التطبيق» دون المساس بالتعطيل أو الصمت.
  for (const prayer of Object.keys(merged.prayer_settings) as (keyof NotificationPreference['prayer_settings'])[]) {
    const s = merged.prayer_settings[prayer];
    if (s && (s.channel as string) === 'in_app') merged.prayer_settings[prayer] = {...s, channel: 'both'};
  }
  const rs = merged.reminder_settings;
  if (rs) {
    if ((rs.default_channel as string) === 'in_app') rs.default_channel = 'both';
    if (rs.task_notifications && (rs.task_notifications.channel as string) === 'in_app') rs.task_notifications = {...rs.task_notifications, channel: 'both'};
  }
  merged.global_enabled = value.global_enabled !== false;
  merged.dnd_enabled = value.dnd_enabled === true;
  return merged;
}

function loadLocalPrefs(): NotificationPreference {
  try {
    const raw = storage()?.getItem(PREFS_CACHE);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCE;
    return mergePrefs(JSON.parse(raw), DEFAULT_NOTIFICATION_PREFERENCE);
  } catch {
    // إعدادات تالفة أو غير مقروءة: نرجع للافتراضي ونترك أثرًا يراه المستخدم.
    noteNotifFailure('prefs-read');
    return DEFAULT_NOTIFICATION_PREFERENCE;
  }
}

function sanitizeReminder(value: unknown): Reminder | null {
  const parsed=reminderSchema.safeParse(value);
  if(!parsed.success)return null;
  const item = parsed.data as Partial<Reminder>;
  if (!item || typeof item.id !== 'string' || !item.id
    || typeof item.title !== 'string' || !item.title.trim()
    || typeof item.scheduled_at !== 'string' || Number.isNaN(new Date(item.scheduled_at).getTime())) return null;
  return {
    id: item.id,
    user_id: typeof item.user_id === 'string' ? item.user_id : '',
    title: item.title.slice(0, 200),
    description: typeof item.description === 'string' ? item.description.slice(0, 1000) : '',
    scheduled_at: item.scheduled_at,
    recurrence: (item.recurrence ?? 'none') as Reminder['recurrence'],
    recurrence_config: (item.recurrence_config ?? {}) as Reminder['recurrence_config'],
    sound_id: typeof item.sound_id === 'string' ? item.sound_id : undefined,
    category: typeof item.category === 'string' ? item.category.slice(0, 50) : 'custom',
    linked_goal_id: item.linked_goal_id,
    linked_task_id: item.linked_task_id,
    enabled: item.enabled !== false,
    ...(item.alarm_mode === true ? {alarm_mode: true} : {}),
    snooze_until: typeof item.snooze_until === 'string' ? item.snooze_until : null,
    created_at: typeof item.created_at === 'string' ? item.created_at : new Date().toISOString(),
    updated_at: typeof item.updated_at === 'string' ? item.updated_at : new Date().toISOString(),
  };
}

function loadLocalReminders(): Reminder[] {
  try {
    const raw = storage()?.getItem(REMINDERS_CACHE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeReminder).filter((item): item is Reminder => item !== null);
  } catch {
    // تذكيرات غير مقروءة: لا نُظهرها فارغة بصمت.
    noteNotifFailure('reminders-read');
    return [];
  }
}

/**
 * أحدث نسخة محفوظة من التذكيرات، أو null إن تعذّر التخزين.
 * تُستعمل قبل كل تعديل حتى لا يكتب تبويب قديم فوق تغييرات تبويب آخر.
 */
export function readStoredReminders(): Reminder[] | null {
  if (!storage()) return null;
  // المرور من طبقة التخزين المُصدَّرة: يثبّت إصدار المخطط، ويشغّل أي ترحيل مسجّل لاحقًا مرة واحدة.
  // الترحيل الحالي هوية (لا يغيّر الشكل)، فلا يتغيّر أي سلوك موجود.
  migrateKey(
    REMINDERS_CACHE,
    REMINDERS_SCHEMA_VERSION,
    loadLocalReminders,
    value => saveLocalReminders((value ?? []) as Reminder[]),
    (_from, value) => value,
  );
  return loadLocalReminders();
}

function saveLocalReminders(list: Reminder[]): void {
  try {
    storage()?.setItem(REMINDERS_CACHE, JSON.stringify(list.slice(0, 200)));
    setSchemaVersion(REMINDERS_CACHE, REMINDERS_SCHEMA_VERSION);
  } catch {
    // التخزين قد يكون ممتلئًا؛ التذكيرات تبقى في الذاكرة لهذه الجلسة، ويُسجَّل الفشل.
    noteNotifFailure('reminders-save');
  }
}

export type PrefsSource = 'cloud' | 'local' | 'unknown';

/**
 * مدة الغفوة المحفوظة، للقراءة المتزامنة عند بناء حمولة المنبّه الأصلي.
 * النسخة الأصلية تحتاج الرقم نفسه لتكتبه على زر «تأجيل» وتؤجّل به فعلًا.
 */
export function localSnoozeMinutes(): number {
  const value = loadLocalPrefs().reminder_settings?.snooze_minutes;
  if (typeof value !== 'number' || !Number.isFinite(value)) return 10;
  return Math.max(1, Math.min(120, Math.round(value)));
}

/** يجلب التفضيلات: سحابة أولًا، وإن تعذَّر فالاحتياطي المحلي */
export async function loadPrefs(): Promise<{prefs: NotificationPreference; source: PrefsSource}> {
  if (authClient) {
    try {
      const {data, error} = await authClient.rpc('get_notification_preferences');
      if (!error && data) {
        const prefs = mergePrefs(typeof data === 'string' ? JSON.parse(data) : data, loadLocalPrefs());
        try {storage()?.setItem(PREFS_CACHE, JSON.stringify(prefs))} catch {}
        return {prefs, source: 'cloud'};
      }
    } catch {/* الوقوع في الاحتياطي */}
  }
  return {prefs: loadLocalPrefs(), source: 'local'};
}

/** يحفظ التفضيلات: محليًا دائمًا، وفي السحابة إن توفّرت (نصيحة المستخدم تنتظر النتيجة فقط للحالة السحابية) */
export async function savePrefs(next: NotificationPreference): Promise<{ok: boolean; source: PrefsSource}> {
  const value: NotificationPreference = {...next, updated_at: new Date().toISOString()};
  try {storage()?.setItem(PREFS_CACHE, JSON.stringify(value))} catch {}
  if (authClient) {
    try {
      const {error} = await authClient.rpc('save_notification_preferences', {
        p_global_enabled: value.global_enabled,
        p_categories: value.categories,
        p_prayer_settings: value.prayer_settings,
        p_reminder_settings: value.reminder_settings,
        p_quiet_hours: value.quiet_hours,
        p_dnd_enabled: value.dnd_enabled,
        p_default_sound_id: value.reminder_settings.default_sound_id ?? null,
        p_default_channel: value.reminder_settings.default_channel,
        p_snooze_minutes: value.reminder_settings.snooze_minutes ?? 10,
      });
      if (!error) return {ok: true, source: 'cloud'};
    } catch {/* الوقوع في الحفظ المحلي */}
  }
  return {ok: true, source: 'local'};
}

/** يجلب التذكيرات: سحابة أولًا (مصفوفة الصفوف أو جدول من RPC)، ثم الاحتياطي المحلي */
export async function loadReminders(): Promise<{reminders: Reminder[]; source: PrefsSource}> {
  if (authClient) {
    try {
      const {data, error} = await authClient.rpc('list_reminders');
      if (!error && Array.isArray(data)) {
        const mapped = data.map((row: unknown) => {
          const item = row as Record<string, unknown>;
          return sanitizeReminder({
            ...item,
            scheduled_at: typeof item.scheduled_at === 'string' ? item.scheduled_at : String(item.scheduled_at ?? ''),
          });
        }).filter((item: Reminder | null): item is Reminder => item !== null);
        saveLocalReminders(mapped);
        return {reminders: mapped, source: 'cloud'};
      }
    } catch {/* الوقوع في الاحتياطي */}
  }
  return {reminders: loadLocalReminders(), source: 'local'};
}

/** ينسخ الكتلة المحدَّثة إلى الذاكرة/المحلي، ثم يحاول المزامنة السحابية عبر دالة المُحدِّثة */
export function storeLocalReminder(next: Reminder[], strict = false): Reminder[] {
  if(strict){const target=storage();if(!target)throw new Error("Local storage unavailable");target.setItem(REMINDERS_CACHE,JSON.stringify(next.slice(0,200)));}
  else saveLocalReminders(next);
  return next;
}
