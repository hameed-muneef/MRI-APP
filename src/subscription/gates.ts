import { FREE_GOAL_LIMIT } from './entitlement';

// قواعد الحدود المجانية لباقة «الربانيون بلس».
// `enforced` = false تعني لا قيود (الويب، أو قبل تفعيل VITE_SUBSCRIPTIONS_ENABLED=true على أندرويد).
// القاعدة الذهبية: المواقيت والقبلة والقرآن والتفسير والأذكار والأذان الأساسي ومهام اليوم لا تُقفل أبدًا.

export type SubscriptionReason =
  | 'general'
  | 'goals'
  | 'mosques'
  | 'planners'
  | 'hifz_audio'
  | 'offline_audio'
  | 'muhasabah'
  | 'adhan_voices'
  | 'digest';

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

/** تغيير الدولة أو المدينة في المساجد ميزة مدفوعة. */
export function canChangeMosqueLocation(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** التخطيط الأسبوعي والشهري والأجندة طويلة المدى ميزة مدفوعة (التخطيط اليومي مجاني دائمًا). */
export function canUseLongTermPlanners(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** التسجيل الصوتي للتسميع في مصحف الحفظ ميزة مدفوعة (القراءة والتمارين مجانية). */
export function canUseVoiceRecitation(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** تنزيل السور والتفاسير للاستماع/القراءة أوفلاين ميزة مدفوعة (البث والقراءة الأساسية مجانية). */
export function canDownloadOfflineAudio(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** المسارات المتقدمة ومرآة النفس في «حاسب نفسك» ميزة مدفوعة (وقفة اليوم الأساسية مجانية). */
export function canUseAdvancedMuhasabah(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** استيراد وتصدير النسخ الاحتياطية المحلية (JSON) متاح مجانًا دائمًا لجميع المستخدمين. */
export function canExportImportBackup(_premium?: boolean, _enforced?: boolean): boolean {
  return true;
}

/** استيراد أصوات مخصصة أو استخدام أصوات المؤذنين الإضافية ميزة مدفوعة (الأذان الأساسي مجاني دائمًا). */
export function canUseCustomAudioLibrary(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}

/** هل صوت الأذان المدمج متاح في الباقة الحالية؟ أول مؤذن مجاني دائمًا. */
export function isAdhanVoiceUnlocked(index: number, premium: boolean, enforced: boolean): boolean {
  if (!enforced || premium) return true;
  return index <= 0;
}

/** ملخص الإنجاز الشهري وحصاد رمضان وبطاقة الإنجاز القابلة للحفظ ميزة مدفوعة (الإنجاز اليومي والأسبوعي مجاني دائمًا). */
export function canUseMonthlyDigest(premium: boolean, enforced: boolean): boolean {
  return !enforced || premium;
}
