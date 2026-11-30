import { FREE_GOAL_LIMIT } from './entitlement';

// قواعد الحدود المجانية. `enforced` = false تعني لا قيود (الويب، أو الاشتراك مغلق).
// المواقيت والقبلة والقرآن والأذان الأساسي لا تمرّ من هنا أبدًا.

/** هل يستطيع المستخدم إنشاء هدف جديد؟ العدّ على كل الأهداف المحفوظة بما فيها المخفية. */
export function canCreateGoal(totalGoals: number, premium: boolean, enforced: boolean): boolean {
  return !enforced || premium || totalGoals < FREE_GOAL_LIMIT;
}

/** الأهداف الظاهرة: دون اشتراك يبقى أول هدفين (بترتيب الحفظ) والباقي مخفي لا محذوف. */
export function visibleGoals<T>(goals: T[], premium: boolean, enforced: boolean): T[] {
  if (!enforced || premium || goals.length <= FREE_GOAL_LIMIT) return goals;
  return goals.slice(0, FREE_GOAL_LIMIT);
}

/** يعيد تعديلات الأهداف الظاهرة إلى القائمة الكاملة دون إسقاط المخفية. */
export function mergeGoalEdits<T extends { id: string }>(all: T[], visible: T[], next: T[]): T[] {
  if (visible === all) return next;
  const shown = new Set(visible.map((g) => g.id));
  const hidden = all.filter((g) => !shown.has(g.id));
  const kept = new Set(next.map((g) => g.id));
  return [...next, ...hidden.filter((g) => !kept.has(g.id))];
}

/** المساجد المجانية: مسجد واحد فقط، الأقرب إلى موقع المستخدم. */
export const FREE_MOSQUE_LIMIT = 1;

/** المساجد الظاهرة: الأقرب وحده بلا اشتراك، والقائمة كاملة بالاشتراك. */
export function visibleMosques<T>(mosques: T[], premium: boolean, enforced: boolean): T[] {
  if (!enforced || premium) return mosques;
  return mosques.slice(0, FREE_MOSQUE_LIMIT);
}

/** تغيير الدولة أو المدينة ميزة مدفوعة. */
export function canChangeMosqueLocation(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}
