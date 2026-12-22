import { describe, expect, it, vi } from 'vitest';
import {
  PLAY_PRODUCT_ID,
  isSubscriptionEnforced,
  loadPlans,
  refreshEntitlement,
  startPurchase,
  type PlayBillingPlugin,
} from './billing';
import { ENTITLEMENT_KEY, hasPremiumAccess, readEntitlement } from './entitlement';

const NOW = 1_700_000_000_000;

function memoryStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    dump: () => Object.fromEntries(map),
  };
}

const purchase = {
  productId: PLAY_PRODUCT_ID,
  purchaseState: 'purchased' as const,
  autoRenewing: true,
  acknowledged: true,
  purchaseTimeMs: NOW,
};

function fakePlugin(over: Partial<PlayBillingPlugin> = {}): PlayBillingPlugin {
  return {
    getPlans: vi.fn(async () => ({ plans: [{ basePlanId: 'monthly' as const, price: '١٠٠ جنيه', hasTrial: true }] })),
    purchase: vi.fn(async () => ({ outcome: 'purchased' as const, purchases: [purchase] })),
    queryPurchases: vi.fn(async () => ({ purchases: [purchase] })),
    ...over,
  } as PlayBillingPlugin;
}

describe('isSubscriptionEnforced', () => {
  it('is off outside an Android build in the enforced phase', () => {
    expect(isSubscriptionEnforced()).toBe(false);
  });
});

describe('refreshEntitlement', () => {
  it('writes a premium record after a successful Play check', async () => {
    const storage = memoryStorage();
    const result = await refreshEntitlement({ plugin: fakePlugin(), now: () => NOW, storage });
    expect(result).toMatchObject({ status: 'ok', entitlement: { tier: 'premium', state: 'active', source: 'play' } });
    expect(storage.dump()[ENTITLEMENT_KEY]).toContain('premium');
  });

  it('keeps the stored record and reports why when Play cannot be reached', async () => {
    const storage = memoryStorage({
      [ENTITLEMENT_KEY]: JSON.stringify({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW }),
    });
    const plugin = fakePlugin({ queryPurchases: vi.fn(async () => Promise.reject(new Error('billing_unavailable'))) });
    expect(await refreshEntitlement({ plugin, now: () => NOW + 1000, storage })).toEqual({ status: 'unavailable' });
    expect(readEntitlement(storage)).toMatchObject({ tier: 'premium', lastCheckedAt: NOW });
  });

  it('drops access when Play answers with no purchases', async () => {
    const storage = memoryStorage({
      [ENTITLEMENT_KEY]: JSON.stringify({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW }),
    });
    const plugin = fakePlugin({ queryPurchases: vi.fn(async () => ({ purchases: [] })) });
    const result = await refreshEntitlement({ plugin, now: () => NOW, storage });
    expect(result.status).toBe('ok');
    expect(result.status === 'ok' && result.entitlement.tier).toBe('free');
    expect(hasPremiumAccess(readEntitlement(storage), NOW)).toBe(false);
  });
});

describe('loadPlans', () => {
  it('returns Play plans', async () => {
    const result = await loadPlans({ plugin: fakePlugin(), now: () => NOW });
    expect(result).toEqual({ status: 'ok', plans: [{ basePlanId: 'monthly', price: '١٠٠ جنيه', hasTrial: true }] });
  });

  it('separates a missing product from a store that cannot be reached', async () => {
    const missing = fakePlugin({ getPlans: vi.fn(async () => Promise.reject(new Error('product_unavailable'))) });
    expect(await loadPlans({ plugin: missing, now: () => NOW })).toEqual({ status: 'no_products' });

    const offline = fakePlugin({ getPlans: vi.fn(async () => Promise.reject(new Error('billing_unavailable'))) });
    expect(await loadPlans({ plugin: offline, now: () => NOW })).toEqual({ status: 'unavailable' });
  });

  it('reports no products when Play answers with an empty list', async () => {
    const empty = fakePlugin({ getPlans: vi.fn(async () => ({ plans: [] })) });
    expect(await loadPlans({ plugin: empty, now: () => NOW })).toEqual({ status: 'no_products' });
  });
});

describe('startPurchase', () => {
  it('writes the entitlement when the purchase completes', async () => {
    const storage = memoryStorage();
    expect(await startPurchase('yearlypro', { plugin: fakePlugin(), now: () => NOW, storage, enforced: true })).toBe('purchased');
    expect(readEntitlement(storage)).toMatchObject({ tier: 'premium', state: 'active' });
  });

  it('gives no access while the payment is pending', async () => {
    const storage = memoryStorage();
    const plugin = fakePlugin({
      purchase: vi.fn(async () => ({
        outcome: 'pending' as const,
        purchases: [{ ...purchase, purchaseState: 'pending' as const }],
      })),
    });
    expect(await startPurchase('monthly', { plugin, now: () => NOW, storage, enforced: true })).toBe('pending');
    expect(readEntitlement(storage).tier).toBe('free');
  });

  it('reports an error without writing when the plugin throws', async () => {
    const storage = memoryStorage();
    const plugin = fakePlugin({ purchase: vi.fn(async () => Promise.reject(new Error('boom'))) });
    expect(await startPurchase('monthly', { plugin, now: () => NOW, storage, enforced: true })).toBe('error');
    expect(storage.dump()).toEqual({});
  });

  it('requests monthly and yearlypro subscriptions on rabbani_premium only', async () => {
    const storage = memoryStorage();
    const plugin = fakePlugin();
    await loadPlans({ plugin, now: () => NOW });
    expect(plugin.getPlans).toHaveBeenCalledWith({ productId: PLAY_PRODUCT_ID });
    expect(await startPurchase('yearlypro', { plugin, now: () => NOW, storage, enforced: true })).toBe('purchased');
    expect(plugin.purchase).toHaveBeenCalledWith({
      productId: PLAY_PRODUCT_ID,
      basePlanId: 'yearlypro',
      productType: 'subs',
    });
  });

  it('never calls Play when subscriptions are not enforced', async () => {
    const storage = memoryStorage();
    const plugin = fakePlugin();
    expect(await startPurchase('monthly', { plugin, now: () => NOW, storage, enforced: false })).toBe('unavailable');
    expect(plugin.purchase).not.toHaveBeenCalled();
    expect(storage.dump()).toEqual({});
  });
});
