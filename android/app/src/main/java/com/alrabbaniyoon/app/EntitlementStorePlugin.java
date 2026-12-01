package com.alrabbaniyoon.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * واجهة القراءة فقط للصلاحية. الواجهة (JS) لا تستطيع كتابة الاستحقاق: تكتبه الطبقة الأصلية بعد
 * تحقق Play فقط، وتقرأ هنا قرارًا جاهزًا لا يمكن تعديله من الصفحة.
 */
@CapacitorPlugin(name = "EntitlementStore")
public class EntitlementStorePlugin extends Plugin {

    @PluginMethod
    public void read(final PluginCall call) {
        EntitlementStore.Loaded loaded = EntitlementStore.load(getContext());
        boolean integrityOk = AppIntegrity.integrityOk(getContext());
        String installId = EntitlementStore.installId(getContext());
        EntitlementDecider.Decision decision = EntitlementDecider.decide(
            loaded.record, installId, System.currentTimeMillis(), loaded.tampered, integrityOk);

        JSObject out = new JSObject();
        JSObject payload = new JSObject();
        payload.put("premium", decision.premium);
        payload.put("reason", decision.reason);
        payload.put("state", loaded.record == null ? EntitlementRecord.STATE_NONE : loaded.record.state);
        payload.put("productId", loaded.record == null ? "" : loaded.record.productId);
        payload.put("checkedAt", loaded.record == null ? 0L : loaded.record.checkedAtMs);
        payload.put("signatureVerified", loaded.record != null && loaded.record.signatureVerified);
        payload.put("tampered", loaded.tampered);
        payload.put("integrityOk", integrityOk);
        out.put("decision", payload);

        JSObject configured = new JSObject();
        configured.put("playKey", PlayBillingPlugin.hasLicenseKey(getContext()));
        configured.put("apkHash", AppIntegrity.hasExpectedHash());
        out.put("configured", configured);

        call.resolve(out);
    }

    @PluginMethod
    public void clear(final PluginCall call) {
        EntitlementStore.clear(getContext());
        call.resolve();
    }
}
