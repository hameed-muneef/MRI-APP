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
  it('is off outside an Android build with the flag on', () => {
    expect(isSubscriptionEnforced()).toBe(false);
  });
});

describe('refreshEntitlement', () => {
  it('writes a premium record after a successful Play check', async () => {
    const storage = memoryStorage();
    const ent = await refreshEntitlement({ plugin: fakePlugin(), now: () => NOW, storage });
    expect(ent).toMatchObject({ tier: 'premium', state: 'active', source: 'play' });
    expect(storage.dump()[ENTITLEMENT_KEY]).toContain('premium');
  });

  it('keeps the stored record when Play cannot be reached', async () => {
    const storage = memoryStorage({
      [ENTITLEMENT_KEY]: JSON.stringify({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW }),
    });
    const plugin = fakePlugin({ queryPurchases: vi.fn(async () => Promise.reject(new Error('offline'))) });
    expect(await refreshEntitlement({ plugin, now: () => NOW + 1000, storage })).toBeNull();
    expect(readEntitlement(storage)).toMatchObject({ tier: 'premium', lastCheckedAt: NOW });
  });

  it('drops access when Play answers with no purchases', async () => {
    const storage = memoryStorage({
      [ENTITLEMENT_KEY]: JSON.stringify({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW }),
    });
    const plugin = fakePlugin({ queryPurchases: vi.fn(async () => ({ purchases: [] })) });
    const ent = await refreshEntitlement({ plugin, now: () => NOW, storage });
    expect(ent?.tier).toBe('free');
    expect(hasPremiumAccess(readEntitlement(storage), NOW)).toBe(false);
  });
});

describe('loadPlans', () => {
  it('returns Play plans', async () => {
    const plans = await loadPlans({ plugin: fakePlugin(), now: () => NOW });
    expect(plans).toEqual([{ basePlanId: 'monthly', price: '١٠٠ جنيه', hasTrial: true }]);
  });

  it('returns nothing when Play fails', async () => {
    const plugin = fakePlugin({ getPlans: vi.fn(async () => Promise.reject(new Error('unavailable'))) });
    expect(await loadPlans({ plugin, now: () => NOW })).toEqual([]);
  });
});

describe('startPurchase', () => {
  it('writes the entitlement when the purchase completes', async () => {
    const storage = memoryStorage();
    expect(await startPurchase('yearly', { plugin: fakePlugin(), now: () => NOW, storage })).toBe('purchased');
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
    expect(await startPurchase('monthly', { plugin, now: () => NOW, storage })).toBe('pending');
    expect(readEntitlement(storage).tier).toBe('free');
  });

  it('reports an error without writing when the plugin throws', async () => {
    const storage = memoryStorage();
    const plugin = fakePlugin({ purchase: vi.fn(async () => Promise.reject(new Error('boom'))) });
    expect(await startPurchase('monthly', { plugin, now: () => NOW, storage })).toBe('error');
    expect(storage.dump()).toEqual({});
  });

  it('activates permanent premium for a one-time lifetime purchase', async () => {
    const storage = memoryStorage();
    const lifetimePurchase = {
      productId: 'rabbani_lifetime',
      productType: 'inapp' as const,
      purchaseState: 'purchased' as const,
      autoRenewing: false,
      acknowledged: true,
      purchaseTimeMs: NOW,
    };
    const plugin = fakePlugin({
      purchase: vi.fn(async () => ({ outcome: 'purchased' as const, purchases: [lifetimePurchase] })),
    });
    expect(await startPurchase('lifetime', { plugin, now: () => NOW, storage })).toBe('purchased');
    expect(readEntitlement(storage)).toMatchObject({
      tier: 'premium',
      state: 'active',
      productId: 'rabbani_lifetime',
    });
  });
});
