// قواعد السماح بتسليم التذكيرات الشخصية (نطاق عمل خالص): الإيقاف العام، عدم الإزعاج، الفئة.
// ساعات الهدوء ليست هنا: لا تُسقط تذكيرًا أبدًا، بل يُزاح موعده إلى ما بعد النافذة
// (quiet-hours-defer.ts)، فالقاعدة تُجيب فقط: هل يصل هذا التذكير من عدمه.

import {type NotificationPreference, type Reminder} from './types';

export function isReminderAllowed(
  reminder: Pick<Reminder, 'category'>,
  prefs: NotificationPreference,
  _now = new Date(),
): boolean {
  if (!prefs.global_enabled || prefs.dnd_enabled) return false;
  if (prefs.categories?.[reminder.category] === false) return false;
  return true;
}
