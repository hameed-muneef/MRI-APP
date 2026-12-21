package com.alrabbaniyoon.app;

import android.app.Activity;
import android.content.Context;
import android.util.Base64;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * غلاف Google Play Billing. لا يعيد رمز الشراء إلى الواجهة أبدًا، ولا يخزّن أي بيانات دفع.
 * كل ما تعرفه الواجهة: الخطط وأسعارها، ونتيجة العملية، وحالة الاشتراك، وبصمة الرمز (لا الرمز).
 * بعد كل تحقق ناجح يخزّن القرار في EntitlementStore المشفّر؛ الواجهة تقرأ القرار ولا تكتبه.
 */
@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin {

    private BillingClient client;
    private PluginCall purchaseCall;

    private final PurchasesUpdatedListener purchasesUpdated = (result, purchases) -> onPurchasesUpdated(result, purchases);

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(purchasesUpdated)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    @Override
    protected void handleOnDestroy() {
        if (client != null) {
            client.endConnection();
            client = null;
        }
        super.handleOnDestroy();
    }

    private interface Action {
        void run(BillingClient billing);
    }

    /** يضمن اتصال Play قبل أي عملية. */
    private void withClient(final PluginCall call, final Action action) {
        final BillingClient billing = client;
        if (billing == null) {
            call.reject("billing_unavailable");
            return;
        }
        if (billing.isReady()) {
            action.run(billing);
            return;
        }
        billing.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    action.run(billing);
                } else {
                    call.reject("billing_unavailable");
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // لا شيء: المحاولة القادمة تعيد الاتصال.
            }
        });
    }

    private static QueryProductDetailsParams productParams(String productId, String productType) {
        return QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(productType)
                    .build()))
            .build();
    }

    private static List<OfferChoice.Offer> offersOf(ProductDetails details) {
        List<OfferChoice.Offer> offers = new ArrayList<>();
        List<ProductDetails.SubscriptionOfferDetails> list = details.getSubscriptionOfferDetails();
        if (list == null) return offers;
        for (ProductDetails.SubscriptionOfferDetails detail : list) {
            List<OfferChoice.Phase> phases = new ArrayList<>();
            if (detail.getPricingPhases() != null && detail.getPricingPhases().getPricingPhaseList() != null) {
                for (ProductDetails.PricingPhase phase : detail.getPricingPhases().getPricingPhaseList()) {
                    phases.add(new OfferChoice.Phase(
                        phase.getPriceAmountMicros(),
                        phase.getFormattedPrice(),
                        phase.getRecurrenceMode(),
                        phase.getBillingPeriod(),
                        phase.getPriceCurrencyCode()));
                }
            }
            offers.add(new OfferChoice.Offer(
                detail.getBasePlanId(),
                detail.getOfferId(),
                detail.getOfferToken(),
                phases));
        }
        return offers;
    }

    /** خطة أساسية واحدة لكل معرّف، مع سعرها وفترتها ومدّة التجربة كما في Google Play Console. */
    private static JSArray plansJson(List<ProductDetails> products) {
        JSArray plans = new JSArray();
        if (products == null) return plans;
        for (ProductDetails details : products) {
            Map<String, List<OfferChoice.Offer>> byPlan = new LinkedHashMap<>();
            for (OfferChoice.Offer offer : offersOf(details)) {
                List<OfferChoice.Offer> group = byPlan.get(offer.basePlanId);
                if (group == null) {
                    group = new ArrayList<>();
                    byPlan.put(offer.basePlanId, group);
                }
                group.add(offer);
            }
            for (Map.Entry<String, List<OfferChoice.Offer>> entry : byPlan.entrySet()) {
                OfferChoice.Offer chosen = OfferChoice.pick(entry.getValue());
                if (chosen == null) continue;
                JSObject plan = new JSObject();
                plan.put("basePlanId", entry.getKey());
                plan.put("price", chosen.price());
                plan.put("priceMicros", chosen.priceMicros());
                plan.put("currencyCode", chosen.currencyCode());
                plan.put("billingPeriod", chosen.billingPeriod());
                plan.put("hasTrial", chosen.hasTrial());
                plan.put("trialPeriod", chosen.trialPeriod());
                plans.put(plan);
            }
        }
        return plans;
    }

    private static ProductDetails.OneTimePurchaseOfferDetails primaryOneTimeOffer(ProductDetails details) {
        if (details == null) return null;
        List<ProductDetails.OneTimePurchaseOfferDetails> list = details.getOneTimePurchaseOfferDetailsList();
        if (list != null) {
            for (ProductDetails.OneTimePurchaseOfferDetails offer : list) {
                if (offer != null && offer.getFormattedPrice() != null && !offer.getFormattedPrice().isEmpty()) {
                    return offer;
                }
            }
        }
        return details.getOneTimePurchaseOfferDetails();
    }

    private static void appendLifetimePlans(JSArray plans, List<ProductDetails> inappProducts) {
        if (inappProducts == null) return;
        for (ProductDetails details : inappProducts) {
            ProductDetails.OneTimePurchaseOfferDetails offer = primaryOneTimeOffer(details);
            if (offer == null) continue;
            String formatted = offer.getFormattedPrice();
            if (formatted == null || formatted.isEmpty()) continue;
            JSObject plan = new JSObject();
            plan.put("basePlanId", "lifetime");
            plan.put("price", formatted);
            plan.put("priceMicros", offer.getPriceAmountMicros());
            plan.put("currencyCode", offer.getPriceCurrencyCode() == null ? "" : offer.getPriceCurrencyCode());
            plan.put("billingPeriod", "");
            plan.put("hasTrial", false);
            plan.put("trialPeriod", "");
            plans.put(plan);
            break;
        }
    }

    private static String offerTokenFor(ProductDetails details, String basePlanId) {
        List<OfferChoice.Offer> group = new ArrayList<>();
        for (OfferChoice.Offer offer : offersOf(details)) {
            if (offer.basePlanId.equals(basePlanId)) group.add(offer);
        }
        OfferChoice.Offer chosen = OfferChoice.pick(group);
        return chosen == null || chosen.offerToken.isEmpty() ? null : chosen.offerToken;
    }

    private static boolean isLifetimeProduct(Purchase purchase) {
        if (purchase == null) return false;
        for (String id : purchase.getProducts()) {
            if (id != null && id.contains("lifetime")) return true;
        }
        return false;
    }

    /** يرسل حالة الاشتراك فقط. رمز الشراء يبقى على الجهاز ولا يعبر إلى الواجهة (تُرسل بصمته). */
    private JSArray purchasesJson(List<Purchase> purchases) {
        JSArray out = new JSArray();
        if (purchases == null) return out;
        for (Purchase purchase : purchases) {
            JSObject item = new JSObject();
            List<String> products = purchase.getProducts();
            String firstId = products.isEmpty() ? "" : products.get(0);
            boolean lifetime = isLifetimeProduct(purchase);
            item.put("productId", firstId);
            item.put("productType", lifetime ? "inapp" : "subs");
            item.put("purchaseState", purchase.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "purchased");
            item.put("autoRenewing", lifetime || purchase.isAutoRenewing());
            item.put("acknowledged", purchase.isAcknowledged());
            item.put("purchaseTimeMs", purchase.getPurchaseTime());
            item.put("signatureVerified", isTrusted(getContext(), purchase));
            item.put("tokenHash", shortHash(purchase.getPurchaseToken()));
            item.put("orderId", purchase.getOrderId() == null ? "" : purchase.getOrderId());
            out.put(item);
        }
        return out;
    }

    /**
     * مفتاح Play العام يُحقن وقت البناء (resValue play_license_key). غيابه يعني بناءً بلا تحقق توقيع،
     * وهذا مسجَّل في القرار (configured.playKey) ولا يُخفي نفسه.
     */
    static boolean hasLicenseKey(Context context) {
        try {
            int id = context.getResources().getIdentifier("play_license_key", "string", context.getPackageName());
            if (id == 0) return false;
            String key = context.getString(id);
            return key != null && !key.trim().isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    /** تحقق محلي من توقيع الشراء بمفتاح Play. صحيح فقط عند وجود المفتاح ومطابقة التوقيع. */
    private static boolean verifySignature(Context context, String signedData, String signature) {
        if (!hasLicenseKey(context) || signedData == null || signature == null || signature.isEmpty()) return false;
        try {
            int id = context.getResources().getIdentifier("play_license_key", "string", context.getPackageName());
            String key = context.getString(id).replaceAll("\\s+", "");
            byte[] decoded = Base64.decode(key, Base64.DEFAULT);
            PublicKey publicKey = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(decoded));
            java.security.Signature verifier = java.security.Signature.getInstance("SHA1withRSA");
            verifier.initVerify(publicKey);
            verifier.update(signedData.getBytes(StandardCharsets.UTF_8));
            return verifier.verify(Base64.decode(signature, Base64.DEFAULT));
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * هل يُعتمد الشراء؟ التوقيع إن كان المفتاح مهيّأً، أو ملكية Play وحدها إن لم يُهيَّأ المفتاح
     * (حتى لا يُسقط بناءٌ بلا سرّ كل المشتركين). الحالة تُعلن في configured.playKey.
     */
    private static boolean isTrusted(Context context, Purchase purchase) {
        if (purchase == null) return false;
        if (verifySignature(context, purchase.getOriginalJson(), purchase.getSignature())) return true;
        return !hasLicenseKey(context);
    }

    private static String shortHash(String value) {
        if (value == null || value.isEmpty()) return "";
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder();
            for (int i = 0; i < 8 && i < digest.length; i++) out.append(String.format(Locale.US, "%02x", digest[i]));
            return out.toString();
        } catch (Exception e) {
            return "";
        }
    }

    /** يخزّن قرار الصلاحية بعد تحقق Play. الواجهة لا تكتب هذا السجل ولا تستطيع تعديله. */
    private void persist(List<Purchase> purchases) {
        Context context = getContext();
        if (context == null) return;
        String installId = EntitlementStore.installId(context);
        long now = System.currentTimeMillis();
        Purchase chosen = null;
        if (purchases != null) {
            for (Purchase purchase : purchases) {
                if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                if (isTrusted(context, purchase)) {
                    chosen = purchase;
                    break;
                }
            }
        }
        if (chosen != null) {
            List<String> products = chosen.getProducts();
            boolean lifetime = isLifetimeProduct(chosen);
            EntitlementStore.save(context, new EntitlementRecord(
                (lifetime || chosen.isAutoRenewing()) ? EntitlementRecord.STATE_ACTIVE : EntitlementRecord.STATE_CANCELED,
                products.isEmpty() ? "" : products.get(0),
                now,
                installId,
                shortHash(chosen.getPurchaseToken()),
                chosen.getOrderId() == null ? "" : chosen.getOrderId(),
                true));
            return;
        }
        boolean pending = false;
        if (purchases != null) {
            for (Purchase purchase : purchases) {
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
            }
        }
        EntitlementStore.save(context, new EntitlementRecord(
            pending ? EntitlementRecord.STATE_PENDING : EntitlementRecord.STATE_NONE,
            "", now, installId, "", "", false));
    }

    /** يؤكد أي شراء مكتمل لم يُؤكَّد بعد، وإلا رُفض تلقائيًا بعد ثلاثة أيام. */
    private void acknowledge(List<Purchase> purchases) {
        if (purchases == null || client == null) return;
        for (Purchase purchase : purchases) {
            if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED || purchase.isAcknowledged()) continue;
            AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.getPurchaseToken())
                .build();
            client.acknowledgePurchase(params, result -> {
                // أفضل جهد: المحاولة القادمة تعيد الإرسال.
            });
        }
    }

    private interface PurchasesCallback {
        void onComplete(boolean ok, List<Purchase> all);
    }

    /** يقرأ اشتراكات SUBS ومشتريات INAPP (مدى الحياة) معًا في استعلام واحد منسّق. */
    private void queryAllOwnedPurchases(BillingClient billing, PurchasesCallback cb) {
        billing.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
            (subsResult, subsList) -> {
                boolean subsOk = subsResult.getResponseCode() == BillingClient.BillingResponseCode.OK;
                final List<Purchase> combined = new ArrayList<>();
                if (subsOk && subsList != null) combined.addAll(subsList);
                billing.queryPurchasesAsync(
                    QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                    (inappResult, inappList) -> {
                        boolean inappOk = inappResult.getResponseCode() == BillingClient.BillingResponseCode.OK;
                        if (inappOk && inappList != null) combined.addAll(inappList);
                        cb.onComplete(subsOk || inappOk, combined);
                    });
            });
    }

    private static String outcomeFor(int code) {
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) return "canceled";
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) return "purchased";
        if (code == BillingClient.BillingResponseCode.BILLING_UNAVAILABLE
            || code == BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE
            || code == BillingClient.BillingResponseCode.SERVICE_DISCONNECTED) {
            return "unavailable";
        }
        return "error";
    }

    private static void resolveOutcome(PluginCall call, String outcome) {
        JSObject out = new JSObject();
        out.put("outcome", outcome);
        call.resolve(out);
    }

    @PluginMethod
    public void getPlans(final PluginCall call) {
        final String productId = call.getString("productId");
        final String lifetimeProductId = call.getString("lifetimeProductId");
        if (productId == null || productId.isEmpty()) {
            call.reject("missing_product");
            return;
        }
        withClient(call, billing -> billing.queryProductDetailsAsync(
            productParams(productId, BillingClient.ProductType.SUBS),
            (result, queryResult) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("product_unavailable");
                    return;
                }
                List<ProductDetails> products = queryResult == null ? null : queryResult.getProductDetailsList();
                final JSArray plans = plansJson(products);
                if (lifetimeProductId == null || lifetimeProductId.isEmpty()) {
                    JSObject out = new JSObject();
                    out.put("plans", plans);
                    call.resolve(out);
                    return;
                }
                billing.queryProductDetailsAsync(
                    productParams(lifetimeProductId, BillingClient.ProductType.INAPP),
                    (inappResult, inappQueryResult) -> {
                        if (inappResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                            List<ProductDetails> inappProducts = inappQueryResult == null ? null : inappQueryResult.getProductDetailsList();
                            appendLifetimePlans(plans, inappProducts);
                        }
                        JSObject out = new JSObject();
                        out.put("plans", plans);
                        call.resolve(out);
                    });
            }));
    }

    @PluginMethod
    public void purchase(final PluginCall call) {
        final String productId = call.getString("productId");
        final String basePlanId = call.getString("basePlanId");
        final String productTypeArg = call.getString("productType");
        final Activity activity = getActivity();
        if (productId == null || productId.isEmpty() || basePlanId == null || basePlanId.isEmpty()) {
            call.reject("missing_params");
            return;
        }
        if (activity == null) {
            resolveOutcome(call, "unavailable");
            return;
        }
        if (purchaseCall != null) {
            call.reject("purchase_in_progress");
            return;
        }
        final boolean isInapp = "inapp".equals(productTypeArg) || "lifetime".equals(basePlanId);
        final String playType = isInapp ? BillingClient.ProductType.INAPP : BillingClient.ProductType.SUBS;
        withClient(call, billing -> billing.queryProductDetailsAsync(productParams(productId, playType), (result, queryResult) -> {
            List<ProductDetails> products = queryResult == null ? null : queryResult.getProductDetailsList();
            ProductDetails details = products == null || products.isEmpty() ? null : products.get(0);
            if (details == null) {
                resolveOutcome(call, "unavailable");
                return;
            }
            BillingFlowParams.ProductDetailsParams.Builder itemBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(details);
            if (!isInapp) {
                String token = offerTokenFor(details, basePlanId);
                if (token == null) {
                    resolveOutcome(call, "unavailable");
                    return;
                }
                itemBuilder.setOfferToken(token);
            } else {
                ProductDetails.OneTimePurchaseOfferDetails inappOffer = primaryOneTimeOffer(details);
                String inappToken = inappOffer == null ? null : inappOffer.getOfferToken();
                if (inappToken != null && !inappToken.isEmpty()) {
                    itemBuilder.setOfferToken(inappToken);
                }
            }
            BillingFlowParams flow = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(itemBuilder.build()))
                .build();
            purchaseCall = call;
            BillingResult launched = billing.launchBillingFlow(activity, flow);
            if (launched.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                purchaseCall = null;
                resolveOutcome(call, outcomeFor(launched.getResponseCode()));
            }
        }));
    }

    @PluginMethod
    public void queryPurchases(final PluginCall call) {
        withClient(call, billing -> queryAllOwnedPurchases(billing, (ok, purchases) -> {
            if (!ok) {
                call.reject("query_failed");
                return;
            }
            acknowledge(purchases);
            persist(purchases);
            JSObject out = new JSObject();
            out.put("purchases", purchasesJson(purchases));
            call.resolve(out);
        }));
    }

    private void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        final PluginCall call = purchaseCall;
        purchaseCall = null;
        if (call == null) return;
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
            acknowledge(purchases);
            persist(purchases);
            boolean pending = false;
            for (Purchase purchase : purchases) {
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
            }
            JSObject out = new JSObject();
            out.put("outcome", pending ? "pending" : "purchased");
            if (!pending) out.put("purchases", purchasesJson(purchases));
            call.resolve(out);
            return;
        }
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED && client != null) {
            // الاشتراك أو الشراء مدى الحياة موجود بالفعل: نقرأ الحالة الحقيقية بدل تخمينها.
            queryAllOwnedPurchases(client, (ok, owned) -> {
                acknowledge(owned);
                persist(owned);
                JSObject out = new JSObject();
                out.put("outcome", "purchased");
                out.put("purchases", purchasesJson(owned));
                call.resolve(out);
            });
            return;
        }
        resolveOutcome(call, outcomeFor(code));
    }
}
