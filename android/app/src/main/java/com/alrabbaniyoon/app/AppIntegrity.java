package com.alrabbaniyoon.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;
import android.os.Debug;

import java.security.MessageDigest;
import java.util.Locale;

/**
 * إشارات سلامة التطبيق. ليست حماية كاملة: من يفكّ الحزمة ويحذف الفحوصات يتجاوزها.
 * وظيفتها تقصير مهلة الثقة إلى ساعة واحدة عندما تبدو البيئة معدّلة.
 */
public final class AppIntegrity {

    private AppIntegrity() {
    }

    /** هل بُني التطبيق ببصمة توقيع متوقعة؟ (تُحقن من CI عبر EXPECTED_SIGNING_SHA256) */
    public static boolean hasExpectedHash() {
        String expected = BuildConfig.EXPECTED_SIGNING_SHA256;
        return expected != null && !expected.trim().isEmpty();
    }

    /** يقارن توقيع الحزمة الحالي بالبصمة المتوقعة. بلا بصمة مهيّأة يرجع true (الفحص مغلق في هذا البناء). */
    public static boolean signatureMatches(Context context) {
        if (!hasExpectedHash()) return true;
        String expected = BuildConfig.EXPECTED_SIGNING_SHA256.trim();
        try {
            PackageManager pm = context.getPackageManager();
            String pkg = context.getPackageName();
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signing = info == null ? null : info.signingInfo;
                if (signing == null) return false;
                Signature[] sigs = signing.hasMultipleSigners()
                    ? signing.getApkContentsSigners()
                    : signing.getSigningCertificateHistory();
                if (sigs == null || sigs.length == 0) return false;
                return expected.equalsIgnoreCase(sha256(sigs[0].toByteArray()));
            }
            PackageInfo legacy = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
            Signature[] sigs = legacy == null ? null : legacy.signatures;
            if (sigs == null || sigs.length == 0) return false;
            return expected.equalsIgnoreCase(sha256(sigs[0].toByteArray()));
        } catch (Exception e) {
            return false;
        }
    }

    /** سلامة البيئة: لا مصحّح أخطاء متصل، التوقيع مطابق، وليس محاكيًا. */
    public static boolean integrityOk(Context context) {
        try {
            if (Debug.isDebuggerConnected() || Debug.waitingForDebugger()) return false;
            if (!signatureMatches(context)) return false;
            return !isProbablyEmulator();
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isProbablyEmulator() {
        String fingerprint = Build.FINGERPRINT == null ? "" : Build.FINGERPRINT;
        String model = Build.MODEL == null ? "" : Build.MODEL.toLowerCase(Locale.US);
        return fingerprint.startsWith("generic")
            || fingerprint.contains("emulator")
            || model.contains("sdk_gphone")
            || model.contains("emulator");
    }

    private static String sha256(byte[] data) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder out = new StringBuilder(digest.length * 2);
        for (byte b : digest) out.append(String.format(Locale.US, "%02X", b));
        return out.toString();
    }
}
