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
  mocks.checkPermissions.mockReset().mockResolvedValue({coarseLocation: 'prompt'});
  mocks.requestPermissions.mockReset().mockResolvedValue({coarseLocation: 'granted'});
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

describe('Android approximate location', () => {
  it('requests only the coarse location permission', async () => {
    await expect(requestLocationPermission()).resolves.toBe('granted');
    expect(mocks.requestPermissions).toHaveBeenCalledWith({permissions: ['coarseLocation']});
  });

  it('reads location without requesting fine accuracy', async () => {
    mocks.checkPermissions.mockResolvedValue({coarseLocation: 'granted'});

    await expect(requestDeviceLocation()).resolves.toMatchObject({
      ok: true,
      source: 'native',
      coords: {latitude: 30.04, longitude: 31.23},
    });

    expect(mocks.requestPermissions).not.toHaveBeenCalled();
    expect(mocks.getCurrentPosition).toHaveBeenCalledWith({
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 0,
    });
  });
});
