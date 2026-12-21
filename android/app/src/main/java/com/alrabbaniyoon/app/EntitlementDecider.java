package com.alrabbaniyoon.app;

/**
 * قرار الوصول إلى الصلاحية المدفوعة. دالة نقية بلا أي اعتماد على Android، حتى تُختبر بـJUnit
 * على الحاسوب. كل شك يعني «مجاني»: لا يوجد مسار يُرجع premium بلا توقيع متحقق وسجل سليم.
 */
public final class EntitlementDecider {

    /** مهلة العمل بلا اتصال بعد آخر تحقق ناجح من Play (14 يومًا ليناسب طبيعة التطبيق الأوفلاين). */
    public static final long OFFLINE_GRACE_MS = 14L * 24L * 60L * 60L * 1000L;
    /** مهلة أقصر عندما تكون إشارات سلامة التطبيق سيئة (مصحّح أخطاء، توقيع غير مطابق، محاكي). */
    public static final long TAMPER_GRACE_MS = 60L * 60L * 1000L;

    public static final class Decision {
        public final boolean premium;
        public final String reason;

        public Decision(boolean premium, String reason) {
            this.premium = premium;
            this.reason = reason;
        }
    }

    private EntitlementDecider() {
    }

    public static Decision decide(EntitlementRecord record, String currentInstallId, long nowMs,
                                 boolean tampered, boolean integrityOk) {
        if (tampered) return new Decision(false, "tampered");
        if (record == null) return new Decision(false, "no_record");
        if (!record.signatureVerified) return new Decision(false, "unsigned");
        if (record.installId.isEmpty() || !record.installId.equals(currentInstallId == null ? "" : currentInstallId)) {
            return new Decision(false, "other_install");
        }
        boolean paid = EntitlementRecord.STATE_ACTIVE.equals(record.state)
            || EntitlementRecord.STATE_CANCELED.equals(record.state);
        if (!paid) return new Decision(false, "state_" + record.state);
        if (record.checkedAtMs <= 0L) return new Decision(false, "no_check");
        long age = nowMs - record.checkedAtMs;
        if (age < 0L) return new Decision(false, "clock");
        long grace = integrityOk ? OFFLINE_GRACE_MS : TAMPER_GRACE_MS;
        if (age > grace) return new Decision(false, "stale");
        return new Decision(true, "ok");
    }
}
