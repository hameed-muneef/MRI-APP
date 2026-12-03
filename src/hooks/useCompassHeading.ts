// src/hooks/useCompassHeading.ts
import { useEffect, useRef, useState, useCallback } from 'react';
import * as geomagnetism from 'geomagnetism';
import { NativeCompass, isNativePlatform } from '../lib/native-compass';
import { headingFromOrientation } from '../lib/compass-math';

export type CompassStatus = 'idle' | 'loading' | 'ready' | 'unsupported' | 'needs-calibration' | 'weak';
/** من أين جاء الاتجاه: مستشعر التطبيق، بوصلة النظام، اتجاه مطلق، أو نسبي (مرجعه غير معروف). */
export type CompassSource = 'native' | 'webkit' | 'absolute' | 'relative' | null;
export interface CompassState {
  heading: number | null;
  status: CompassStatus;
  tilt: { beta: number; gamma: number } | null;
  tooTilted: boolean;
  requestPermission: () => Promise<void>;
  hasSensor: boolean;
  /** مصدر الاتجاه الحالي، عشان الشاشة تقول للمستخدم لو الاتجاه نسبي مش مطلق. */
  source: CompassSource;
  /** دقة مستشعر أندرويد (0 غير موثوق، 3 عالية) — null على الويب. */
  sensorAccuracy: number | null;
}

const SMOOTH = 0.18;

function normalizeAngle(deg: number): number {
  let r = deg % 360;
  if (r < 0) r += 360;
  return r;
}

function magneticDeclination(lat: number, lon: number): number {
  try {
    const model = geomagnetism.model(new Date());
    const pt = model.point([lat, lon, 0]);
    return pt.decl ?? 0;
  } catch {
    return 0;
  }
}

interface CompassProvider {
  isSupported(): boolean;
  start(cb: (h: number, beta: number, gamma: number, source: string, accuracy?: number) => void): void;
  stop(): void;
}

class WebCompassProvider implements CompassProvider {
  private handler: ((e: DeviceOrientationEvent) => void) | null = null;
  private fallbackTimer: number | null = null;

  isSupported(): boolean {
    return typeof window !== 'undefined' && ('DeviceOrientationEvent' in window);
  }

  start(cb: (h: number, beta: number, gamma: number, source: string) => void): void {
    let gotValidReading = false;
    const onEvent = (e: DeviceOrientationEvent) => {
      const beta = e.beta ?? 0;
      const gamma = e.gamma ?? 0;
      const webkit = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkit === 'number' && Number.isFinite(webkit)) {
        gotValidReading = true;
        cb(normalizeAngle(webkit), beta, gamma, 'webkit');
        return;
      }
      const alpha = e.alpha;
      if (alpha === null || alpha === undefined) return;
      gotValidReading = true;
      const isAbs = (e as unknown as { absolute?: boolean }).absolute === true;
      const h = headingFromOrientation(alpha, beta, gamma);
      cb(h, beta, gamma, isAbs ? 'absolute' : 'relative');
    };

    this.handler = onEvent;
    const w = window as unknown as {
      addEventListener: (t: string, l: EventListener, c?: boolean) => void;
    };
    if ('ondeviceorientationabsolute' in window) {
      w.addEventListener('deviceorientationabsolute', onEvent as EventListener, true);
      this.fallbackTimer = window.setTimeout(() => {
        if (!gotValidReading && this.handler === onEvent) {
          w.addEventListener('deviceorientation', onEvent as EventListener, true);
        }
      }, 1500);
    } else {
      w.addEventListener('deviceorientation', onEvent as EventListener, true);
    }
  }

  stop(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.handler) {
      const w = window as unknown as {
        removeEventListener: (t: string, l: EventListener, c?: boolean) => void;
      };
      w.removeEventListener('deviceorientationabsolute', this.handler as EventListener, true);
      w.removeEventListener('deviceorientation', this.handler as EventListener, true);
      this.handler = null;
    }
  }
}

class NativeCompassProvider implements CompassProvider {
  private listener: { remove: () => Promise<void> } | null = null;
  private running = false;

  isSupported(): boolean {
    return true;
  }

  start(cb: (h: number, beta: number, gamma: number, source: string, accuracy?: number) => void): void {
    this.running = true;
    void (async () => {
      try {
        const avail = await NativeCompass.isAvailable();
        if (!avail.available || !this.running) {
          this.running = false;
          return;
        }
        await NativeCompass.start();
        if (!this.running) {
          void NativeCompass.stop();
          return;
        }
        const listener = await NativeCompass.addListener('heading', (data) => {
          if (!this.running) return;
          cb(normalizeAngle(data.heading), data.pitch, data.roll, 'native', data.accuracy);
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

export function useCompassHeading(enabled: boolean, coords: { latitude: number; longitude: number } | null): CompassState {
  const [heading, setHeading] = useState<number | null>(null);
  const [status, setStatus] = useState<CompassStatus>('idle');
  const [tilt, setTilt] = useState<{ beta: number; gamma: number } | null>(null);
  const [tooTilted, setTooTilted] = useState(false);
  const [hasSensor, setHasSensor] = useState(true);
  const [source, setSource] = useState<CompassSource>(null);
  const [sensorAccuracy, setSensorAccuracy] = useState<number | null>(null);

  const smoothedRef = useRef<number | null>(null);
  const providerRef = useRef<CompassProvider | null>(null);
  const declRef = useRef<number>(0);
  const mountedRef = useRef(true);
  // المستشعر بيبعت ~٦٠ حدث/ثانية؛ الحارس ده يمنع نداء setHasSensor في كل حدث
  const hasSensorRef = useRef(false);
  const eventCountRef = useRef(0);
  const lastUpdateRef = useRef(0);
  const noSensorTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (coords) {
      declRef.current = magneticDeclination(coords.latitude, coords.longitude);
      if (isNativePlatform()) {
        void NativeCompass.setDeclination({ latitude: coords.latitude, longitude: coords.longitude, altitude: 0 });
      }
    }
  }, [coords]);

  const requestPermission = useCallback(async () => {
    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DOE?.requestPermission === 'function') {
      try {
        await DOE.requestPermission();
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    mountedRef.current = true;
    eventCountRef.current = 0;
    hasSensorRef.current = false;
    smoothedRef.current = null;

    let cancelled = false;

    const setup = async () => {
      let provider: CompassProvider;
      if (isNativePlatform()) {
        try {
          const avail = await NativeCompass.isAvailable();
          provider = avail.available ? new NativeCompassProvider() : new WebCompassProvider();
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
        if (eventCountRef.current === 0) {
          setHasSensor(false);
          setStatus('unsupported');
        }
      }, 2500);
      noSensorTimerRef.current = t;

      provider.start((h, beta, gamma, source, accuracy) => {
        eventCountRef.current += 1;
        if (!mountedRef.current) return;
        if (!hasSensorRef.current) {
          hasSensorRef.current = true;
          setHasSensor(true);
        }

        const flat = (Math.abs(beta) < 30) || (Math.abs(beta) > 150);
        const tooTilted = source === 'native' ? false : (!flat || Math.abs(gamma) > 45); // الأصلي يعالج الإمالة داخليًا
        setTooTilted(tooTilted);
        setTilt({ beta, gamma });

        const trueH = source === 'native' ? normalizeAngle(h) : normalizeAngle(h + declRef.current);

        const prev = smoothedRef.current;
        let smoothed: number;
        if (prev === null) {
          smoothed = trueH;
        } else {
          let diff = trueH - prev;
          if (diff > 180) diff -= 360;
          if (diff < -180) diff += 360;
          smoothed = normalizeAngle(prev + SMOOTH * diff);
        }
        smoothedRef.current = smoothed;

        const now = performance.now();
        if (now - lastUpdateRef.current > 120) {
          lastUpdateRef.current = now;
          const nextSource = source as CompassSource;
          setSource((prev) => (prev === nextSource ? prev : nextSource));
          const nextAccuracy = typeof accuracy === 'number' ? accuracy : null;
          setSensorAccuracy((prev) => (prev === nextAccuracy ? prev : nextAccuracy));
          setHeading(smoothed);
          setStatus(source === 'native' && typeof accuracy === 'number' && accuracy <= 1 ? 'needs-calibration' : 'ready');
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
  }, [enabled]);

  return { heading, status, tilt, tooTilted, requestPermission, hasSensor, source, sensorAccuracy };
}
