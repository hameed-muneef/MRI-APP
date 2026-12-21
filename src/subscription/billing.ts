import { Capacitor, registerPlugin } from '@capacitor/core';
import { SUBSCRIPTIONS_ENABLED } from '../config';
import { entitlementFromPurchases, readEntitlement, writeEntitlement, type Entitlement, type NativePurchase } from './entitlement';
import { isAndroidNative, loadSecureDecision, type NativeDecision } from './secure-entitlement';

// غلاف Google Play Billing: اشتراك (rabbani_premium: شهري monthly وسنوي yearlypro مع تجربة 7 أيام).
// أسماء المنتجات والخطط هنا يجب أن تطابق ما يُنشأ في Play Console.
export const PLAY_PRODUCT_ID = 'rabbani_premium';
export const PLAY_MONTHLY_BASE_PLAN_ID = 'monthly';
export const PLAY_YEARLY_BASE_PLAN_ID = 'yearlypro';
export const PLAY_ALL_PRODUCT_IDS = [PLAY_PRODUCT_ID] as const;
export type KnownBasePlanId = typeof PLAY_MONTHLY_BASE_PLAN_ID | typeof PLAY_YEARLY_BASE_PLAN_ID;
export type BasePlanId = KnownBasePlanId | (string & {});

export interface BillingPlan {
  basePlanId: BasePlanId;
  /** السعر كما يعرضه Play بعملة المستخدم. */
  price: string;
  /** السعر بالميكرو كما يعيده Play Console (1,000,000 = وحدة عملة واحدة). */
  priceMicros?: number;
  /** رمز العملة (مثل SAR / USD / EGP). */
  currencyCode?: string;
  /** فترة الفوترة بصيغة ISO-8601 من Play Console (مثل P1M, P1Y, P3M, P6M, P1W). */
  billingPeriod?: string;
  hasTrial: boolean;
  /** مدة التجربة المجانية بصيغة ISO-8601 من Play Console (مثل P7D, P3D, P14D, P1M). */
  trialPeriod?: string;
}

export type PurchaseOutcome = 'purchased' | 'pending' | 'canceled' | 'unavailable' | 'error';

export interface PlayBillingPlugin {
  getPlans(opts: { productId: string }): Promise<{ plans: BillingPlan[] }>;
  purchase(opts: {
    productId: string;
    basePlanId: BasePlanId;
    productType?: 'subs' | 'inapp';
  }): Promise<{ outcome: PurchaseOutcome; purchases?: NativePurchase[] }>;
  /** يسأل Play عن اشتراكات الحساب ويؤكد (acknowledge) أي شراء لم يُؤكَّد. */
  queryPurchases(): Promise<{ purchases: NativePurchase[] }>;
}

const plugin = registerPlugin<PlayBillingPlugin>('PlayBilling');

/** القيود تعمل على أندرويد فقط وعند تفعيل الميزة؛ على الويب لا بيع ولا قفل. */
export function isSubscriptionEnforced(): boolean {
  try {
    return SUBSCRIPTIONS_ENABLED && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export interface BillingDeps {
  plugin: PlayBillingPlugin;
  now: () => number;
  storage?: Parameters<typeof readEntitlement>[0];
}

const defaults = (): BillingDeps => ({ plugin, now: () => Date.now() });

/** يحوّل قرار الطبقة الأصلية إلى سجل للعرض فقط (لا يُكتب إلى localStorage كدليل على أندرويد). */
export function decisionToEntitlement(d: NativeDecision): Entitlement {
  const premium = d.premium;
  return {
    tier: premium ? 'premium' : 'free',
    state: premium ? (d.state === 'canceled' ? 'canceled' : 'active') : d.state === 'pending' ? 'pending' : 'none',
    productId: d.productId,
    source: d.checkedAt ? 'play' : 'none',
    lastCheckedAt: d.checkedAt,
  };
}

/**
 * على أندرويد: PlayBilling يسأل Play، يتحقق من التوقيع، ويخزّن القرار في المخزن المشفّر؛ ثم نقرأ القرار.
 * عند فشل الشبكة يبقى القرار السابق (المهلة تُحسب في الطبقة الأصلية).
 */
async function refreshNative(deps: BillingDeps): Promise<Entitlement | null> {
  try {
    await deps.plugin.queryPurchases();
  } catch {
    return null;
  }
  const decision = await loadSecureDecision();
  return decision ? decisionToEntitlement(decision) : null;
}

/** يحدّث السجل المحلي من Play. عند الفشل يبقى السجل كما هو (فلا يُسحب الوصول بسبب انقطاع الشبكة). */
export async function refreshEntitlement(deps: BillingDeps = defaults()): Promise<Entitlement | null> {
  if (isAndroidNative()) return refreshNative(deps);
  try {
    const { purchases } = await deps.plugin.queryPurchases();
    const next = entitlementFromPurchases(purchases, PLAY_ALL_PRODUCT_IDS, deps.now());
    writeEntitlement(next, deps.storage);
    return next;
  } catch {
    return null;
  }
}

export async function loadPlans(deps: BillingDeps = defaults()): Promise<BillingPlan[]> {
  try {
    return (
      await deps.plugin.getPlans({
        productId: PLAY_PRODUCT_ID,
      })
    ).plans;
  } catch {
    return [];
  }
}

export async function startPurchase(basePlanId: BasePlanId, deps: BillingDeps = defaults()): Promise<PurchaseOutcome> {
  try {
    const res = await deps.plugin.purchase({
      productId: PLAY_PRODUCT_ID,
      basePlanId,
      productType: 'subs',
    });
    if (res.outcome === 'purchased' && isAndroidNative()) {
      // القرار يأتي من الطبقة الأصلية بعد التحقق، لا من نتيجة العملية في الواجهة.
      void refreshEntitlement(deps);
    } else if (res.purchases) {
      writeEntitlement(entitlementFromPurchases(res.purchases, PLAY_ALL_PRODUCT_IDS, deps.now()), deps.storage);
    }
    return res.outcome;
  } catch {
    return 'error';
  }
}
