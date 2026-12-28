import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { isSubscriptionEnforced, refreshEntitlement } from './billing';
import { hasPremiumAccess, parseEntitlement, readEntitlementRaw, subscribeEntitlement } from './entitlement';
import { getNativeDecision, isAndroidNative, loadSecureDecision, subscribeNativeDecision, type NativeDecision } from './secure-entitlement';
import { visibleGoals } from './gates';
import { SUBSCRIPTIONS_TEST_PHASE } from '../config';

/**
 * قرار «هل هذا المستخدم مالك للباقة؟» في صورة دالة نقية، كي يُختبر مباشرة دون DOM.
 * في مرحلة التجربة: نعم للجميع. وفي غير ذلك: القرار يأتي من الطبقة الأصلية على أندرويد
 * (توقيع الشراء + تحقق Play) أو من سجل الويب. لا يوجد مسار يمنح الباقة بلا شراء.
 */
export function resolvePremium({
  testPhase,
  enforced,
  android,
  native,
  raw,
  nowMs,
}: {
  testPhase: boolean;
  enforced: boolean;
  android: boolean;
  native: NativeDecision | null;
  raw: string;
  nowMs: number;
}): boolean {
  if (testPhase) return true;
  if (!enforced) return false;
  if (android) return native?.premium === true;
  return hasPremiumAccess(parseEntitlement(raw), nowMs);
}

/**
 * حالة الصلاحية الحالية. على أندرويد المصدر هو قرار الطبقة الأصلية (متجر مشفّر + تحقق Play)،
 * ولا يُقرأ localStorage كدليل. على الويب يبقى السلوك القديم.
 */
export function useEntitlement(): { enforced: boolean; premium: boolean } {
  const native = useSyncExternalStore(subscribeNativeDecision, getNativeDecision, () => null);
  const raw = useSyncExternalStore(subscribeEntitlement, () => readEntitlementRaw(), () => '');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const enforced = isSubscriptionEnforced();
  const premium = useMemo(
    () => resolvePremium({
      testPhase: SUBSCRIPTIONS_TEST_PHASE,
      enforced,
      android: isAndroidNative(),
      native,
      raw,
      nowMs: Date.now(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enforced, native, raw, tick],
  );
  return { enforced, premium };
}

/**
 * يسأل Play عند فتح التطبيق وعند الرجوع من الخلفية. على أندرويد يقرأ القرار المخزّن أولًا
 * (فيعمل بلا اتصال داخل المهلة)، ثم يحدّثه من Play.
 */
export function useEntitlementRefresh(): void {
  useEffect(() => {
    if (!isSubscriptionEnforced()) return;
    if (isAndroidNative()) {
      void loadSecureDecision().then(() => refreshEntitlement());
    } else {
      void refreshEntitlement();
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshEntitlement();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}

export function useVisibleGoals<T extends { id: string }>(goals: T[]): { goals: T[]; hidden: number } {
  const { enforced, premium } = useEntitlement();
  const shown = useMemo(() => visibleGoals(goals, premium, enforced), [goals, premium, enforced]);
  return { goals: shown, hidden: goals.length - shown.length };
}
