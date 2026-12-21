/**
 * ميزانية منبهات واحدة لكل التطبيق.
 *
 * أندرويد يحدّ عدد المنبهات لكل تطبيق؛ تجاوز السقف يعني منبهات لا تُجدول بلا أي خطأ ظاهر،
 * فيصمت الأذان بعد أسبوع من الاستخدام. فالسقف هنا واحد، والتوزيع بالأولوية: الأذان أولًا،
 * ثم التذكيرات، ثم المهام، ثم المراجعة. والفائض لا يُجدول كمنبه بعيد، بل يعتمد على المنبّه
 * اليومي المجدَّد (DailyRefreshReceiver) الذي يعيد الحساب كل يوم.
 */
export const ALARM_BUDGET = 450;

/** حصة كل نوع من السقف. مجموعها أقل من السقف عمدًا، ويبقى الباقي للطابور البعيد. */
export const ALARM_BUDGET_SPLIT = {prayer: 300, reminder: 70, task: 40, review: 10} as const;

export type AlarmKind = keyof typeof ALARM_BUDGET_SPLIT;

export const ALARM_KINDS: readonly AlarmKind[] = ['prayer', 'reminder', 'task', 'review'];

export const ALARM_SPLIT_TOTAL = ALARM_KINDS.reduce((sum, kind) => sum + ALARM_BUDGET_SPLIT[kind], 0);

/** الطابور البعيد (ما بعد الأفق القريب) يأخذ ما تبقّى من السقف بعد حصة الأذان. */
export const FAR_QUEUE_BUDGET = ALARM_BUDGET - ALARM_BUDGET_SPLIT.prayer;

/**
 * يوزّع السقف على ما طلبه المجدوِل: كل نوع يأخذ الأقل من طلبه وحصته، ولا يتجاوز المجموع السقف.
 * الفرق بين الطلب والنتيجة هو ما يجب أن يتولاه المنبّه اليومي المجدَّد.
 */
export function alarmLimits(requested: Partial<Record<AlarmKind, number>>): Record<AlarmKind, number> {
  const limits = {} as Record<AlarmKind, number>;
  let used = 0;
  for (const kind of ALARM_KINDS) {
    const wanted = Math.max(0, Math.floor(requested[kind] ?? 0));
    const allowed = Math.min(wanted, ALARM_BUDGET_SPLIT[kind], ALARM_BUDGET - used);
    limits[kind] = allowed;
    used += allowed;
  }
  return limits;
}

/** هل مجموع المنبهات المطلوبة يتجاوز السقف؟ يُستخدم في الاختبارات والحساب اليومي. */
export function totalRequested(requested: Partial<Record<AlarmKind, number>>): number {
  return ALARM_KINDS.reduce((sum, kind) => sum + Math.max(0, Math.floor(requested[kind] ?? 0)), 0);
}
