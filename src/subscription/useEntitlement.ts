import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { isSubscriptionEnforced, refreshEntitlement } from './billing';
import { hasPremiumAccess, parseEntitlement, readEntitlementRaw, subscribeEntitlement } from './entitlement';
import { visibleGoals } from './gates';

/** حالة الصلاحية الحالية. تُعاد قراءتها عند أي تغيير وكل دقيقة (لانتهاء مهلة الاتصال). */
export function useEntitlement(): { enforced: boolean; premium: boolean } {
  const raw = useSyncExternalStore(subscribeEntitlement, () => readEntitlementRaw(), () => '');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const enforced = isSubscriptionEnforced();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const premium = useMemo(() => hasPremiumAccess(parseEntitlement(raw), Date.now()), [raw, tick]);
  return { enforced, premium };
}

/** يسأل Play عند فتح التطبيق وعند الرجوع من الخلفية. لا يفعل شيئًا على الويب أو والميزة مغلقة. */
export function useEntitlementRefresh(): void {
  useEffect(() => {
    if (!isSubscriptionEnforced()) return;
    void refreshEntitlement();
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
