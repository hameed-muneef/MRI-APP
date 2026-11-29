// دوال نقية لحساب اتجاه البوصلة من قراءات DeviceOrientation (alpha/beta/gamma بالدرجات).

export function normalizeCompassAngle(deg: number): number {
  let r = deg % 360;
  if (r < 0) r += 360;
  return r;
}

/**
 * اتجاه الهاتف بالساعة من الشمال (0 شمال، 90 شرق) من زوايا DeviceOrientation.
 * مسطحًا: اتجاه حافة الهاتف العلوية. قائمًا: اتجاه ظهر الهاتف (كما في مواصفة W3C).
 * alpha يزيد عكس عقارب الساعة، لذا الهاتف المسطح عند alpha=90 يشير إلى الغرب (270).
 */
export function headingFromOrientation(alpha: number, beta: number, gamma: number): number {
  const d2r = Math.PI / 180;
  const a = alpha * d2r;
  const b = beta * d2r;
  const g = gamma * d2r;
  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);
  // محور الشاشة (z) في إحداثيات الأرض (شرق، شمال، أعلى)
  const R02 = cA * sG + sA * sB * cG;
  const R12 = sA * sG - cA * sB * cG;
  const R22 = cB * cG;
  // محور الحافة العلوية (y)
  const R01 = -sA * cB;
  const R11 = cA * cB;
  const flat = Math.abs(R22) > 0.7;
  const east = flat ? R01 : -R02;
  const north = flat ? R11 : -R12;
  return normalizeCompassAngle((Math.atan2(east, north) * 180) / Math.PI);
}
