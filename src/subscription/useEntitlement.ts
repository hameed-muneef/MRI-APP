import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { isSubscriptionEnforced, refreshEntitlement } from './billing';
import { hasPremiumAccess, parseEntitlement, readEntitlementRaw, subscribeEntitlement } from './entitlement';
import { getNativeDecision, isAndroidNative, loadSecureDecision, subscribeNativeDecision } from './secure-entitlement';
import { visibleGoals } from './gates';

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
  const premium = useMemo(() => {
    if (!enforced) return false;
    if (isAndroidNative()) return native?.premium === true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return hasPremiumAccess(parseEntitlement(raw), Date.now());
  }, [enforced, native, raw, tick]);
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
