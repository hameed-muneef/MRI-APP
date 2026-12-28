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

/**
 * القيود والبيع يعملان على أندرويد فقط، وفي مرحلة 'enforced' فقط (انظر SUBSCRIPTION_PHASE في config.ts).
 * في مرحلة التجربة، وعلى الويب: لا بيع ولا استعادة ولا قفل.
 */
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
  /**
   * للاختبارات فقط: تثبيت نتيجة isSubscriptionEnforced بدل قراءة المرحلة من البيئة.
   * مسار الإنتاج لا يمرّره أبدًا، فيبقى الحارس في startPurchase هو الفاصل الحقيقي.
   */
  enforced?: boolean;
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

/** سبب فشل نداء Play، منسوبًا إلى ما يعنيه فعلًا بدل «تحقق من الاتصال» في كل الحالات. */
export type BillingFailure = 'unavailable' | 'no_products' | 'error';

/** نتيجة سؤال Play عن الاشتراك. `ok` تعني أن Play أجاب (ومعه القرار)، والباقي يعني أن الجواب لم يصل. */
export type RefreshResult =
  | { status: 'ok'; entitlement: Entitlement }
  | { status: Exclude<BillingFailure, 'no_products'> };

/** نتيجة قراءة الباقات. `no_products` تعني أن Play أجاب ولكن لا باقة معروضة لهذا الحساب. */
export type PlansResult =
  | { status: 'ok'; plans: BillingPlan[] }
  | { status: BillingFailure };

/** رسالة الغلاف الأصلي/الشبكة تحمل سبب الرفض؛ نفصل «المنتج غير مهيّأ» عن «المتجر غير متاح». */
function failureOf(error: unknown): BillingFailure {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/product_unavailable|missing_product/i.test(message)) return 'no_products';
  if (/billing_unavailable|query_failed|service_unavailable|network/i.test(message)) return 'unavailable';
  return 'error';
}

/**
 * على أندرويد: PlayBilling يسأل Play، يتحقق من التوقيع، ويخزّن القرار في المخزن المشفّر؛ ثم نقرأ القرار.
 * عند فشل الشبكة يبقى القرار السابق (المهلة تُحسب في الطبقة الأصلية) ولا يتغيّر شيء في الواجهة.
 */
async function refreshNative(deps: BillingDeps): Promise<RefreshResult> {
  try {
    await deps.plugin.queryPurchases();
  } catch (error) {
    return { status: failureOf(error) === 'no_products' ? 'error' : (failureOf(error) as 'unavailable' | 'error') };
  }
  const decision = await loadSecureDecision();
  if (!decision) return { status: 'error' };
  return { status: 'ok', entitlement: decisionToEntitlement(decision) };
}

/** يحدّث السجل المحلي من Play. عند الفشل يبقى السجل كما هو (فلا يُسحب الوصول بسبب انقطاع الشبكة). */
export async function refreshEntitlement(deps: BillingDeps = defaults()): Promise<RefreshResult> {
  if (isAndroidNative()) return refreshNative(deps);
  try {
    const { purchases } = await deps.plugin.queryPurchases();
    const next = entitlementFromPurchases(purchases, PLAY_ALL_PRODUCT_IDS, deps.now());
    writeEntitlement(next, deps.storage);
    return { status: 'ok', entitlement: next };
  } catch (error) {
    const failure = failureOf(error);
    return { status: failure === 'no_products' ? 'error' : failure };
  }
}

/**
 * الباقات كما يعرضها Play بعملة المستخدم. لا نُخفي السبب: باقة غير مهيّأة في Play Console
 * ليست مشكلة اتصال، ولا يجوز أن تُعرَض للمستخدم على أنها كذلك.
 */
export async function loadPlans(deps: BillingDeps = defaults()): Promise<PlansResult> {
  try {
    const plans = (await deps.plugin.getPlans({ productId: PLAY_PRODUCT_ID })).plans ?? [];
    if (plans.length === 0) return { status: 'no_products' };
    return { status: 'ok', plans };
  } catch (error) {
    return { status: failureOf(error) };
  }
}

export async function startPurchase(basePlanId: BasePlanId, deps: BillingDeps = defaults()): Promise<PurchaseOutcome> {
  // حارس المال: لا نداء إلى Play إطلاقًا حين لا يكون البيع مفعّلًا (مرحلة تجربة أو ويب).
  if (!(deps.enforced ?? isSubscriptionEnforced())) return 'unavailable';
  try {
    const res = await deps.plugin.purchase({
      productId: PLAY_PRODUCT_ID,
      basePlanId,
      productType: 'subs',
    });
    if (res.outcome === 'purchased' && isAndroidNative()) {
      // القرار يأتي من الطبقة الأصلية بعد التحقق، لا من نتيجة العملية في الواجهة.
      // ننتظر التحقق كي تعرض الواجهة حالة الاشتراك الحقيقية فورًا بعد الدفع.
      await refreshEntitlement(deps);
    } else if (res.purchases) {
      writeEntitlement(entitlementFromPurchases(res.purchases, PLAY_ALL_PRODUCT_IDS, deps.now()), deps.storage);
    }
    return res.outcome;
  } catch {
    return 'error';
  }
}
