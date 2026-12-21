import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  native: true,
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getCurrentPosition: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {isNativePlatform: () => mocks.native},
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: mocks.checkPermissions,
    requestPermissions: mocks.requestPermissions,
    getCurrentPosition: mocks.getCurrentPosition,
  },
}));

import {requestDeviceLocation, requestLocationPermission} from './device-location';

beforeEach(() => {
  mocks.native = true;
  mocks.checkPermissions.mockReset().mockResolvedValue({coarseLocation: 'prompt', location: 'prompt'});
  mocks.requestPermissions.mockReset().mockResolvedValue({coarseLocation: 'granted', location: 'granted'});
  mocks.getCurrentPosition.mockReset().mockResolvedValue({
    coords: {latitude: 30.04, longitude: 31.23, accuracy: 1200},
  });
  vi.stubGlobal('localStorage', {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Android precise location', () => {
  it('requests both coarse and fine location permissions', async () => {
    await expect(requestLocationPermission()).resolves.toBe('granted');
    expect(mocks.requestPermissions).toHaveBeenCalledWith({permissions: ['coarseLocation', 'location']});
  });

  it('reads location with high accuracy', async () => {
    mocks.checkPermissions.mockResolvedValue({coarseLocation: 'granted', location: 'granted'});

    await expect(requestDeviceLocation()).resolves.toMatchObject({
      ok: true,
      source: 'native',
      coords: {latitude: 30.04, longitude: 31.23},
    });

    expect(mocks.requestPermissions).not.toHaveBeenCalled();
    expect(mocks.getCurrentPosition).toHaveBeenCalledWith({
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });

  it('flags servicesDisabled when native location services (GPS) are turned off', async () => {
    mocks.checkPermissions.mockResolvedValue({coarseLocation: 'granted', location: 'granted'});
    mocks.getCurrentPosition.mockRejectedValue(new Error('Location services are disabled'));

    await expect(requestDeviceLocation()).resolves.toMatchObject({
      ok: false,
      reason: 'unavailable',
      servicesDisabled: true,
    });
  });
});

describe('Web geolocation resilience', () => {
  beforeEach(() => {
    mocks.native = false;
    vi.stubGlobal('window', { isSecureContext: true });
  });

  it('retries with low accuracy when high-accuracy web geolocation fails with POSITION_UNAVAILABLE', async () => {
    const getCurrentPosition = vi
      .fn()
      .mockImplementationOnce((_ok, err) => err({ code: 2, message: 'Position unavailable' }))
      .mockImplementationOnce((ok) => ok({ coords: { latitude: 15.37, longitude: 44.19, accuracy: 250 } }));
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

    await expect(requestDeviceLocation({ timeout: 5000 })).resolves.toMatchObject({
      ok: true,
      source: 'web',
      coords: { latitude: 15.37, longitude: 44.19, accuracy: 250 },
    });

    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(getCurrentPosition.mock.calls[0]?.[2]?.enableHighAccuracy).toBe(true);
    expect(getCurrentPosition.mock.calls[1]?.[2]?.enableHighAccuracy).toBe(false);
  });

  it('detects iframe Permissions Policy blocks and flags policyBlocked', async () => {
    const getCurrentPosition = vi
      .fn()
      .mockImplementation((_ok, err) =>
        err({
          code: 1,
          message: 'Geolocation has been disabled in this document by permissions policy.',
        }),
      );
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

    await expect(requestDeviceLocation()).resolves.toMatchObject({
      ok: false,
      reason: 'denied',
      policyBlocked: true,
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('does not crash when navigator.geolocation.getCurrentPosition throws synchronously', async () => {
    const getCurrentPosition = vi.fn(() => {
      throw new Error('Blocked by WebView');
    });
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

    await expect(requestDeviceLocation()).resolves.toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
  });
});
