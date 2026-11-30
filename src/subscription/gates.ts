import { FREE_GOAL_LIMIT, FREE_MOSQUE_COUNTRY_LIMIT } from './entitlement';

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

export const FREE_COUNTRIES_KEY = 'rb.mosque-free-countries.v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readFreeCountries(storage: StorageLike | null): string[] {
  try {
    const raw = storage?.getItem(FREE_COUNTRIES_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && /^[A-Z]{2}$/.test(x)).slice(0, FREE_MOSQUE_COUNTRY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

/** أول دولتين يفتح المستخدم مساجدهما تبقيان مجانيتين دائمًا. يسجّل الدولة إن بقي مكان. */
export function registerFreeCountry(storage: StorageLike | null, code: string): string[] {
  const cc = code.toUpperCase();
  const list = readFreeCountries(storage);
  if (!storage) return list;
  if (!/^[A-Z]{2}$/.test(cc) || list.includes(cc) || list.length >= FREE_MOSQUE_COUNTRY_LIMIT) return list;
  const next = [...list, cc];
  try {
    storage?.setItem(FREE_COUNTRIES_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function isMosqueCountryLocked(freeCountries: string[], code: string, premium: boolean, enforced: boolean): boolean {
  const cc = code.toUpperCase();
  if (!enforced || premium || !/^[A-Z]{2}$/.test(cc)) return false;
  return !freeCountries.includes(cc) && freeCountries.length >= FREE_MOSQUE_COUNTRY_LIMIT;
}
