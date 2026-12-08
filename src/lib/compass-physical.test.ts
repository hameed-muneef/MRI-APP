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
/** pose مع لفّ حول محور الشاشة (بعد الميل): R = Rz(-yaw) Rx(pitchUp) Rz(roll). */
function poseR(yawCW: number, pitchUp: number, roll: number): M {
  return mul(pose(yawCW, pitchUp), rz(rad(roll)));
}

// المرجع الفيزيائي غير الدائري: عندما يكون الهاتف مائلًا 30° أو أكثر يكون ظهره (-Z) هو الاتجاه
// الذي يُصوَّب إليه الجهاز، وهو مستقل تمامًا عن لفّ الهاتف حول محوره وعن دوران الشاشة.
// وعندما يكون مسطحًا تمامًا فقط يكون المرجع هو أعلى واجهة المستخدم (الحافة العلوية بعد دوران الشاشة).
const diff = (a: number, b: number) => Math.abs(shortestAngularDifference(a, b));

describe('headingFromOrientation مقابل الحقيقة الفيزيائية', () => {
  it('ميل 45°..89°: الاتجاه يساوي yaw بالضبط مهما كان اللفّ ودوران الشاشة', () => {
    let worst = 0;
    let worstAt = '';
    for (let yaw = 0; yaw < 360; yaw += 11) {
      for (const pitch of [45, 55, 70, 85, 89]) {
        for (const roll of [-45, 0, 45]) {
          for (const screen of [0, 90, 180, 270]) {
            const a = w3c(poseR(yaw, pitch, roll));
            const got = headingFromOrientation(a.alpha, a.beta, a.gamma, screen);
            const d = diff(got, yaw);
            if (d > worst) { worst = d; worstAt = `yaw=${yaw} tilt=${pitch} roll=${roll} screen=${screen} got=${got.toFixed(2)}`; }
          }
        }
      }
    }
    expect(worst, worstAt).toBeLessThan(0.01);
  });

  it('مسطح تمامًا: المرجع هو أعلى الواجهة بعد دوران الشاشة (سلوك كما هو)', () => {
    for (let yaw = 0; yaw < 360; yaw += 13) {
      for (const screen of [0, 90, 180, 270]) {
        const a = w3c(poseR(yaw, 0, 0));
        expect(diff(headingFromOrientation(a.alpha, a.beta, a.gamma, screen), yaw + screen)).toBeLessThan(0.01);
      }
    }
  });

  // المراجع مختلفة بطبيعتها عند الوضع المسطح (أعلى الواجهة) وعند القيام (ظهر الهاتف)؛ الفرق بينهما
  // يصل 90° عندما يكون اللفّ أو دوران الشاشة غير متوافقين، ولذلك يُستهلك هذا الفرق على شريط الميل
  // (15°→30°) بشكل متصل بدل قفزة واحدة عند عتبة. المطلوب: لا قفزة، وخطوات صغيرة خارج الشريط.
  it('انتقال مستمر من المسطح إلى القائم: لا قفزة عند أي عتبة', () => {
    for (const roll of [0, 45]) {
      for (const screen of [0, 90, 270]) {
        const a0 = w3c(poseR(136.137, 0, roll));
        let prev = headingFromOrientation(a0.alpha, a0.beta, a0.gamma, screen);
        let maxJump = 0;
        let maxJumpOutside = 0;
        for (let pitch = 1; pitch <= 90; pitch++) {
          const a = w3c(poseR(136.137, pitch, roll));
          const h = headingFromOrientation(a.alpha, a.beta, a.gamma, screen);
          const step = diff(h, prev);
          maxJump = Math.max(maxJump, step);
          if (pitch <= 8 || pitch >= 40) maxJumpOutside = Math.max(maxJumpOutside, step);
          prev = h;
        }
        // الحد النظري: أقصى فرق بين المرجعين 180° موزّعًا على شريط 23° من الميل (12°→35°)
        expect(maxJump, `roll=${roll} screen=${screen}`).toBeLessThan(13.5);
        expect(maxJumpOutside, `roll=${roll} screen=${screen}`).toBeLessThan(1.5);
      }
    }
  });

  it('مرفوعًا 35° أو أكثر: لفّ الهاتف حول محور الشاشة لا يغيّر الاتجاه (ظهر الهاتف مرجع ثابت)', () => {
    for (const pitch of [35, 45, 60, 75, 90]) {
      for (const screen of [0, 90]) {
        const a0 = w3c(poseR(136.137, pitch, 0));
        const ref = headingFromOrientation(a0.alpha, a0.beta, a0.gamma, screen);
        for (const roll of [-45, -30, -15, 15, 30, 45]) {
          const a = w3c(poseR(136.137, pitch, roll));
          expect(
            diff(headingFromOrientation(a.alpha, a.beta, a.gamma, screen), ref),
            `pitch=${pitch} roll=${roll} screen=${screen}`,
          ).toBeLessThan(0.01);
        }
      }
    }
  });

  it('انحدار العطل: ميل 30° مع لفّ 40° كان يقرأ خطأ 32°، والآن أقل من 6°', () => {
    for (const roll of [-40, 40]) {
      const a = w3c(poseR(136.137, 30, roll));
      expect(diff(headingFromOrientation(a.alpha, a.beta, a.gamma, 0), 136.137), `roll=${roll}`).toBeLessThan(6);
    }
  });

  it('القاهرة على القبلة (136.137°): الهاتف مائل 45/70/85° يقرأ 136.1 والسهم 0', () => {
    for (const pitch of [45, 70, 85]) {
      for (const screen of [0, 90, 180, 270]) {
        const a = w3c(poseR(136.137, pitch, 0));
        const h = headingFromOrientation(a.alpha, a.beta, a.gamma, screen);
        expect(diff(h, 136.137), `tilt=${pitch} screen=${screen}`).toBeLessThan(0.01);
        expect(turnInstruction(h, 136.137)).toEqual({direction: 'aligned', degrees: 0});
      }
    }
  });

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
      const b = qiblaBearing(lat, lon)!;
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
