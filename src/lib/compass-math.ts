// src/lib/compass-math.ts
// دوال نقية لحساب اتجاه البوصلة من قراءات DeviceOrientation وتنعيم الزوايا ودوران القرص.
import * as geomagnetism from 'geomagnetism';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/** جيب الميل الذي عنده يكون محور التصويب هو الحافة العلوية تمامًا (12°). */
const TILT_SIN_FLAT = Math.sin(12 * D2R);
/** جيب الميل الذي عنده يكون محور التصويب هو ظهر الهاتف تمامًا (35°). */
const TILT_SIN_RAISED = Math.sin(35 * D2R);

/** انتقال ناعم (C1) بين 0 و1 داخل [lo, hi]. */
function smoothstep(lo: number, hi: number, value: number): number {
  if (!(hi > lo)) return value >= hi ? 1 : 0;
  const t = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

export function normalizeCompassAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let r = deg % 360;
  if (r < 0) r += 360;
  return r === 0 ? 0 : r;
}

/**
 * يعيد زاوية دوران الشاشة الحالية (0، 90، 180، 270) بالدرجات.
 * 0 = عمودي طبيعي، 90 = أفقي (تدوير عكس عقارب الساعة)، 270 = أفقي معاكس.
 */
export function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  const screenAngle = window.screen?.orientation?.angle;
  if (typeof screenAngle === 'number' && Number.isFinite(screenAngle)) {
    return normalizeCompassAngle(Math.round(screenAngle / 90) * 90);
  }
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number' && Number.isFinite(legacy)) {
    return normalizeCompassAngle(Math.round(legacy / 90) * 90);
  }
  return 0;
}

/**
 * اتجاه الهاتف بالساعة من الشمال (0 شمال، 90 شرق) من زوايا W3C DeviceOrientation
 * (intrinsic Z-X'-Y'' حيث alpha يزيد عكس عقارب الساعة).
 *
 * - يعوّض دوران الشاشة (screenAngle = 0 / 90 / 180 / 270) في مرجع "أعلى الواجهة" فقط.
 * - محور التصويب ينتقل بسلاسة من الحافة العلوية (+Y بعد تعويض دوران الشاشة) والهاتف مسطح،
 *   إلى ظهر الهاتف (-Z) والهاتف مرفوع: عند 12° ميل أو أقل المرجع هو الحافة العلوية تمامًا،
 *   وعند 35° أو أكثر المرجع هو الظهر تمامًا، وبينهما مزج زاويتين على أقصر مسار.
 * - لذلك لا يتغيّر الاتجاه عند لفّ الهاتف حول محوره بعد رفعه، ولا عند تدوير الشاشة، ولا توجد
 *   قفزة عند أي عتبة. مزج الزاويتين مباشرة كان يعطي خطأ يصل إلى 43° عند ميل 25° مع لفّ 40°.
 * - بوابة الحافة العلوية (R21): إذا كانت الحافة العلوية تشير للأسفل فالهاتف مائل بعيدًا عن
 *   المستخدم، ويبقى المرجع هو الحافة العلوية حتى لا ينقلب الاتجاه 180°.
 */
export function headingFromOrientation(
  alpha: number,
  beta: number,
  gamma: number,
  screenAngle = 0,
): number {
  if (!Number.isFinite(alpha) || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
    return 0;
  }
  const a = alpha * D2R;
  const b = beta * D2R;
  const g = gamma * D2R;

  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);

  // مصفوفة الدوران R = Rz(alpha) * Rx(beta) * Ry(gamma) من إحداثيات الجهاز إلى الأرض (شرق، شمال، أعلى)
  // العمود 0: محور X للجهاز (يمين الشاشة في الوضع العمودي)
  const R00 = cA * cG - sA * sB * sG;
  const R10 = sA * cG + cA * sB * sG;

  // العمود 1: محور Y للجهاز (الحافة العلوية في الوضع العمودي)
  const R01 = -sA * cB;
  const R11 = cA * cB;
  const R21 = sB;

  // العمود 2: محور Z للجهاز (خارج الشاشة نحو وجه المستخدم)
  const R02 = cA * sG + sA * sB * cG;
  const R12 = sA * sG - cA * sB * cG;

  // متجه أعلى واجهة المستخدم داخل مستوى الشاشة بعد تعويض دوران الشاشة
  const sRad = normalizeCompassAngle(screenAngle) * D2R;
  const sX = Math.sin(sRad);
  const sY = Math.cos(sRad);

  const topEast = R00 * sX + R01 * sY;
  const topNorth = R10 * sX + R11 * sY;

  // sinTilt = الإسقاط الأفقي لظهر الهاتف (-Z): 0 مسطح، 1 قائم. لا يعتمد على اللفّ ولا على دوران الشاشة.
  const sinTilt = Math.hypot(R02, R12);
  const topMag = Math.hypot(topEast, topNorth);

  // الهاتف مسطح تمامًا: المرجع الوحيد هو أعلى واجهة المستخدم
  if (sinTilt < 1e-6) {
    return topMag < 1e-6
      ? normalizeCompassAngle(-alpha + screenAngle)
      : normalizeCompassAngle(Math.atan2(topEast, topNorth) * R2D);
  }

  const backBearing = normalizeCompassAngle(Math.atan2(-R02, -R12) * R2D);
  if (topMag < 1e-6) return backBearing;

  const topBearing = normalizeCompassAngle(Math.atan2(topEast, topNorth) * R2D);

  // بوابة الحافة العلوية: وزن 0 إذا كانت الحافة العلوية تشير للأسفل (الهاتف مائل بعيدًا عن المستخدم).
  const gate = Math.max(0, Math.min(1, R21 / 0.3));
  const w = gate * smoothstep(TILT_SIN_FLAT, TILT_SIN_RAISED, sinTilt);

  // مزج الزاويتين على أقصر مسار: متصل دائمًا ومعدّل التغيّر محدود (لا نقطة تفرد كما في مزج المتجهات)،
  // ويصبح المرجع هو ظهر الهاتف تمامًا عند 35° ميل، فيصير الاتجاه مستقلًا عن لفّ الهاتف.
  let delta = backBearing - topBearing;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return normalizeCompassAngle(topBearing + w * delta);
}

/**
 * تنعيم دائري (Circular Exponential Moving Average) يأخذ أقصر مسار عبر 359° <-> 0°.
 */
export function smoothCompassAngle(
  prev: number | null,
  next: number,
  factor = 0.2,
): number {
  const target = normalizeCompassAngle(next);
  if (prev === null || !Number.isFinite(prev)) return target;
  let diff = target - normalizeCompassAngle(prev);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return normalizeCompassAngle(prev + factor * diff);
}

/**
 * يحسب زاوية CSS متصلة (غير محصورة في [0,360)) لكي لا يدور القرص 359° عكسيًا عند عبور الصفر.
 */
export function continuousRotationAngle(
  prevRendered: number | null,
  targetDeg: number,
): number {
  if (!Number.isFinite(targetDeg)) return prevRendered ?? 0;
  if (prevRendered === null || !Number.isFinite(prevRendered)) return targetDeg;
  let delta = (targetDeg - prevRendered) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return prevRendered + delta;
}

/**
 * يحسب الانحراف المغناطيسي (Magnetic Declination) بالدرجات: موجب شرقًا، سالب غربًا.
 * True Heading = Magnetic Heading + Declination.
 * يتعامل بأمان مع تواريخ خارج نطاق WMM الافتراضي بدل العودة الصامتة إلى 0°.
 */
export function computeMagneticDeclination(
  lat: number,
  lon: number,
  date: Date = new Date(),
): number {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 0;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return 0;
  try {
    const model = geomagnetism.model(date);
    const pt = model.point([lat, lon, 0]);
    if (typeof pt?.decl === 'number' && Number.isFinite(pt.decl)) {
      return pt.decl;
    }
  } catch {
    // في حال تجاوز التاريخ نطاق جدول WMM المضمّن، نستخدم آخر تاريخ مدعوم قريب
    try {
      const clampedYear = Math.min(2029, Math.max(2020, date.getUTCFullYear()));
      const fallbackModel = geomagnetism.model(new Date(Date.UTC(clampedYear, 0, 1)));
      const pt = fallbackModel.point([lat, lon, 0]);
      if (typeof pt?.decl === 'number' && Number.isFinite(pt.decl)) {
        return pt.decl;
      }
    } catch {
      /* ignore */
    }
  }
  return 0;
}
