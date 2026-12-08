// src/hooks/useCompassHeading.ts
import { useEffect, useRef, useState, useCallback } from 'react';
import { NativeCompass, isNativePlatform } from '../lib/native-compass';
import {
  computeMagneticDeclination,
  getScreenOrientationAngle,
  headingFromOrientation,
  normalizeCompassAngle,
  smoothCompassAngle,
} from '../lib/compass-math';

export type CompassStatus = 'idle' | 'loading' | 'ready' | 'unsupported' | 'needs-calibration' | 'weak';
/** من أين جاء الاتجاه: مستشعر التطبيق، بوصلة النظام، اتجاه مطلق، أو نسبي (مرجعه غير معروف). */
export type CompassSource = 'native' | 'webkit' | 'absolute' | 'relative' | null;
export type CompassPermissionState = 'not-required' | 'prompt' | 'granted' | 'denied';

export interface CompassState {
  heading: number | null;
  status: CompassStatus;
  tilt: { beta: number; gamma: number } | null;
  tooTilted: boolean;
  requestPermission: () => Promise<boolean>;
  permissionState: CompassPermissionState;
  hasSensor: boolean;
  /** مصدر الاتجاه الحالي، لتمييز الاتجاه المطلق (شمال حقيقي) من النسبي. */
  source: CompassSource;
  /** دقة مستشعر أندرويد (0 غير موثوق، 3 عالية) — null على الويب. */
  sensorAccuracy: number | null;
  /** تقدير المنصة لدقة الاتجاه بالدرجات (values[4] في متجه الدوران)، أو null إذا لم يوفّره المستشعر. */
  sensorAccuracyDeg: number | null;
  /** true فقط عندما يكون الاتجاه مرجعيًا للشمال (native / webkit / absolute) وليس نسبيًا. */
  isReliable: boolean;
  /** الانحراف المغناطيسي المطبّق بالدرجات (موجب شرقًا، سالب غربًا). */
  declination: number;
}

const SMOOTH = 0.22;
const UI_THROTTLE_MS = 50;

interface CompassReading {
  heading: number;
  beta: number;
  gamma: number;
  source: Exclude<CompassSource, null>;
  /** دقة أندرويد (0..3) للـ native فقط */
  sensorAccuracy?: number;
  /** دقة iOS webkitCompassAccuracy بالدرجات (أقل = أدق، >25 يحتاج معايرة) */
  webkitAccuracyDeg?: number;
  /** تقدير المنصة لدقة الاتجاه بالراديان من متجه الدوران (values[4])، أو -1 إذا لم يوفّره */
  accuracyRad?: number;
}

interface CompassProvider {
  isSupported(): boolean;
  start(cb: (reading: CompassReading) => void): void;
  stop(): void;
}

function requiresIosOrientationPermission(): boolean {
  if (typeof window === 'undefined' || isNativePlatform()) return false;
  const DOE = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  return typeof DOE?.requestPermission === 'function';
}

class WebCompassProvider implements CompassProvider {
  private absHandler: ((e: DeviceOrientationEvent) => void) | null = null;
  private stdHandler: ((e: DeviceOrientationEvent) => void) | null = null;
  private fallbackTimer: number | null = null;

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  }

  start(cb: (reading: CompassReading) => void): void {
    let lockedAbsolute = false;
    let gotAnyReading = false;

    const w = window as unknown as {
      addEventListener: (t: string, l: EventListener, c?: boolean) => void;
      removeEventListener: (t: string, l: EventListener, c?: boolean) => void;
    };

    const detachStandard = () => {
      if (this.fallbackTimer !== null) {
        window.clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      if (this.stdHandler) {
        w.removeEventListener('deviceorientation', this.stdHandler as EventListener, true);
        this.stdHandler = null;
      }
    };

    const onAbsolute = (e: DeviceOrientationEvent) => {
      const alpha = e.alpha;
      if (alpha === null || alpha === undefined || !Number.isFinite(alpha)) return;
      const beta = typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : 0;
      const gamma = typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? e.gamma : 0;

      // بمجرد استلام قراءة مطلقة نغلق المستمع النسبي نهائيًا لمنع تلوث الاتجاه
      if (!lockedAbsolute) {
        lockedAbsolute = true;
        detachStandard();
      }
      gotAnyReading = true;
      const screenAngle = getScreenOrientationAngle();
      const h = headingFromOrientation(alpha, beta, gamma, screenAngle);
      cb({ heading: h, beta, gamma, source: 'absolute' });
    };

    const onStandard = (e: DeviceOrientationEvent) => {
      if (lockedAbsolute) return;
      const beta = typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : 0;
      const gamma = typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? e.gamma : 0;
      const screenAngle = getScreenOrientationAngle();

      const webkitEvt = e as unknown as {
        webkitCompassHeading?: number;
        webkitCompassAccuracy?: number;
      };
      if (typeof webkitEvt.webkitCompassHeading === 'number' && Number.isFinite(webkitEvt.webkitCompassHeading)) {
        const acc = webkitEvt.webkitCompassAccuracy;
        // على iOS: webkitCompassAccuracy < 0 يعني القراءة غير صالحة/غير معايرة
        if (typeof acc === 'number' && acc < 0) return;
        lockedAbsolute = true;
        gotAnyReading = true;
        const h = normalizeCompassAngle(webkitEvt.webkitCompassHeading + screenAngle);
        cb({
          heading: h,
          beta,
          gamma,
          source: 'webkit',
          webkitAccuracyDeg: typeof acc === 'number' && Number.isFinite(acc) ? acc : undefined,
        });
        return;
      }

      const alpha = e.alpha;
      if (alpha === null || alpha === undefined || !Number.isFinite(alpha)) return;
      gotAnyReading = true;
      const isAbs = (e as unknown as { absolute?: boolean }).absolute === true;
      if (isAbs) {
        lockedAbsolute = true;
      }
      const h = headingFromOrientation(alpha, beta, gamma, screenAngle);
      cb({ heading: h, beta, gamma, source: isAbs ? 'absolute' : 'relative' });
    };

    if ('ondeviceorientationabsolute' in window) {
      this.absHandler = onAbsolute;
      w.addEventListener('deviceorientationabsolute', onAbsolute as EventListener, true);
      // ننتظر 1.2 ثانية للاتجاه المطلق قبل الاستماع للحدث القياسي (لأجهزة iOS أو متصفحات لا تطلق الحدث المطلق)
      this.fallbackTimer = window.setTimeout(() => {
        if (!lockedAbsolute && !gotAnyReading && this.absHandler === onAbsolute) {
          this.stdHandler = onStandard;
          w.addEventListener('deviceorientation', onStandard as EventListener, true);
        }
      }, 1200);
    } else {
      this.stdHandler = onStandard;
      w.addEventListener('deviceorientation', onStandard as EventListener, true);
    }
  }

  stop(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    const w = window as unknown as {
      removeEventListener: (t: string, l: EventListener, c?: boolean) => void;
    };
    if (this.absHandler) {
      w.removeEventListener('deviceorientationabsolute', this.absHandler as EventListener, true);
      this.absHandler = null;
    }
    if (this.stdHandler) {
      w.removeEventListener('deviceorientation', this.stdHandler as EventListener, true);
      this.stdHandler = null;
    }
  }
}

class NativeCompassProvider implements CompassProvider {
  private listener: { remove: () => Promise<void> } | null = null;
  private running = false;
  private initialCoords: { latitude: number; longitude: number } | null;

  constructor(initialCoords: { latitude: number; longitude: number } | null) {
    this.initialCoords = initialCoords;
  }

  isSupported(): boolean {
    return true;
  }

  start(cb: (reading: CompassReading) => void): void {
    this.running = true;
    void (async () => {
      try {
        const avail = await NativeCompass.isAvailable();
        if (!avail.available || !this.running) {
          this.running = false;
          return;
        }
        if (this.initialCoords) {
          try {
            await NativeCompass.setDeclination({
              latitude: this.initialCoords.latitude,
              longitude: this.initialCoords.longitude,
              altitude: 0,
            });
          } catch {
            /* ignore */
          }
        }
        if (!this.running) return;
        await NativeCompass.start();
        if (!this.running) {
          void NativeCompass.stop();
          return;
        }
        const listener = await NativeCompass.addListener('heading', (data) => {
          if (!this.running) return;
          cb({
            heading: normalizeCompassAngle(data.heading),
            beta: data.pitch,
            gamma: data.roll,
            source: 'native',
            sensorAccuracy: data.accuracy,
            accuracyRad: typeof data.accuracyRad === 'number' ? data.accuracyRad : undefined,
          });
        });
        if (!this.running) {
          void listener.remove();
          void NativeCompass.stop();
          return;
        }
        this.listener = listener;
      } catch {
        this.running = false;
      }
    })();
  }

  stop(): void {
    this.running = false;
    if (this.listener) {
      void this.listener.remove();
      this.listener = null;
    }
    void NativeCompass.stop();
  }
}

export function useCompassHeading(
  enabled: boolean,
  coords: { latitude: number; longitude: number } | null,
): CompassState {
  const lat = coords?.latitude ?? null;
  const lon = coords?.longitude ?? null;

  const [heading, setHeading] = useState<number | null>(null);
  const [status, setStatus] = useState<CompassStatus>('idle');
  const [tilt, setTilt] = useState<{ beta: number; gamma: number } | null>(null);
  const [tooTilted, setTooTilted] = useState(false);
  const [hasSensor, setHasSensor] = useState(true);
  const [source, setSource] = useState<CompassSource>(null);
  const [sensorAccuracy, setSensorAccuracy] = useState<number | null>(null);
  const [sensorAccuracyDeg, setSensorAccuracyDeg] = useState<number | null>(null);
  const [declination, setDeclination] = useState<number>(() =>
    lat !== null && lon !== null ? computeMagneticDeclination(lat, lon) : 0,
  );
  const [permissionState, setPermissionState] = useState<CompassPermissionState>(() =>
    requiresIosOrientationPermission() ? 'prompt' : 'not-required',
  );
  const [restartSeq, setRestartSeq] = useState(0);

  const smoothedRef = useRef<number | null>(null);
  const lastSourceRef = useRef<CompassSource>(null);
  const providerRef = useRef<CompassProvider | null>(null);
  const declRef = useRef<number>(declination);
  const coordsRef = useRef<{ latitude: number; longitude: number } | null>(
    lat !== null && lon !== null ? { latitude: lat, longitude: lon } : null,
  );
  const mountedRef = useRef(true);
  const hasSensorRef = useRef(false);
  const eventCountRef = useRef(0);
  const lastUpdateRef = useRef(0);
  const noSensorTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (lat === null || lon === null) {
      coordsRef.current = null;
      return;
    }
    coordsRef.current = { latitude: lat, longitude: lon };
    const nextDecl = computeMagneticDeclination(lat, lon);
    const prevDecl = declRef.current;
    declRef.current = nextDecl;
    setDeclination(nextDecl);
    if (Math.abs(nextDecl - prevDecl) > 0.5) {
      // عند تغيّر الموقع/الانحراف بشكل ملموس، نعيد ضبط التنعيم كي ينتقل الاتجاه فورًا
      smoothedRef.current = null;
    }
    if (isNativePlatform()) {
      void NativeCompass.setDeclination({ latitude: lat, longitude: lon, altitude: 0 });
    }
  }, [lat, lon]);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DOE?.requestPermission !== 'function') {
      setPermissionState('not-required');
      return true;
    }
    try {
      const res = await DOE.requestPermission();
      if (res === 'granted') {
        setPermissionState('granted');
        setHasSensor(true);
        setStatus('loading');
        setRestartSeq((n) => n + 1);
        return true;
      }
      setPermissionState('denied');
      setHasSensor(false);
      setStatus('unsupported');
      return false;
    } catch {
      setPermissionState('denied');
      setHasSensor(false);
      setStatus('unsupported');
      return false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (permissionState === 'prompt') {
      setStatus('idle');
      setHasSensor(true);
      return;
    }
    if (permissionState === 'denied') {
      setStatus('unsupported');
      setHasSensor(false);
      return;
    }

    mountedRef.current = true;
    eventCountRef.current = 0;
    hasSensorRef.current = false;
    smoothedRef.current = null;
    lastSourceRef.current = null;
    lastUpdateRef.current = 0;

    let cancelled = false;

    const setup = async () => {
      let provider: CompassProvider;
      if (isNativePlatform()) {
        try {
          const avail = await NativeCompass.isAvailable();
          provider = avail.available
            ? new NativeCompassProvider(coordsRef.current)
            : new WebCompassProvider();
        } catch {
          provider = new WebCompassProvider();
        }
      } else {
        provider = new WebCompassProvider();
      }
      if (cancelled || !mountedRef.current) return;

      providerRef.current = provider;
      if (!provider.isSupported()) {
        setStatus('unsupported');
        setHasSensor(false);
        return;
      }

      setStatus('loading');

      const t = window.setTimeout(() => {
        if (eventCountRef.current === 0 && mountedRef.current) {
          setHasSensor(false);
          setStatus('unsupported');
        }
      }, 2800);
      noSensorTimerRef.current = t;

      provider.start((reading) => {
        if (!mountedRef.current) return;
        const {
          heading: rawH,
          beta,
          gamma,
          source: src,
          sensorAccuracy: nativeAcc,
          webkitAccuracyDeg,
          accuracyRad,
        } = reading;
        eventCountRef.current += 1;

        if (noSensorTimerRef.current !== null) {
          window.clearTimeout(noSensorTimerRef.current);
          noSensorTimerRef.current = null;
        }
        if (!hasSensorRef.current) {
          hasSensorRef.current = true;
          setHasSensor(true);
        }

        // إذا تغيّر مصدر القراءة (مثلًا من نسبي إلى مطلق) لا نخلط التاريخ السابق في التنعيم
        if (lastSourceRef.current !== null && lastSourceRef.current !== src) {
          smoothedRef.current = null;
        }
        lastSourceRef.current = src;

        // المحرك الأصلي والويب المحدّث يعالجان الإمالة المعتدلة والوضع القائم؛
        // نحذّر فقط عند الميل الجانبي الشديد أو انقلاب الهاتف وجهًا لأسفل.
        const tiltedBadly = src === 'native'
          ? false
          : (Math.abs(beta) > 125 || Math.abs(gamma) > 55);

        // تحويل الشمال المغناطيسي إلى الشمال الحقيقي (native يضيف الانحراف داخليًا)
        // ولا نضيف انحرافًا مغناطيسيًا لقراءة نسبية ليست مرجعية للشمال أصلًا
        const trueH = src === 'native' || src === 'relative'
          ? normalizeCompassAngle(rawH)
          : normalizeCompassAngle(rawH + declRef.current);

        const smoothed = smoothCompassAngle(smoothedRef.current, trueH, SMOOTH);
        smoothedRef.current = smoothed;

        const now = performance.now();
        const isFirst = eventCountRef.current === 1;
        if (isFirst || now - lastUpdateRef.current >= UI_THROTTLE_MS) {
          lastUpdateRef.current = now;
          setTooTilted((prev) => (prev === tiltedBadly ? prev : tiltedBadly));
          setTilt({ beta, gamma });
          setSource((prev) => (prev === src ? prev : src));
          const nextAcc = typeof nativeAcc === 'number' ? nativeAcc : null;
          setSensorAccuracy((prev) => (prev === nextAcc ? prev : nextAcc));
          const nextAccDeg =
            typeof accuracyRad === 'number' && Number.isFinite(accuracyRad) && accuracyRad >= 0
              ? (accuracyRad * 180) / Math.PI
              : null;
          setSensorAccuracyDeg((prev) => (prev === nextAccDeg ? prev : nextAccDeg));
          setHeading(smoothed);

          // المنصة نفسها تقول إن الاتجاه غير مؤكد بأكثر من 10 درجات: هذا أدق من SENSOR_STATUS وحده،
          // لأن متجه الدوران يبقى «عالي الدقة» على أجهزة كثيرة حتى مع انحراف فعلي.
          const platformUnsure = typeof accuracyRad === 'number' && accuracyRad >= 0 && (accuracyRad * 180) / Math.PI > 10;
          const needsCalib =
            (src === 'native' && typeof nativeAcc === 'number' && nativeAcc <= 1) ||
            (src === 'native' && platformUnsure) ||
            (src === 'webkit' && typeof webkitAccuracyDeg === 'number' && webkitAccuracyDeg > 25);
          setStatus(needsCalib ? 'needs-calibration' : 'ready');
        }
      });
    };

    void setup();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (noSensorTimerRef.current !== null) {
        window.clearTimeout(noSensorTimerRef.current);
        noSensorTimerRef.current = null;
      }
      providerRef.current?.stop();
      providerRef.current = null;
    };
  }, [enabled, permissionState, restartSeq]);

  const isReliable = heading !== null && source !== null && source !== 'relative';

  return {
    heading,
    status,
    tilt,
    tooTilted,
    requestPermission,
    permissionState,
    hasSensor,
    source,
    sensorAccuracy,
    sensorAccuracyDeg,
    isReliable,
    declination,
  };
}
