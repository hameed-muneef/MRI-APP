// يثبت أن أندرويد يقرأ الموقع من إضافتنا الأصلية NativeLocation (تسليم واحد) لا من
// مسار الاحتياطي في @capacitor/geolocation الذي يرمي "Already resumed" على API 28،
// وأن الرجوع إلى إضافة Capacitor يحدث فقط لو لم تكن الإضافة موجودة.
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  platform: 'android',
  native: true,
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getCurrentPosition: vi.fn(),
  getCurrentLocation: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native,
    getPlatform: () => mocks.platform,
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: mocks.checkPermissions,
    requestPermissions: mocks.requestPermissions,
    getCurrentPosition: mocks.getCurrentPosition,
  },
}));

vi.mock('./native-location', () => ({
  NativeLocation: {getCurrentLocation: mocks.getCurrentLocation},
  isPluginMissing: (error: unknown) =>
    String((error as Error)?.message ?? '').toLowerCase().includes('not implemented'),
}));

import {requestDeviceLocation} from './device-location';

const fix = {
  latitude: 30.0444,
  longitude: 31.2357,
  accuracy: 12,
  time: Date.now(),
  provider: 'gps',
  source: 'sensor' as const,
};

beforeEach(() => {
  mocks.platform = 'android';
  mocks.native = true;
  mocks.checkPermissions.mockReset().mockResolvedValue({coarseLocation: 'granted', location: 'granted'});
  mocks.requestPermissions.mockReset().mockResolvedValue({coarseLocation: 'granted', location: 'granted'});
  mocks.getCurrentPosition.mockReset().mockResolvedValue({
    coords: {latitude: 1, longitude: 2, accuracy: 3},
  });
  mocks.getCurrentLocation.mockReset().mockResolvedValue(fix);
  vi.stubGlobal('localStorage', {getItem: vi.fn(() => '1'), setItem: vi.fn()});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('قراءة الموقع على أندرويد', () => {
  it('تستخدم الإضافة الأصلية ولا تلمس مسار Capacitor الاحتياطي', async () => {
    const result = await requestDeviceLocation({timeout: 5000, maximumAge: 0});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe('native');
    expect(result.coords).toEqual({latitude: 30.0444, longitude: 31.2357, accuracy: 12});
    expect(mocks.getCurrentLocation).toHaveBeenCalledTimes(1);
    expect(mocks.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('تمرّر خيارات القراءة إلى الإضافة الأصلية', async () => {
    await requestDeviceLocation({timeout: 9000, maximumAge: 600000});
    expect(mocks.getCurrentLocation).toHaveBeenCalledWith({
      enableHighAccuracy: true,
      timeout: 9000,
      maximumAge: 600000,
    });
  });

  it('ترجع إلى إضافة Capacitor لو لم تكن الإضافة الأصلية موجودة (APK أقدم)', async () => {
    mocks.getCurrentLocation.mockRejectedValue(
      new Error('"NativeLocation" plugin is not implemented on android'),
    );
    const result = await requestDeviceLocation({timeout: 5000});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.coords.latitude).toBe(1);
    expect(mocks.getCurrentPosition).toHaveBeenCalled();
  });

  it('لا تخفي فشل الإضافة الأصلية: مهلة تعني مهلة بعد المحاولات الثلاث', async () => {
    mocks.getCurrentLocation.mockRejectedValue(new Error('Location request timed out'));
    const result = await requestDeviceLocation({timeout: 5000});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('timeout');
    expect(mocks.getCurrentLocation).toHaveBeenCalledTimes(3);
    expect(mocks.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('رفض الإذن من الإضافة الأصلية يُعرض كرفض إذن لا كعطل عام', async () => {
    mocks.getCurrentLocation.mockRejectedValue(new Error('Location permission denied'));
    const result = await requestDeviceLocation({timeout: 5000});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(['denied', 'permanently-denied']).toContain(result.reason);
  });

  it('على الويب تبقى قراءة المتصفح كما هي', async () => {
    mocks.native = false;
    mocks.platform = 'web';
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({coords: {latitude: 9, longitude: 8, accuracy: 7}}),
      },
    });
    vi.stubGlobal('window', {isSecureContext: true});
    const result = await requestDeviceLocation({timeout: 1000});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe('web');
    expect(result.coords.latitude).toBe(9);
    expect(mocks.getCurrentLocation).not.toHaveBeenCalled();
  });
});
