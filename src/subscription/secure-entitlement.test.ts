import { describe, expect, it, vi } from 'vitest';
import {
  FREE_DECISION,
  getNativeDecision,
  isAndroidNative,
  parseNativeDecision,
  resetNativeDecisionForTests,
  setNativeDecision,
  subscribeNativeDecision,
} from './secure-entitlement';
import { decisionToEntitlement } from './billing';

const OK = {
  premium: true,
  state: 'active',
  productId: 'rabbani_premium',
  checkedAt: 1_700_000_000_000,
  reason: 'ok',
  signatureVerified: true,
  tampered: false,
  integrityOk: true,
};

describe('parseNativeDecision', () => {
  it('rejects anything that is not an object', () => {
    expect(parseNativeDecision(null)).toEqual(FREE_DECISION);
    expect(parseNativeDecision(undefined)).toEqual(FREE_DECISION);
    expect(parseNativeDecision('premium')).toEqual(FREE_DECISION);
    expect(parseNativeDecision(42)).toEqual(FREE_DECISION);
  });

  it('accepts a signed, untampered, active decision', () => {
    const d = parseNativeDecision(OK);
    expect(d.premium).toBe(true);
    expect(d.state).toBe('active');
    expect(d.productId).toBe('rabbani_premium');
    expect(d.checkedAt).toBe(OK.checkedAt);
  });

  it('keeps premium for a canceled subscription that is still paid', () => {
    expect(parseNativeDecision({ ...OK, state: 'canceled' }).premium).toBe(true);
  });

  it('refuses premium without a verified signature', () => {
    const d = parseNativeDecision({ ...OK, signatureVerified: false });
    expect(d.premium).toBe(false);
    expect(d.signatureVerified).toBe(false);
  });

  it('refuses premium when the store reports tampering', () => {
    const d = parseNativeDecision({ ...OK, tampered: true });
    expect(d.premium).toBe(false);
    expect(d.tampered).toBe(true);
  });

  it('refuses premium for pending or unknown states', () => {
    expect(parseNativeDecision({ ...OK, state: 'pending' }).premium).toBe(false);
    expect(parseNativeDecision({ ...OK, state: 'whatever' }).premium).toBe(false);
    expect(parseNativeDecision({ ...OK, state: undefined }).premium).toBe(false);
  });

  it('drops a bad checkedAt and shortens long strings', () => {
    const d = parseNativeDecision({ ...OK, checkedAt: -1, reason: 'x'.repeat(200), productId: 'p'.repeat(200) });
    expect(d.checkedAt).toBeUndefined();
    expect(d.reason).toHaveLength(64);
    expect(d.productId).toHaveLength(80);
  });
});

describe('decision store', () => {
  it('starts empty and notifies subscribers', () => {
    resetNativeDecisionForTests();
    expect(getNativeDecision()).toBeNull();
    const cb = vi.fn();
    const off = subscribeNativeDecision(cb);
    setNativeDecision(parseNativeDecision(OK));
    expect(cb).toHaveBeenCalledTimes(1);
    expect(getNativeDecision()?.premium).toBe(true);
    off();
    setNativeDecision(null);
    expect(cb).toHaveBeenCalledTimes(1);
    resetNativeDecisionForTests();
  });

  it('is not an Android build in tests', () => {
    expect(isAndroidNative()).toBe(false);
  });
});

describe('decisionToEntitlement', () => {
  it('maps a premium decision to a play-sourced record', () => {
    const ent = decisionToEntitlement(parseNativeDecision(OK));
    expect(ent).toMatchObject({ tier: 'premium', state: 'active', source: 'play', productId: 'rabbani_premium' });
  });

  it('maps a free decision to no access', () => {
    const ent = decisionToEntitlement(parseNativeDecision({ ...OK, premium: false, signatureVerified: false }));
    expect(ent.tier).toBe('free');
    expect(ent.state).toBe('none');
  });
});
