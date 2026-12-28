// Full local-storage mobile app mode: all user data, preferences, reminders,
// notifications, Quran progress, and offline packs live strictly on-device.
export const LOCAL_ONLY = true;

/**
 * مفتاح مرحلة الاشتراك — المكان الوحيد الذي يُقرأ منه قرار «هل البيع مفعّل؟».
 *
 *  'test'     (الافتراضي) مرحلة التجربة: كل المزايا مفتوحة للجميع، ولا بيع ولا استعادة،
 *             ولا شاشة تلمّح إلى وجود اشتراك. لا يمكن لأي مسار أن يخصم مبلغًا في هذه المرحلة.
 *  'enforced' مرحلة التشغيل: الباقات والشراء والاستعادة تعمل عبر Google Play،
 *             والبوابات في gates.ts مغلقة لمن لم يشترِ.
 *
 * يُضبط من متغيّر البناء VITE_SUBSCRIPTIONS_PHASE (يمرّره scripts/build-android.mjs
 * من SUBSCRIPTIONS_PHASE). لتفعيل الدفع: `SUBSCRIPTIONS_PHASE=enforced npm run build:android`
 * أو غيّر القيمة الافتراضية في السطر أدناه إلى 'enforced' — لا يوجد مكان ثانٍ يقرر ذلك.
 */
export const SUBSCRIPTION_PHASE: 'test' | 'enforced' =
  import.meta.env.VITE_SUBSCRIPTIONS_PHASE === 'enforced' ? 'enforced' : 'test';

/** هل نحن في مرحلة التجربة (كل المزايا مفتوحة للجميع، بلا بيع)؟ */
export const SUBSCRIPTIONS_TEST_PHASE = SUBSCRIPTION_PHASE === 'test';

/** هل بيع الاشتراك مفعّل في هذا البناء؟ (مشتق من المفتاح أعلاه فقط) */
export const SUBSCRIPTIONS_ENABLED = SUBSCRIPTION_PHASE === 'enforced';
