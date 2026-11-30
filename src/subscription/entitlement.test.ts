import { describe, expect, it } from 'vitest';
import {
  ENTITLEMENT_KEY,
  OFFLINE_GRACE_MS,
  entitlementFromPurchases,
  hasPremiumAccess,
  parseEntitlement,
  readEntitlement,
  writeEntitlement,
  type Entitlement,
  type NativePurchase,
} from './entitlement';

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function memoryStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    dump: () => Object.fromEntries(map),
  };
}

const purchase = (over: Partial<NativePurchase> = {}): NativePurchase => ({
  productId: 'rabbani_premium',
  purchaseState: 'purchased',
  autoRenewing: true,
  acknowledged: true,
  purchaseTimeMs: NOW,
  ...over,
});

describe('parseEntitlement', () => {
  it('returns free for empty or broken storage', () => {
    expect(parseEntitlement('').tier).toBe('free');
    expect(parseEntitlement(null).tier).toBe('free');
    expect(parseEntitlement('{not json').tier).toBe('free');
    expect(parseEntitlement('"text"').tier).toBe('free');
  });

  it('keeps premium only for active or canceled states', () => {
    expect(parseEntitlement(JSON.stringify({ tier: 'premium', state: 'active' })).tier).toBe('premium');
    expect(parseEntitlement(JSON.stringify({ tier: 'premium', state: 'canceled' })).tier).toBe('premium');
    expect(parseEntitlement(JSON.stringify({ tier: 'premium', state: 'pending' })).tier).toBe('free');
    expect(parseEntitlement(JSON.stringify({ tier: 'premium', state: 'none' })).tier).toBe('free');
    expect(parseEntitlement(JSON.stringify({ tier: 'premium' })).tier).toBe('free');
  });

  it('drops bad numbers and unknown fields', () => {
    const ent = parseEntitlement(
      JSON.stringify({ tier: 'premium', state: 'active', expiresAt: -5, lastCheckedAt: 'x', source: 'play', extra: 1 }),
    );
    expect(ent.expiresAt).toBeUndefined();
    expect(ent.lastCheckedAt).toBeUndefined();
    expect(ent.source).toBe('play');
    expect(ent).not.toHaveProperty('extra');
  });
});

describe('hasPremiumAccess', () => {
  const base: Entitlement = { tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW };

  it('grants access right after a successful check', () => {
    expect(hasPremiumAccess(base, NOW + 1000)).toBe(true);
  });

  it('keeps access through the offline window and stops after it', () => {
    expect(hasPremiumAccess(base, NOW + OFFLINE_GRACE_MS)).toBe(true);
    expect(hasPremiumAccess(base, NOW + OFFLINE_GRACE_MS + 1)).toBe(false);
  });

  it('never grants access without a premium tier or live state', () => {
    expect(hasPremiumAccess({ tier: 'free', state: 'none', source: 'none' }, NOW)).toBe(false);
    expect(hasPremiumAccess({ ...base, state: 'pending' }, NOW)).toBe(false);
    expect(hasPremiumAccess({ ...base, state: 'none' }, NOW)).toBe(false);
  });

  it('uses the furthest known date of expiry, grace or last check', () => {
    expect(hasPremiumAccess({ ...base, expiresAt: NOW + 10 * DAY }, NOW + 5 * DAY)).toBe(true);
    expect(hasPremiumAccess({ ...base, graceUntil: NOW + 10 * DAY }, NOW + 5 * DAY)).toBe(true);
  });
});

describe('entitlementFromPurchases', () => {
  it('marks a live auto-renewing purchase as active premium', () => {
    const ent = entitlementFromPurchases([purchase()], 'rabbani_premium', NOW);
    expect(ent).toMatchObject({ tier: 'premium', state: 'active', source: 'play', productId: 'rabbani_premium' });
  });

  it('keeps access but marks canceled when auto-renew is off', () => {
    const ent = entitlementFromPurchases([purchase({ autoRenewing: false })], 'rabbani_premium', NOW);
    expect(ent.state).toBe('canceled');
    expect(hasPremiumAccess(ent, NOW)).toBe(true);
  });

  it('gives no access for a pending purchase', () => {
    const ent = entitlementFromPurchases([purchase({ purchaseState: 'pending' })], 'rabbani_premium', NOW);
    expect(ent.tier).toBe('free');
    expect(ent.state).toBe('pending');
    expect(hasPremiumAccess(ent, NOW)).toBe(false);
  });

  it('ignores purchases of other products', () => {
    const ent = entitlementFromPurchases([purchase({ productId: 'other' })], 'rabbani_premium', NOW);
    expect(ent.tier).toBe('free');
    expect(ent.state).toBe('none');
  });

  it('reports no subscription for an empty list', () => {
    const ent = entitlementFromPurchases([], 'rabbani_premium', NOW);
    expect(ent).toMatchObject({ tier: 'free', state: 'none', source: 'none', lastCheckedAt: NOW });
  });
});

describe('storage', () => {
  it('round-trips through the entitlement key', () => {
    const storage = memoryStorage();
    writeEntitlement({ tier: 'premium', state: 'active', source: 'play', lastCheckedAt: NOW }, storage);
    expect(Object.keys(storage.dump())).toEqual([ENTITLEMENT_KEY]);
    expect(readEntitlement(storage)).toMatchObject({ tier: 'premium', state: 'active' });
  });

  it('survives a storage that throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readEntitlement(throwing).tier).toBe('free');
    expect(() => writeEntitlement({ tier: 'free', state: 'none', source: 'none' }, throwing)).not.toThrow();
  });
});
