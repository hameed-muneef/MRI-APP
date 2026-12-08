package com.alrabbaniyoon.app;

/**
 * حساب اتجاه الجهاز من مصفوفة الدوران.
 *
 * نفس الخوارزمية الموجودة في src/lib/compass-math.ts بالحرف، ومفصولة هنا لكي تُختبر بلا مستشعر
 * (android/app/src/test/java/com/alrabbaniyoon/app/CompassMathTest.java).
 *
 * محور التصويب ينتقل بسلاسة من الحافة العلوية للشاشة (+Y بعد تعويض دوران الشاشة) والهاتف مسطح،
 * إلى ظهر الهاتف (-Z) والهاتف مرفوع: عند 12° ميل أو أقل المرجع هو الحافة العلوية تمامًا، وعند 35°
 * أو أكثر المرجع هو الظهر تمامًا، وبينهما مزج زاويتين على أقصر مسار. لذلك لا يتغيّر الاتجاه عند
 * لفّ الهاتف حول محوره بعد رفعه، ولا عند تدوير الشاشة، ولا توجد قفزة عند أي عتبة.
 */
public final class CompassMath {

    /** جيب الميل الذي عنده يكون المرجع هو الحافة العلوية تمامًا (12°). */
    private static final double TILT_SIN_FLAT = Math.sin(Math.toRadians(12.0));
    /** جيب الميل الذي عنده يكون المرجع هو ظهر الهاتف تمامًا (35°). */
    private static final double TILT_SIN_RAISED = Math.sin(Math.toRadians(35.0));

    private CompassMath() {
    }

    /**
     * @param m مصفوفة الدوران 3x3 بالترتيب الصفي: m[0..2] مركبات محور الجهاز X (شرق، شمال، أعلى)،
     *          m[3..5] للمحور Y، m[6..8] للمحور Z. أي الناتج من SensorManager.getRotationMatrixFromVector.
     * @param screenRotationDeg دوران الشاشة: 0 أو 90 أو 180 أو 270.
     * @return الاتجاه المغناطيسي بالساعة من الشمال المغناطيسي، في [0,360).
     */
    public static double magneticHeadingDegrees(float[] m, int screenRotationDeg) {
        if (m == null || m.length < 9) return 0.0;

        final double xe = m[0], ye = m[1], ze = m[2];
        final double xn = m[3], yn = m[4], zn = m[5];
        final double yu = m[7];

        final double rotDeg = ((screenRotationDeg % 360) + 360) % 360;
        final double sX = Math.sin(Math.toRadians(rotDeg));
        final double sY = Math.cos(Math.toRadians(rotDeg));

        // أعلى واجهة المستخدم: الحافة العلوية للشاشة بعد تعويض دوران العرض.
        final double topEast = xe * sX + ye * sY;
        final double topNorth = xn * sX + yn * sY;
        final double topMag = Math.hypot(topEast, topNorth);

        // إسقاط ظهر الهاتف (-Z) على المستوى الأفقي: طوله sin(الميل)، والهاتف مسطح تمامًا طوله صفر.
        final double sinTilt = Math.hypot(ze, zn);

        if (sinTilt < 1e-6) {
            if (topMag < 1e-6) return normalize(-Math.toDegrees(Math.atan2(ye, yn)));
            return normalize(Math.toDegrees(Math.atan2(topEast, topNorth)));
        }

        final double backBearing = normalize(Math.toDegrees(Math.atan2(-ze, -zn)));
        if (topMag < 1e-6) return backBearing;

        final double topBearing = normalize(Math.toDegrees(Math.atan2(topEast, topNorth)));

        // بوابة الحافة العلوية: وزن 0 إذا كانت الحافة العلوية تشير للأسفل (الهاتف مائل بعيدًا عن المستخدم).
        final double gate = clamp01(yu / 0.3);
        final double w = gate * smoothstep(TILT_SIN_FLAT, TILT_SIN_RAISED, sinTilt);

        double delta = backBearing - topBearing;
        if (delta > 180.0) delta -= 360.0;
        if (delta < -180.0) delta += 360.0;
        return normalize(topBearing + w * delta);
    }

    /**
     * @param declinationDeg الانحراف المغناطيسي بالدرجات (موجب شرقًا).
     * @return الاتجاه الحقيقي (من الشمال الجغرافي) في [0,360).
     */
    public static double trueHeadingDegrees(float[] m, int screenRotationDeg, double declinationDeg) {
        return normalize(magneticHeadingDegrees(m, screenRotationDeg) + declinationDeg);
    }

    /** انتقال ناعم (C1) بين 0 و1 داخل [lo, hi]. */
    static double smoothstep(double lo, double hi, double value) {
        if (!(hi > lo)) return value >= hi ? 1.0 : 0.0;
        double t = (value - lo) / (hi - lo);
        if (t < 0.0) t = 0.0;
        else if (t > 1.0) t = 1.0;
        return t * t * (3.0 - 2.0 * t);
    }

    private static double clamp01(double v) {
        if (v < 0.0) return 0.0;
        if (v > 1.0) return 1.0;
        return v;
    }

    private static double normalize(double deg) {
        double r = deg % 360.0;
        if (r < 0.0) r += 360.0;
        return r;
    }
}
