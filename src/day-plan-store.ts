// مخزن «يومي مع الله» مُقيَّدًا بالتاريخ: لكل يوم خطته وحدها.
// كان الحفظ سابقًا في خطة واحدة عامة (dayPlan)، فكان اختيار تاريخ في المخطِّط
// يغيّر تاريخ التنبيه فقط ولا يغيّر نطاق الخطة. هنا تُفتح كل خطة بتاريخها
// (YYYY-MM-DD محلي)، ويُنسخ عمل اليوم السابق بضغطة واحدة بدل جعل كل خطة عامة.
import type {ActivityTiming} from './day-timing';

export type DayPlanActivity = {
  id: string;
  title: string;
  timing?: ActivityTiming;
  duration?: number;
  scheduleStatus?: 'initial' | 'confirmed';
};
export type DayPlan = {
  activities: Record<string, DayPlanActivity[]>;
  completed: Record<string, string>;
  workStart: string;
  sleep: string;
  defaultsVersion?: number;
};
export type DayPlans = Record<string, DayPlan>;

/** نسخة ترحيل الخطة العامة القديمة إلى خطة اليوم. تُكتب في الحالة كي لا يتكرر الترحيل. */
export const DAY_PLAN_MIGRATION_VERSION = 1;

export function emptyDayPlan(): DayPlan {
  return {activities: {}, completed: {}, workStart: '', sleep: ''};
}

export function planActivityCount(plan?: DayPlan): number {
  if (!plan?.activities) return 0;
  let count = 0;
  for (const items of Object.values(plan.activities)) {
    for (const item of items ?? []) if (item?.title?.trim()) count += 1;
  }
  return count;
}

/** هل في الخطة عمل فعلي؟ الخطة الفارغة (بلا أعمال) لا تُعدّ خطة. */
export function planHasContent(plan?: DayPlan): boolean {
  return planActivityCount(plan) > 0;
}

export function planForDate(plans: DayPlans | undefined, date: string): DayPlan | undefined {
  return plans?.[date];
}

export function setPlanForDate(plans: DayPlans | undefined, date: string, plan: DayPlan): DayPlans {
  return {...(plans ?? {}), [date]: plan};
}

/** يعدّل خطة يوم واحد فقط، ويحذف المدخل إذا أعاد التعديل undefined. */
export function withPlanForDate(
  plans: DayPlans | undefined,
  date: string,
  change: (plan: DayPlan | undefined) => DayPlan | undefined,
): DayPlans {
  const next = {...(plans ?? {})};
  const result = change(next[date]);
  if (result === undefined) delete next[date];
  else next[date] = result;
  return next;
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const at = new Date(year, month - 1, day, 12);
  return at.getFullYear() === year && at.getMonth() === month - 1 && at.getDate() === day;
}

/** يزحف على التواريخ بالتوقيت المحلي، ومنتصف النهار يتجنب تغيّر الساعة الصيفية. */
export function dateKeyOffset(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const at = new Date(year, (month ?? 1) - 1, day ?? 1, 12);
  at.setDate(at.getDate() + days);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}

/**
 * بعد تغيّر اليوم والتطبيق مفتوح: التاريخ الذي كان «اليوم» يتبع اليوم الجديد،
 * والتاريخ الذي اختاره المستخدم بنفسه يبقى كما هو.
 */
export function followRollover(key: string, previousToday: string, nextToday: string): string {
  return key === previousToday ? nextToday : key;
}

/** خطة المتابعة: الأعمال المؤكدة فقط؛ المبدئية تبقى في المخطط ولا تدخل سجل المحاسبة. */
export function confirmedOnlyPlan(plan: DayPlan): DayPlan {
  const activities: Record<string, DayPlanActivity[]> = {};
  for (const [slotId, items] of Object.entries(plan.activities ?? {})) {
    activities[slotId] = (items ?? []).filter(item => item.scheduleStatus !== 'initial');
  }
  return {...plan, activities};
}

/** أقرب يوم سابق فيه خطة فعلية؛ يتجاوز الأيام الفارغة بدل أن يتوقف عند أمس وحده. */
export function previousPlanDate(plans: DayPlans | undefined, date: string): string | undefined {
  if (!plans) return undefined;
  const earlier = Object.keys(plans).filter(key => key < date && planHasContent(plans[key]));
  if (!earlier.length) return undefined;
  earlier.sort();
  return earlier[earlier.length - 1];
}

/** وقت الساعة لعمل ثُبِّت بتوقيت مطلق (المرساة «منتصف الليل»)؛ غيره يعتمد على المواقيت. */
export function activityClockTime(activity: DayPlanActivity): string | undefined {
  const timing = activity.timing;
  if (!timing || timing.anchor !== 'منتصف الليل') return undefined;
  const minutes = ((Math.round(timing.offset) % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export type CarrySchedule = {
  title: string;
  sourceLabel: string;
  initialDate?: string;
  initialSlot?: string;
  initialTime?: string;
  confirmedDate?: string;
  confirmedSlot?: string;
  confirmedTime?: string;
  notifyEnabled?: boolean;
  remindBeforeMinutes?: number;
  alarmMode?: boolean;
  soundId?: string;
};

export type CarryForwardStatus = 'copied' | 'nothing-new' | 'no-source';
export type CarryForwardResult<S extends CarrySchedule> = {
  plans: DayPlans;
  schedules: Record<string, S>;
  status: CarryForwardStatus;
  source?: string;
  copied: number;
  skipped: number;
  alertsCopied: number;
};

const normaliseTitle = (title: string) => title.trim().replace(/\s+/g, ' ');

/**
 * نسخ خطة أقرب يوم سابق إلى يوم الهدف.
 * النسخ غير هدّام: لا يحذف عملًا موجودًا في يوم الهدف، ويتخطى الأعمال التي
 * يحمل اليوم نفس عنوانها. التنبيهات المرتبطة بالأعمال المنسوخة تنتقل معها إلى
 * تاريخ الهدف، لأن مفتاح التنبيه `dayplan:<id>` مرتبط بالعمل نفسه.
 */
export function carryForwardPlan<S extends CarrySchedule>(
  plans: DayPlans | undefined,
  schedules: Record<string, S>,
  targetDate: string,
  options: {newId?: () => string} = {},
): CarryForwardResult<S> {
  const source = previousPlanDate(plans, targetDate);
  const nextPlans = {...(plans ?? {})};
  if (!source || !plans) {
    return {plans: nextPlans, schedules, status: 'no-source', copied: 0, skipped: 0, alertsCopied: 0};
  }
  const sourcePlan = plans[source];
  const target = nextPlans[targetDate] ?? emptyDayPlan();
  const newId = options.newId ?? (() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `carried-${Date.now()}-${Math.random().toString(16).slice(2)}`));

  const titles = new Set<string>();
  for (const items of Object.values(target.activities ?? {})) {
    for (const item of items ?? []) titles.add(normaliseTitle(item.title));
  }

  const activities: Record<string, DayPlanActivity[]> = {...(target.activities ?? {})};
  const nextSchedules = {...schedules};
  let copied = 0;
  let skipped = 0;
  let alertsCopied = 0;

  for (const [slotId, items] of Object.entries(sourcePlan.activities ?? {})) {
    for (const item of items ?? []) {
      const title = normaliseTitle(item.title ?? '');
      if (!title) continue;
      if (titles.has(title)) {
        skipped += 1;
        continue;
      }
      titles.add(title);
      const copy: DayPlanActivity = {...item, id: newId()};
      activities[slotId] = [...(activities[slotId] ?? []), copy];
      copied += 1;
      const sourceKey = `dayplan:${item.id}`;
      const alert = schedules[sourceKey];
      if (alert) {
        const time = alert.initialTime ?? alert.confirmedTime ?? activityClockTime(item);
        nextSchedules[`dayplan:${copy.id}`] = {
          ...alert,
          title: item.title,
          initialDate: targetDate,
          initialTime: time,
          confirmedDate: alert.confirmedDate ? targetDate : undefined,
          confirmedTime: alert.confirmedDate ? (alert.confirmedTime ?? time) : undefined,
        };
        alertsCopied += 1;
      }
    }
  }

  nextPlans[targetDate] = {
    ...target,
    activities,
    workStart: target.workStart || sourcePlan.workStart,
    sleep: target.sleep || sourcePlan.sleep,
    defaultsVersion: target.defaultsVersion ?? sourcePlan.defaultsVersion,
  };

  return {plans: nextPlans, schedules: nextSchedules, status: copied > 0 ? 'copied' : 'nothing-new', source, copied, skipped, alertsCopied};
}

export type DayPlanState = {dayPlan?: DayPlan; dayPlans?: DayPlans; dayPlanMigration?: number};

export type DayPlanMigrationReason = 'moved' | 'merged-into-existing' | 'empty-dropped' | 'already-migrated' | 'no-legacy';
export type DayPlanMigrationResult<T> = {state: T; migrated: boolean; date?: string; activities?: number; reason: DayPlanMigrationReason};

/**
 * ترحيل الخطة العامة القديمة إلى خطة اليوم.
 * آمن التكرار: يحذف الحقل القديم ويكتب نسخة الترحيل، فلا يعمل مرتين على الحالة
 * نفسها. الخطة الفارغة لا تُنشئ مدخلًا ليوم اليوم (لا شيء يُنقل).
 */
export function migrateLegacyDayPlan<T extends DayPlanState>(state: T, todayKey: string): DayPlanMigrationResult<T> {
  const legacy = state.dayPlan;
  const version = state.dayPlanMigration ?? 0;

  if (version >= DAY_PLAN_MIGRATION_VERSION) {
    if (!legacy) return {state, migrated: false, reason: 'already-migrated'};
    const cleaned = {...state};
    delete cleaned.dayPlan;
    return {state: cleaned as T, migrated: false, reason: 'already-migrated'};
  }
  if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) {
    return {state, migrated: false, reason: 'no-legacy'};
  }

  const plans = {...(state.dayPlans ?? {})};
  const existing = plans[todayKey];
  const legacyCount = planActivityCount(legacy);
  let reason: DayPlanMigrationReason;

  if (legacyCount === 0) {
    reason = 'empty-dropped';
  } else if (existing && planHasContent(existing)) {
    // نادر: خطة لهذا اليوم أُنشئت قبل الترحيل (استرجاع نسخة احتياطية قديمة مثلًا).
    // نُلحق أعمال الخطة القديمة غير الموجودة بالعنوان، فلا يضيع عمل.
    const titles = new Set<string>();
    for (const items of Object.values(existing.activities ?? {})) for (const item of items ?? []) titles.add(normaliseTitle(item.title));
    const activities: Record<string, DayPlanActivity[]> = {...(existing.activities ?? {})};
    for (const [slotId, items] of Object.entries(legacy.activities ?? {})) {
      for (const item of items ?? []) {
        const title = normaliseTitle(item.title ?? '');
        if (!title || titles.has(title)) continue;
        titles.add(title);
        activities[slotId] = [...(activities[slotId] ?? []), item];
      }
    }
    plans[todayKey] = {...existing, activities};
    reason = 'merged-into-existing';
  } else {
    plans[todayKey] = {
      activities: {...(legacy.activities ?? {})},
      completed: {...(legacy.completed ?? {})},
      workStart: legacy.workStart ?? '',
      sleep: legacy.sleep ?? '',
      defaultsVersion: legacy.defaultsVersion,
    };
    reason = 'moved';
  }

  const next = {...state, dayPlans: plans, dayPlanMigration: DAY_PLAN_MIGRATION_VERSION};
  delete next.dayPlan;
  return {state: next as T, migrated: true, date: todayKey, activities: legacyCount, reason};
}
