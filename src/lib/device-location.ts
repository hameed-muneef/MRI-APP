// src/lib/device-location.ts
// Unified device-location helper for native (Capacitor Geolocation) and web.
// Native Android requests fine + coarse location (declared in AndroidManifest.xml)
// for accurate nearby-mosque distances and Qibla bearing.

import { Capacitor } from '@capacitor/core';

export type DeviceCoords = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

export type LocationFailureReason =
  | 'denied'
  | 'permanently-denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

export type LocationResult =
  | { ok: true; coords: DeviceCoords; source: 'native' | 'web' }
  | {
      ok: false;
      reason: LocationFailureReason;
      message: string;
      servicesDisabled?: boolean;
      policyBlocked?: boolean;
    };

export type LocationPermissionState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported';

const ASKED_KEY = 'rabbani-location-asked-v1';

export function isNativePlatform(): boolean {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function hasAskedLocation(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLocationAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, '1');
  } catch {
    /* ignore */
  }
}

function deniedMessage(): string {
  return 'لم يُسمح بالوصول للموقع. يمكنك السماح به أو اختيار مدينتك يدويًا.';
}

function mapError(err: unknown): { reason: LocationFailureReason; message: string; servicesDisabled?: boolean } {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('denied') || lower.includes('permission')) {
    if (hasAskedLocation()) {
      return { reason: 'permanently-denied', message: deniedMessage() };
    }
    return { reason: 'denied', message: deniedMessage() };
  }
  if (lower.includes('disabled') || lower.includes('services') || lower.includes('unavailable') || lower.includes('position unavailable')) {
    const servicesDisabled = lower.includes('disabled') || lower.includes('services');
    return {
      reason: 'unavailable',
      message: 'تعذر تحديد موقعك. تحقق من تفعيل GPS ثم أعد المحاولة.',
      ...(servicesDisabled ? { servicesDisabled: true } : {}),
    };
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return { reason: 'timeout', message: 'انتهت مهلة تحديد الموقع. أعد المحاولة.' };
  }
  return { reason: 'unavailable', message: msg || 'تعذر تحديد موقعك.' };
}

export async function checkLocationPermission(): Promise<LocationPermissionState> {
  if (isNativePlatform()) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation');
      const s = await Geolocation.checkPermissions();
      if (s.coarseLocation === 'granted' || s.location === 'granted') return 'granted';
      if (s.coarseLocation === 'denied' && s.location === 'denied') return 'denied';
      // coarse denied but location prompt etc.
      if (s.coarseLocation === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof navigator === 'undefined') return 'unsupported';
  const perms = navigator.permissions;
  if (!perms?.query) return 'prompt';
  try {
    const res = await perms.query({ name: 'geolocation' as PermissionName });
    if (res.state === 'granted') return 'granted';
    if (res.state === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function requestLocationPermission(): Promise<LocationPermissionState> {
  if (isNativePlatform()) {
    markLocationAsked();
    try {
      const { Geolocation } = await import('@capacitor/geolocation');
      // الموقع الدقيق مطلوب: شاشات المساجد والقبلة بتحتاج مسافة واتجاه مضبوطين،
      // والمانيفست بيعلن ACCESS_FINE_LOCATION أصلًا.
      const s = await Geolocation.requestPermissions({ permissions: ['coarseLocation', 'location'] });
      if (s.coarseLocation === 'granted' || s.location === 'granted') return 'granted';
      return 'denied';
    } catch {
      return 'denied';
    }
  }
  return checkLocationPermission();
}

type ReadOptions = { enableHighAccuracy: boolean; timeout: number; maximumAge: number };
type ReadPosition = { coords: DeviceCoords };

function isAndroidNative(): boolean {
  try {
    return (
      isNativePlatform() &&
      typeof Capacitor?.getPlatform === 'function' &&
      Capacitor.getPlatform() === 'android'
    );
  } catch {
    return false;
  }
}

/**
 * قراءة موقع واحدة. على أندرويد نستخدم إضافتنا الأصلية NativeLocation لأن مسار الاحتياطي
 * في @capacitor/geolocation يرمي IllegalStateException "Already resumed" على الأجهزة بلا
 * Fused Location Provider (API 28 وما شابه). إن لم تكن الإضافة موجودة (بناء ويب أو APK
 * أقدم) نكمل إلى إضافة Capacitor كما كان.
 */
async function readPosition(opts: ReadOptions): Promise<ReadPosition> {
  if (isAndroidNative()) {
    try {
      const { NativeLocation } = await import('./native-location');
      const fix = await NativeLocation.getCurrentLocation(opts);
      return {
        coords: {
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy ?? 0,
        },
      };
    } catch (e) {
      const { isPluginMissing } = await import('./native-location');
      if (!isPluginMissing(e)) throw e;
    }
  }
  const { Geolocation } = await import('@capacitor/geolocation');
  const pos = await Geolocation.getCurrentPosition(opts);
  return {
    coords: {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? 0,
    },
  };
}

export async function requestDeviceLocation(options?: { timeout?: number; maximumAge?: number }): Promise<LocationResult> {
  const timeout = options?.timeout ?? 15000;
  const maximumAge = options?.maximumAge ?? 0;

  if (isNativePlatform()) {
    const wasAsked = hasAskedLocation();
    let perm = await checkLocationPermission();
    if (perm !== 'granted') {
      const previouslyAsked = hasAskedLocation();
      perm = await requestLocationPermission();
      // requestLocationPermission marks asked; decide permanent based on prior state.
      if (perm !== 'granted') {
        const permanent = previouslyAsked || wasAsked;
        return {
          ok: false,
          reason: permanent ? 'permanently-denied' : 'denied',
          message: deniedMessage(),
        };
      }
    }
    try {
      // حارس صلب: لا يبقى الزر «جارٍ التحديد» إلى الأبد إن لم يردّ المستشعر.
      const withGuard = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([
        p,
        new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
      ]);
      const readOnce = (opts: ReadOptions) => withGuard(readPosition(opts), opts.timeout + 4000);
      let pos;
      try {
        // قراءة دقيقة أولًا، عشان المسافات وترتيب المساجد ما يبقوش على مستوى المدينة.
        pos = await readOnce({ enableHighAccuracy: true, timeout, maximumAge });
      } catch (first) {
        // محاولة ثانية تقبل آخر موقع معروف (حتى 10 دقائق)، ثم قراءة أخيرة أخف تقبل آخر موقع محفوظ على الجهاز (حتى 24 ساعة) كي لا يفشل التحديد داخل المباني.
        try {
          pos = await readOnce({ enableHighAccuracy: true, timeout: 8000, maximumAge: 600000 });
        } catch {
          pos = await readOnce({ enableHighAccuracy: false, timeout: 12000, maximumAge: 86400000 }).catch(() => { throw first; });
        }
      }
      return {
        ok: true,
        coords: {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 0,
        },
        source: 'native',
      };
    } catch (e) {
      const m = mapError(e);
      if (m.reason === 'denied' || m.reason === 'permanently-denied') {
        m.message = deniedMessage();
      }
      return {
        ok: false,
        reason: m.reason,
        message: m.message,
        ...(m.servicesDisabled ? { servicesDisabled: true } : {}),
      };
    }
  }

  // Web fallback.
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, reason: 'unsupported', message: 'تحديد الموقع غير مدعوم في هذا المتصفح.' };
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return { ok: false, reason: 'unsupported', message: 'تحديد الموقع يتطلب اتصالًا آمنًا (HTTPS).' };
  }

  const isPermissionsPolicyError = (message: string): boolean => {
    const lower = message.toLowerCase();
    return (
      lower.includes('permissions policy') ||
      lower.includes('feature policy') ||
      lower.includes('disabled in this document') ||
      lower.includes('origin does not have permission')
    );
  };

  type WebAttemptResult =
    | { ok: true; coords: DeviceCoords }
    | { ok: false; code: number; message: string };

  const readWebOnce = (opts: ReadOptions): Promise<WebAttemptResult> =>
    new Promise<WebAttemptResult>((resolve) => {
      let settled = false;
      const done = (result: WebAttemptResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(guardTimer);
        resolve(result);
      };
      const guardTimer = setTimeout(() => {
        done({ ok: false, code: 3, message: 'timeout' });
      }, opts.timeout + 2500);

      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            done({
              ok: true,
              coords: {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy ?? 0,
              },
            });
          },
          (err) => {
            done({
              ok: false,
              code: typeof err?.code === 'number' ? err.code : 2,
              message: typeof err?.message === 'string' ? err.message : '',
            });
          },
          opts,
        );
      } catch (err) {
        done({
          ok: false,
          code: 2,
          message: err instanceof Error ? err.message : String(err ?? ''),
        });
      }
    });

  // 1) Try accurate fix first with a bounded timeout so desktops/indoor browsers don't stall.
  const highTimeout = Math.max(2500, Math.min(timeout, 6000));
  let attempt = await readWebOnce({ enableHighAccuracy: true, timeout: highTimeout, maximumAge });

  // 2) If unavailable or timed out (not denied), retry with low-accuracy network/Wi-Fi location.
  if (!attempt.ok && attempt.code !== 1 && !isPermissionsPolicyError(attempt.message)) {
    const lowTimeout = Math.max(3000, Math.min(timeout, 8000));
    const retry = await readWebOnce({
      enableHighAccuracy: false,
      timeout: lowTimeout,
      maximumAge: Math.max(maximumAge, 600000),
    });
    if (retry.ok) {
      attempt = retry;
    }
  }

  if (attempt.ok) {
    return { ok: true, coords: attempt.coords, source: 'web' };
  }

  if (isPermissionsPolicyError(attempt.message)) {
    return {
      ok: false,
      reason: 'denied',
      message: 'حجب المتصفح المضمّن الوصول المباشر إلى GPS.',
      policyBlocked: true,
    };
  }

  if (attempt.code === 1) {
    const previouslyAsked = hasAskedLocation();
    markLocationAsked();
    return {
      ok: false,
      reason: previouslyAsked ? 'permanently-denied' : 'denied',
      message: deniedMessage(),
    };
  }
  if (attempt.code === 2) {
    return { ok: false, reason: 'unavailable', message: 'تعذر تحديد موقعك. تحقق من GPS ثم أعد المحاولة.' };
  }
  return { ok: false, reason: 'timeout', message: 'انتهت مهلة تحديد الموقع. أعد المحاولة.' };
}

export async function openLocationSettings(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const { openAppSettings } = await import('./settings-opener');
    const res = await openAppSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function openDeviceLocationSourceSettings(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const { openLocationSourceSettings } = await import('./settings-opener');
    const res = await openLocationSourceSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}
