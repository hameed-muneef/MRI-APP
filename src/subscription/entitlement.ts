// سجل صلاحية الاشتراك المحلي. المصدر الحقيقي هو Google Play على الجهاز؛ هذا السجل نسخة تُحدَّث عند الفتح
// والرجوع من الخلفية، ويُستخدم للوصول بلا اتصال لفترة قصيرة. لا يُخزَّن هنا رمز الشراء ولا أي بيانات دفع.

export const ENTITLEMENT_KEY = 'rb.entitlement.v1';
export const FREE_GOAL_LIMIT = 2;
/** مهلة الوصول بلا اتصال بعد آخر تحقق ناجح من Play (14 يومًا لتناسب الاستخدام أوفلاين). */
export const OFFLINE_GRACE_MS = 14 * 24 * 60 * 60 * 1000;

export type Tier = 'free' | 'premium';
/** none: لا اشتراك. active: ساري. canceled: أُلغي التجديد والفترة المدفوعة سارية. pending: شراء معلّق لم يكتمل. */
export type SubState = 'none' | 'active' | 'canceled' | 'pending';

export interface Entitlement {
  tier: Tier;
  state: SubState;
  /** تاريخ الانتهاء إن عُرف (لا يعطيه Play للعميل؛ يملؤه خادم مستقبلي). */
  expiresAt?: number;
  graceUntil?: number;
  productId?: string;
  source: 'none' | 'play';
  /** آخر مرة سأل فيها التطبيق Play وحصل على إجابة. */
  lastCheckedAt?: number;
}

export const FREE_ENTITLEMENT: Entitlement = { tier: 'free', state: 'none', source: 'none' };

/** مشترى كما يعيده الغلاف الأصلي (بلا رمز الشراء). */
export interface NativePurchase {
  productId: string;
  purchaseState: 'purchased' | 'pending';
  autoRenewing: boolean;
  acknowledged: boolean;
  purchaseTimeMs?: number;
  productType?: 'subs' | 'inapp';
}

const STATES: SubState[] = ['none', 'active', 'canceled', 'pending'];

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

export function parseEntitlement(raw: string | null | undefined): Entitlement {
  if (!raw) return FREE_ENTITLEMENT;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== 'object') return FREE_ENTITLEMENT;
    const state = STATES.includes(v.state as SubState) ? (v.state as SubState) : 'none';
    const tier: Tier = v.tier === 'premium' && (state === 'active' || state === 'canceled') ? 'premium' : 'free';
    return {
      tier,
      state: tier === 'free' && state !== 'pending' ? 'none' : state,
      expiresAt: num(v.expiresAt),
      graceUntil: num(v.graceUntil),
      productId: typeof v.productId === 'string' ? v.productId.slice(0, 80) : undefined,
      source: v.source === 'play' ? 'play' : 'none',
      lastCheckedAt: num(v.lastCheckedAt),
    };
  } catch {
    return FREE_ENTITLEMENT;
  }
}

/** هل يملك المستخدم الصلاحية المدفوعة الآن؟ ساري ومتحقَّق منه خلال المهلة (أو قبل تاريخ الانتهاء المعروف). */
export function hasPremiumAccess(ent: Entitlement, nowMs: number): boolean {
  if (ent.tier !== 'premium') return false;
  if (ent.state !== 'active' && ent.state !== 'canceled') return false;
  const base = Math.max(ent.expiresAt ?? 0, ent.lastCheckedAt ?? 0, ent.graceUntil ?? 0);
  return nowMs <= base + OFFLINE_GRACE_MS;
}

/** يحوّل نتيجة سؤال Play الناجحة إلى سجل جديد. فشل السؤال لا يمرّ من هنا: يبقى السجل كما هو. */
export function entitlementFromPurchases(
  purchases: NativePurchase[],
  productIds: string | readonly string[],
  nowMs: number,
): Entitlement {
  const allowed = typeof productIds === 'string' ? [productIds] : productIds;
  const mine = purchases.filter((p) => allowed.includes(p.productId));
  const live = mine.find((p) => p.purchaseState === 'purchased');
  if (live) {
    const isLifetime = live.productType === 'inapp' || live.productId.includes('lifetime');
    return {
      tier: 'premium',
      state: isLifetime || live.autoRenewing ? 'active' : 'canceled',
      productId: live.productId,
      source: 'play',
      lastCheckedAt: nowMs,
    };
  }
  const pending = mine.find((p) => p.purchaseState === 'pending');
  if (pending) {
    return { tier: 'free', state: 'pending', productId: pending.productId, source: 'play', lastCheckedAt: nowMs };
  }
  return { tier: 'free', state: 'none', source: 'none', lastCheckedAt: nowMs };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

export function readEntitlementRaw(storage: StorageLike | null = defaultStorage()): string {
  try {
    return storage?.getItem(ENTITLEMENT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function readEntitlement(storage: StorageLike | null = defaultStorage()): Entitlement {
  return parseEntitlement(readEntitlementRaw(storage));
}

/** يقرأ آخر نسخة مخزَّنة ثم يكتب، فلا يدهس تحديثًا من تبويب آخر. */
export function writeEntitlement(next: Entitlement, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(ENTITLEMENT_KEY, JSON.stringify(next));
  } catch {
    /* التخزين ممتلئ أو ممنوع: يبقى الوصول المجاني */
  }
  listeners.forEach((l) => l());
}

export function subscribeEntitlement(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === ENTITLEMENT_KEY || e.key === null) cb();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}
