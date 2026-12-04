import {describe, expect, it} from 'vitest';
import {continuousRotationAngle, headingFromOrientation, smoothCompassAngle} from './compass-math';
import {qiblaBearing, shortestAngularDifference, turnInstruction} from './qibla';

// أرضية الحقيقة الفيزيائية، مستقلة عن الكود: نبني مصفوفة دوران الجهاز من اتجاه (yaw) وميل (pitch) ولفّ (roll)
// ثم نستخرج منها زوايا W3C (alpha, beta, gamma) بتفكيك مختلف عن المستخدم في الكود، ونقارن الاتجاه المستنتج بالحقيقي.
type V = [number, number, number];
type M = [V, V, V];
const rad = (d: number) => (d * Math.PI) / 180;
const mul = (a: M, b: M): M =>
  [0, 1, 2].map(i => [0, 1, 2].map(j => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])) as M;
const rz = (t: number): M => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
const rx = (t: number): M => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
const col = (m: M, j: number): V => [m[0][j], m[1][j], m[2][j]];
const hdg = (v: V) => ((Math.atan2(v[0], v[1]) * 180) / Math.PI + 360) % 360; // 0=شمال، 90=شرق (E,N,U)

/** الجهاز مسطحًا ورأسه نحو الشمال ثم: يلفّ للاتجاه yaw (بالساعة)، ثم يميل للأعلى pitchUp درجة. */
function pose(yawCW: number, pitchUp: number): M {
  // دوران حول الرأسي بالساعة = زاوية سالبة حول Z (الأرض: شرق، شمال، أعلى)
  return mul(rz(-rad(yawCW)), rx(rad(pitchUp)));
}
/** زوايا W3C من المصفوفة: R = Rz(alpha) Rx(beta) Ry(gamma). */
function w3c(R: M) {
  const beta = Math.asin(R[2][1]);
  const gamma = Math.atan2(-R[2][0], R[2][2]);
  const alpha = Math.atan2(-R[0][1], R[1][1]);
  const d = (r: number) => ((r * 180) / Math.PI + 360) % 360;
  return {alpha: d(alpha), beta: (beta * 180) / Math.PI, gamma: (gamma * 180) / Math.PI};
}
/** الحقيقة: اتجاه أعلى الواجهة (بعد دوران الشاشة) في الوضع العادي، وظهر الهاتف في الوضع القائم. */
function truth(R: M, screenAngle: number): number {
  const s = rad(screenAngle);
  const x = col(R, 0), y = col(R, 1), z = col(R, 2);
  const up: V = [0, 1, 2].map(i => x[i] * Math.sin(s) + y[i] * Math.cos(s)) as V;
  if (up[2] > 0.82) return hdg([-z[0], -z[1], -z[2]]);
  return hdg(up);
}
const diff = (a: number, b: number) => Math.abs(shortestAngularDifference(a, b));

describe('headingFromOrientation مقابل الحقيقة الفيزيائية', () => {
  for (const screen of [0, 90, 180, 270]) {
    it(`screen.orientation.angle=${screen}: كل الاتجاهات والميلات الشائعة ضمن 0.01°`, () => {
      let worst = 0;
      for (let yaw = 0; yaw < 360; yaw += 7) {
        for (const pitch of [0, 10, 25, 40, 50, 60, 75, 89]) {
          const R = pose(yaw, pitch);
          const a = w3c(R);
          const got = headingFromOrientation(a.alpha, a.beta, a.gamma, screen);
          const want = truth(R, screen);
          worst = Math.max(worst, diff(got, want));
        }
      }
      expect(worst).toBeLessThan(0.01);
    });
  }

  it('مسطحًا بدون دوران: heading = 360 - alpha (alpha=270 يعني شرق)', () => {
    expect(headingFromOrientation(270, 0, 0, 0)).toBeCloseTo(90, 6);
    expect(headingFromOrientation(90, 0, 0, 0)).toBeCloseTo(270, 6);
    expect(headingFromOrientation(0, 0, 0, 0)).toBeCloseTo(0, 6);
  });

  it('الشاشة أفقية 90: الهاتف المسطح مواجهًا للشمال برأس نحو الغرب يعطي 0 (أعلى الواجهة شمالًا)', () => {
    expect(headingFromOrientation(90, 0, 0, 90)).toBeCloseTo(0, 6);
    expect(headingFromOrientation(90, 0, 0, 270)).toBeCloseTo(180, 6);
    expect(headingFromOrientation(90, 0, 0, 180)).toBeCloseTo(90, 6);
  });

  it('لفة كاملة 0 ← 360 ← 0 بدون قفزة (كل خطوة 1° تعطي فرقًا 1°)', () => {
    let prev = headingFromOrientation(0, 0, 0, 0);
    let sm: number | null = null;
    let render: number | null = null;
    let maxJump = 0;
    let maxRenderJump = 0;
    for (let k = 1; k <= 720; k++) {
      const yaw = k <= 360 ? k : 720 - k; // 1..360 ثم 359..0
      const a = w3c(pose(yaw, 0));
      const h = headingFromOrientation(a.alpha, a.beta, a.gamma, 0);
      maxJump = Math.max(maxJump, diff(h, prev));
      prev = h;
      sm = smoothCompassAngle(sm, h, 1);
      const r = continuousRotationAngle(render, -sm);
      if (render !== null) maxRenderJump = Math.max(maxRenderJump, Math.abs(r - render));
      render = r;
    }
    expect(maxJump).toBeLessThan(1.0001);
    expect(maxRenderJump).toBeLessThan(1.0001);
  });
});

describe('ربط الاتجاه بالقبلة (أرقام معروفة)', () => {
  // القيم من سكربت مستقل (متجهات ثلاثية الأبعاد، /tmp/qb/indep.py): القاهرة 136.137، الرياض 243.798، إسطنبول 151.621، نيويورك 58.482، جاكرتا 295.152
  const REF = {Cairo: [30.0444, 31.2357, 136.137], Riyadh: [24.7136, 46.6753, 243.798], Istanbul: [41.0082, 28.9784, 151.621], NewYork: [40.7128, -74.006, 58.482], Jakarta: [-6.2088, 106.8456, 295.152]} as const;
  for (const [name, [lat, lon, want]] of Object.entries(REF)) {
    it(`${name}: الزاوية ${want}° وعند توجيه الجهاز لها التعليمة "aligned"`, () => {
      const b = qiblaBearing(lat, lon);
      expect(diff(b, want)).toBeLessThan(0.01);
      // الهاتف مسطح ورأسه نحو القبلة بالضبط: alpha = 360 - bearing
      const h = headingFromOrientation((360 - b) % 360, 0, 0, 0);
      expect(turnInstruction(h, b).direction).toBe('aligned');
      // الهاتف موجّه 90° يسار القبلة -> يجب أن يلف يمينًا 90
      const h2 = (b + 270) % 360;
      expect(turnInstruction(h2, b)).toEqual({direction: 'right', degrees: 90});
      expect(turnInstruction((b + 180) % 360, b).degrees).toBe(180);
    });
  }
  it('حدود 0/360: لا قفزة في الفرق', () => {
    expect(shortestAngularDifference(359, 1)).toBe(2);
    expect(shortestAngularDifference(1, 359)).toBe(-2);
    expect(turnInstruction(359, 1)).toEqual({direction: 'aligned', degrees: 0});
    expect(turnInstruction(359, 11)).toEqual({direction: 'right', degrees: 12});
    expect(turnInstruction(11, 359)).toEqual({direction: 'left', degrees: 12});
  });
});
