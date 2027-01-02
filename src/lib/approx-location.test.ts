import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  matchCityByTimezone,
  resolveApproximateWebLocation,
  shouldAutoFallbackOnWeb,
} from './approx-location';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('approx-location web fallback', () => {
  it('triggers auto-fallback for policyBlocked, unavailable, timeout, and unsupported, but not ordinary user denial', () => {
    expect(
      shouldAutoFallbackOnWeb({
        ok: false,
        reason: 'denied',
        message: 'blocked',
        policyBlocked: true,
      }),
    ).toBe(true);
    expect(shouldAutoFallbackOnWeb({ ok: false, reason: 'unavailable', message: '' })).toBe(true);
    expect(shouldAutoFallbackOnWeb({ ok: false, reason: 'timeout', message: '' })).toBe(true);
    expect(shouldAutoFallbackOnWeb({ ok: false, reason: 'unsupported', message: '' })).toBe(true);
    expect(shouldAutoFallbackOnWeb({ ok: false, reason: 'denied', message: '' })).toBe(false);
    expect(shouldAutoFallbackOnWeb({ ok: false, reason: 'permanently-denied', message: '' })).toBe(false);
  });

  it('resolves IP geolocation and localizes nearby bundled city names in Arabic', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          latitude: '15.3694',
          longitude: '44.1910',
          city: 'Sanaa',
          country: 'Yemen',
          timezone: 'Asia/Aden',
        }),
      }),
    );

    const res = await resolveApproximateWebLocation(false);
    expect(res).not.toBeNull();
    expect(res?.source).toBe('network');
    expect(res?.location.name).toBe('صنعاء');
    expect(res?.location.country).toBe('اليمن');
    expect(res?.location.origin).toBe('approximate');
    expect(res?.label).toBe('صنعاء، اليمن');
  });

  it('falls back to offline IANA timezone matching when network fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const resolved = await resolveApproximateWebLocation(true);
    expect(resolved).not.toBeNull();
    expect(resolved?.source).toBe('timezone');
    expect(resolved?.location.origin).toBe('approximate');
    expect(resolved?.location.latitude).toBeTypeOf('number');
    expect(resolved?.location.longitude).toBeTypeOf('number');
  });

  it('maps IANA timezone aliases cleanly', () => {
    expect(matchCityByTimezone('Asia/Sanaa').name).toBe('صنعاء');
    expect(matchCityByTimezone('Africa/Cairo').name).toBe('القاهرة');
    expect(matchCityByTimezone('Asia/Riyadh').name).toBe('الرياض');
  });
});
