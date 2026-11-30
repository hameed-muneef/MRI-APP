import { Capacitor, registerPlugin } from '@capacitor/core';
import { SUBSCRIPTIONS_ENABLED } from '../config';
import { entitlementFromPurchases, readEntitlement, writeEntitlement, type Entitlement, type NativePurchase } from './entitlement';

// غلاف Google Play Billing. الاشتراك الواحد (premium_all) له خطتان أساسيتان: شهري وسنوي، وعرض تجربة ٧ أيام.
// أسماء المنتج والخطط هنا يجب أن تطابق ما سيُنشأ في Play Console.
export const PLAY_PRODUCT_ID = 'rabbani_premium';
export type BasePlanId = 'monthly' | 'yearly';

export interface BillingPlan {
  basePlanId: BasePlanId;
  /** السعر كما يعرضه Play بعملة المستخدم. */
  price: string;
  hasTrial: boolean;
}

export type PurchaseOutcome = 'purchased' | 'pending' | 'canceled' | 'unavailable' | 'error';

export interface PlayBillingPlugin {
  getPlans(opts: { productId: string }): Promise<{ plans: BillingPlan[] }>;
  purchase(opts: { productId: string; basePlanId: BasePlanId }): Promise<{ outcome: PurchaseOutcome; purchases?: NativePurchase[] }>;
  /** يسأل Play عن مشتريات الحساب ويؤكد (acknowledge) أي شراء لم يُؤكَّد. */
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

/** يحدّث السجل المحلي من Play. عند الفشل يبقى السجل كما هو (فلا يُسحب الوصول بسبب انقطاع الشبكة). */
export async function refreshEntitlement(deps: BillingDeps = defaults()): Promise<Entitlement | null> {
  try {
    const { purchases } = await deps.plugin.queryPurchases();
    const next = entitlementFromPurchases(purchases, PLAY_PRODUCT_ID, deps.now());
    writeEntitlement(next, deps.storage);
    return next;
  } catch {
    return null;
  }
}

export async function loadPlans(deps: BillingDeps = defaults()): Promise<BillingPlan[]> {
  try {
    return (await deps.plugin.getPlans({ productId: PLAY_PRODUCT_ID })).plans;
  } catch {
    return [];
  }
}

export async function startPurchase(basePlanId: BasePlanId, deps: BillingDeps = defaults()): Promise<PurchaseOutcome> {
  try {
    const res = await deps.plugin.purchase({ productId: PLAY_PRODUCT_ID, basePlanId });
    if (res.purchases) {
      writeEntitlement(entitlementFromPurchases(res.purchases, PLAY_PRODUCT_ID, deps.now()), deps.storage);
    }
    return res.outcome;
  } catch {
    return 'error';
  }
}
