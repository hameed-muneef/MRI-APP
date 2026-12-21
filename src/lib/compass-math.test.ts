import { describe, expect, it } from 'vitest';
import {
  computeMagneticDeclination,
  continuousRotationAngle,
  headingFromOrientation,
  normalizeCompassAngle,
  smoothCompassAngle,
} from './compass-math';
import { QIBLA_CITIES } from './qibla-cities';

const close = (a: number, b: number, tol = 0.5) => {
  const d = Math.abs(((a - b + 540) % 360) - 180);
  expect(d).toBeLessThan(tol);
};

describe('headingFromOrientation (W3C DeviceOrientation, alpha counter-clockwise)', () => {
  it('flat phone: top edge to north gives 0, alpha 90 gives west (270), alpha 270 gives east (90)', () => {
    close(headingFromOrientation(0, 0, 0), 0);
    close(headingFromOrientation(90, 0, 0), 270);
    close(headingFromOrientation(180, 0, 0), 180);
    close(headingFromOrientation(270, 0, 0), 90);
  });

  it('upright phone (beta 90 and beta 70): follows the back of the phone accurately', () => {
    close(headingFromOrientation(0, 90, 0), 0);
    close(headingFromOrientation(90, 90, 0), 270);
    close(headingFromOrientation(270, 90, 0), 90);
    close(headingFromOrientation(180, 70, 0), 180);
  });

  it('small tilt while flat does not shift the heading', () => {
    close(headingFromOrientation(90, 10, -8), 270);
    close(headingFromOrientation(30, -12, 6), 330);
    // ميل 40° مع لفّ 15°: المرجع هو ظهر الهاتف (-Z)، ومركبة الظهر الأفقية مع gamma=15
    // تنحرف 22.6° غربًا عن مسقط الحافة العلوية، فيقرأ 337.4 لا 340.1 كما كان قبل تصحيح عتبة الميل.
    close(headingFromOrientation(0, 40, 15), 337.4);
  });

  it('forward tilt (negative beta like -50 deg) does NOT flip 180 degrees', () => {
    close(headingFromOrientation(0, -50, 0), 0);
    close(headingFromOrientation(270, -50, 0), 90);
    close(headingFromOrientation(90, -45, 5), 270);
  });

  it('compensates for screen orientation angle (landscape 90/270 and upside-down 180)', () => {
    // Device flat facing North (alpha=0):
    // In landscape-left (screenAngle=90), top of UI is device +X (East = 90 deg)
    close(headingFromOrientation(0, 0, 0, 90), 90);
    // In upside-down portrait (screenAngle=180), top of UI is device -Y (South = 180 deg)
    close(headingFromOrientation(0, 0, 0, 180), 180);
    // In landscape-right (screenAngle=270), top of UI is device -X (West = 270 deg)
    close(headingFromOrientation(0, 0, 0, 270), 270);
  });

  it('handles non-finite values safely', () => {
    expect(headingFromOrientation(NaN, 0, 0)).toBe(0);
    expect(normalizeCompassAngle(NaN)).toBe(0);
  });
});

describe('smoothCompassAngle', () => {
  it('takes shortest path across 359 <-> 1 degree boundary', () => {
    const s1 = smoothCompassAngle(359, 1, 0.5);
    close(s1, 0, 0.01);
    const s2 = smoothCompassAngle(1, 359, 0.5);
    close(s2, 0, 0.01);
  });

  it('returns target immediately when previous heading is null', () => {
    expect(smoothCompassAngle(null, 136.5, 0.2)).toBeCloseTo(136.5, 5);
  });
});

describe('continuousRotationAngle', () => {
  it('avoids 358-degree backward spin when crossing 359 -> 1', () => {
    expect(continuousRotationAngle(-359, -1)).toBeCloseTo(-361, 5);
    expect(continuousRotationAngle(-1, -359)).toBeCloseTo(1, 5);
  });

  it('tracks multi-turn continuity smoothly', () => {
    let angle: number | null = null;
    angle = continuousRotationAngle(angle, -350);
    angle = continuousRotationAngle(angle, -10);
    expect(angle).toBeCloseTo(-370, 5);
    angle = continuousRotationAngle(angle, -20);
    expect(angle).toBeCloseTo(-380, 5);
  });
});

describe('computeMagneticDeclination', () => {
  it('returns positive East declination for Cairo and Riyadh in 2026', () => {
    const d2026 = new Date('2026-06-01T00:00:00Z');
    const cairo = computeMagneticDeclination(30.0444, 31.2357, d2026);
    const riyadh = computeMagneticDeclination(24.7136, 46.6753, d2026);
    expect(cairo).toBeGreaterThan(3);
    expect(cairo).toBeLessThan(7);
    expect(riyadh).toBeGreaterThan(2);
    expect(riyadh).toBeLessThan(6);
  });

  it('returns negative West declination for New York in 2026', () => {
    const ny = computeMagneticDeclination(40.7128, -74.006, new Date('2026-06-01T00:00:00Z'));
    expect(ny).toBeLessThan(-10);
    expect(ny).toBeGreaterThan(-16);
  });

  it('falls back gracefully for out-of-range future dates instead of returning 0', () => {
    const futureCairo = computeMagneticDeclination(30.0444, 31.2357, new Date('2035-01-01T00:00:00Z'));
    expect(futureCairo).toBeGreaterThan(3);
  });
});

describe('QIBLA_CITIES integrity', () => {
  it('contains no duplicate city-country entries', () => {
    const keys = QIBLA_CITIES.map((c) => `${c.name}-${c.country}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
