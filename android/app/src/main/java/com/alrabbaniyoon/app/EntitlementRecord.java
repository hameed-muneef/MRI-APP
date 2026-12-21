package com.alrabbaniyoon.app;

import org.json.JSONObject;

/**
 * سجل الصلاحية كما يُخزَّن مشفّرًا على الجهاز. لا يحتوي رمز الشراء، بل بصمته (tokenHash) فقط،
 * حتى لا يصبح الملف نسخة من إيصال قابل لإعادة الاستخدام.
 */
public final class EntitlementRecord {

    public static final String STATE_NONE = "none";
    public static final String STATE_ACTIVE = "active";
    public static final String STATE_CANCELED = "canceled";
    public static final String STATE_PENDING = "pending";

    public final String state;
    public final String productId;
    public final long checkedAtMs;
    public final String installId;
    public final String tokenHash;
    public final String orderId;
    public final boolean signatureVerified;

    public EntitlementRecord(String state, String productId, long checkedAtMs, String installId,
                             String tokenHash, String orderId, boolean signatureVerified) {
        this.state = state == null ? STATE_NONE : state;
        this.productId = productId == null ? "" : productId;
        this.checkedAtMs = checkedAtMs;
        this.installId = installId == null ? "" : installId;
        this.tokenHash = tokenHash == null ? "" : tokenHash;
        this.orderId = orderId == null ? "" : orderId;
        this.signatureVerified = signatureVerified;
    }

    public JSONObject toJson() {
        JSONObject out = new JSONObject();
        try {
            out.put("state", state);
            out.put("productId", productId);
            out.put("checkedAtMs", checkedAtMs);
            out.put("installId", installId);
            out.put("tokenHash", tokenHash);
            out.put("orderId", orderId);
            out.put("signatureVerified", signatureVerified);
        } catch (Exception ignored) {
            // قيم نصية وأرقام فقط: لا يفشل هذا المسار عمليًا.
        }
        return out;
    }

    public static EntitlementRecord fromJson(JSONObject in) {
        if (in == null) return null;
        return new EntitlementRecord(
            in.optString("state", STATE_NONE),
            in.optString("productId", ""),
            in.optLong("checkedAtMs", 0L),
            in.optString("installId", ""),
            in.optString("tokenHash", ""),
            in.optString("orderId", ""),
            in.optBoolean("signatureVerified", false));
    }
}
