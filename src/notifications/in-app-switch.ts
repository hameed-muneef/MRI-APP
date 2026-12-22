// مفتاح «تفعيل الإشعارات داخل المنصة» من صفحة الحساب. مصدره سحابي
// (user_preferences.notification_preferences.enabled)، ويُحفظ هنا مرآةً محلية كي يقرأه
// التسليم داخل التطبيق بشكل متزامن دون انتظار الشبكة. الإيقاف يوقف ما يصل داخل
// التطبيق فقط (مركز الإشعارات والتنبيه العائم)؛ إشعارات النظام تبقى كما هي.
export const IN_APP_NOTIFICATIONS_KEY = 'rabbani-in-app-notifications-v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;

function defaultStorage(): StorageLike {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** مفعّلة ما لم يُحفظ الإيقاف صراحةً: القيمة الغائبة أو التالفة تعني «مفعّلة». */
export function isInAppNotificationsEnabled(storage: StorageLike = defaultStorage()): boolean {
  try {
    return storage?.getItem(IN_APP_NOTIFICATIONS_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** يحفظ المرآة المحلية للمفتاح؛ تُستدعى عند تحميل الملف الشخصي وعند حفظ الإعدادات. */
export function setInAppNotificationsEnabled(enabled: boolean, storage: StorageLike = defaultStorage()): void {
  try {
    storage?.setItem(IN_APP_NOTIFICATIONS_KEY, enabled ? 'on' : 'off');
  } catch {
    // التخزين غير متاح: يبقى الافتراضي «مفعّلة» حتى تُحفظ القيمة في مكان يقبل الكتابة.
  }
}
