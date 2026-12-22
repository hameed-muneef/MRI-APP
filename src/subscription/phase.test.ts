import { describe, expect, it, vi } from 'vitest';
import { SUBSCRIPTIONS_ENABLED, SUBSCRIPTIONS_TEST_PHASE, SUBSCRIPTION_PHASE } from '../config';
import { isSubscriptionEnforced, startPurchase, type PlayBillingPlugin } from './billing';
import { resolvePremium } from './useEntitlement';
import { FREE_DECISION } from './secure-entitlement';

// مفتاح المرحلة في config.ts هو الفاصل الوحيد بين «تجربة للجميع» و«بيع مفعّل».
// هذا الملف يثبت الحالتين، ويثبت أنه لا يمكن أخذ مال في مرحلة التجربة.

describe('subscription phase switch', () => {
  it('ships in the test phase unless the build asks for the enforced phase', () => {
    expect(SUBSCRIPTION_PHASE).toBe('test');
    expect(SUBSCRIPTIONS_TEST_PHASE).toBe(true);
    expect(SUBSCRIPTIONS_ENABLED).toBe(false);
    expect(isSubscriptionEnforced()).toBe(false);
  });

  it('cannot take money while the test phase is on', async () => {
    const purchase = vi.fn();
    const plugin = {
      getPlans: vi.fn(async () => ({ plans: [] })),
      purchase,
      queryPurchases: vi.fn(async () => ({ purchases: [] })),
    } as PlayBillingPlugin;

    // المسار الافتراضي (الذي يستخدمه التطبيق فعلًا) لا يصل إلى Play إطلاقًا.
    expect(await startPurchase('monthly')).toBe('unavailable');
    expect(await startPurchase('yearlypro', { plugin, now: () => 0 })).toBe('unavailable');
    expect(purchase).not.toHaveBeenCalled();
  });
});

describe('resolvePremium', () => {
  const nowMs = 1_700_000_000_000;
  const base = { android: false, native: null, raw: '', nowMs };

  it('gives every user the paid tier during the test phase', () => {
    expect(resolvePremium({ ...base, testPhase: true, enforced: false })).toBe(true);
    expect(resolvePremium({ ...base, testPhase: true, enforced: true })).toBe(true);
  });

  it('is free when nothing was purchased', () => {
    expect(resolvePremium({ ...base, testPhase: false, enforced: true })).toBe(false);
    expect(resolvePremium({ ...base, android: true, native: FREE_DECISION, testPhase: false, enforced: true })).toBe(false);
  });

  it('is premium when a purchase exists', () => {
    const raw = JSON.stringify({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: nowMs });
    expect(resolvePremium({ ...base, raw, testPhase: false, enforced: true })).toBe(true);
    expect(resolvePremium({
      ...base,
      android: true,
      native: { premium: true, state: 'active', reason: 'ok', signatureVerified: true, tampered: false, integrityOk: true },
      testPhase: false,
      enforced: true,
    })).toBe(true);
  });

  it('stays free in a build where enforcement is off', () => {
    expect(resolvePremium({ ...base, testPhase: false, enforced: false })).toBe(false);
  });
});
