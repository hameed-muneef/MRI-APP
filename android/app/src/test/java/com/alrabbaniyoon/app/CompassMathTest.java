package com.alrabbaniyoon.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/**
 * اختبار خوارزمية اتجاه البوصلة في {@link CompassMath} على مصفوفات دوران مبنية هندسيًا،
 * بلا مستشعر ولا Robolectric: الأرض (شرق، شمال، أعلى) والجهاز (X يمين الشاشة، Y أعلى الشاشة،
 * Z خارج الشاشة). الهدف: الاتجاه يجب أن يساوي yaw الفعلي للهاتف في كل الأوضاع المرفوعة.
 */
public class CompassMathTest {

    private static final double TOL = 0.05;

    /** دوران حول الرأسي بالساعة (yaw)، ثم رفع الحافة العلوية (pitchUp)، ثم لفّ حول محور الشاشة (roll). */
    private static double[][] pose(double yawDeg, double pitchUpDeg, double rollDeg) {
        return mul(mul(rz(-Math.toRadians(yawDeg)), rx(Math.toRadians(pitchUpDeg))), rz(Math.toRadians(rollDeg)));
    }

    private static float[] flat(double[][] m) {
        float[] out = new float[9];
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                out[i * 3 + j] = (float) m[i][j];
            }
        }
        return out;
    }

    private static double[][] mul(double[][] a, double[][] b) {
        double[][] out = new double[3][3];
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
            }
        }
        return out;
    }

    private static double[][] rx(double t) {
        return new double[][]{
                {1, 0, 0},
                {0, Math.cos(t), -Math.sin(t)},
                {0, Math.sin(t), Math.cos(t)},
        };
    }

    private static double[][] rz(double t) {
        return new double[][]{
                {Math.cos(t), -Math.sin(t), 0},
                {Math.sin(t), Math.cos(t), 0},
                {0, 0, 1},
        };
    }

    /** أقصر فرق زاوي بين اتجاهين، في [0,180]. */
    private static double diff(double a, double b) {
        double d = ((a - b) % 360.0 + 540.0) % 360.0 - 180.0;
        return Math.abs(d);
    }

    @Test
    public void flatPhoneFollowsTopEdge() {
        for (int yaw = 0; yaw < 360; yaw += 15) {
            double h = CompassMath.magneticHeadingDegrees(flat(pose(yaw, 0, 0)), 0);
            assertEquals("flat yaw=" + yaw, yaw, h, TOL);
        }
    }

    @Test
    public void uprightPhoneFollowsBackOfThePhone() {
        for (int yaw = 0; yaw < 360; yaw += 15) {
            for (double pitch : new double[]{45, 60, 75, 90}) {
                double h = CompassMath.magneticHeadingDegrees(flat(pose(yaw, pitch, 0)), 0);
                assertEquals("yaw=" + yaw + " pitch=" + pitch, yaw, h, TOL);
            }
        }
    }

    /** العطل الذي كان: عند ميل 30-45° كان لفّ الهاتف حول محوره يحرّك القراءة 20-40°. */
    @Test
    public void twistingThePhoneWhileRaisedDoesNotChangeTheHeading() {
        for (double pitch : new double[]{35, 45, 60, 75, 90}) {
            for (int screen : new int[]{0, 90, 180, 270}) {
                double ref = CompassMath.magneticHeadingDegrees(flat(pose(136.137, pitch, 0)), screen);
                for (double roll : new double[]{-45, -30, -15, 15, 30, 45}) {
                    double h = CompassMath.magneticHeadingDegrees(flat(pose(136.137, pitch, roll)), screen);
                    assertEquals("pitch=" + pitch + " roll=" + roll + " screen=" + screen, 0.0, diff(h, ref), 0.01);
                }
            }
        }
    }

    @Test
    public void thirtyDegreesTiltWithRollStaysWithinSixDegrees() {
        for (double roll : new double[]{-40, 40}) {
            double h = CompassMath.magneticHeadingDegrees(flat(pose(136.137, 30, roll)), 0);
            assertEquals("roll=" + roll, 0.0, diff(h, 136.137), 6.0);
        }
    }

    @Test
    public void landscapeScreenRotationIsCompensated() {
        // الهاتف مسطح ورأسه شمالًا، والشاشة في الوضع الأفقي: أعلى الواجهة هو محور X (شرق) = 90°.
        assertEquals(90.0, CompassMath.magneticHeadingDegrees(flat(pose(0, 0, 0)), 90), TOL);
        assertEquals(270.0, CompassMath.magneticHeadingDegrees(flat(pose(0, 0, 0)), 270), TOL);
        assertEquals(180.0, CompassMath.magneticHeadingDegrees(flat(pose(0, 0, 0)), 180), TOL);
    }

    @Test
    public void declinationIsAddedForTrueHeading() {
        float[] m = flat(pose(200, 60, 0));
        double magnetic = CompassMath.magneticHeadingDegrees(m, 0);
        double declination = 4.5; // القاهرة، شرقًا موجب
        double expected = (magnetic + declination) % 360.0;
        assertEquals(expected, CompassMath.trueHeadingDegrees(m, 0, declination), 1e-9);
    }

    @Test
    public void smoothstepIsMonotonicAndClamped() {
        assertEquals(0.0, CompassMath.smoothstep(0.2, 0.6, 0.1), 1e-12);
        assertEquals(1.0, CompassMath.smoothstep(0.2, 0.6, 0.9), 1e-12);
        double prev = -1;
        for (double v = 0.0; v <= 1.0; v += 0.01) {
            double s = CompassMath.smoothstep(0.2, 0.6, v);
            org.junit.Assert.assertTrue("monotonic at " + v, s >= prev - 1e-12);
            prev = s;
        }
    }
}
