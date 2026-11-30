package com.alrabbaniyoon.app;

import android.app.Activity;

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

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * غلاف Google Play Billing. لا يعيد رمز الشراء إلى الواجهة أبدًا، ولا يخزّن أي بيانات دفع.
 * كل ما تعرفه الواجهة: الخطط وأسعارها، ونتيجة العملية، وحالة الاشتراك.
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

    private static QueryProductDetailsParams productParams(String productId) {
        return QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(BillingClient.ProductType.SUBS)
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
                        phase.getRecurrenceMode()));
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

    /** خطة أساسية واحدة لكل معرّف، مع سعرها وهل فيها تجربة. */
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
                plan.put("hasTrial", chosen.hasTrial());
                plans.put(plan);
            }
        }
        return plans;
    }

    private static String offerTokenFor(ProductDetails details, String basePlanId) {
        List<OfferChoice.Offer> group = new ArrayList<>();
        for (OfferChoice.Offer offer : offersOf(details)) {
            if (offer.basePlanId.equals(basePlanId)) group.add(offer);
        }
        OfferChoice.Offer chosen = OfferChoice.pick(group);
        return chosen == null || chosen.offerToken.isEmpty() ? null : chosen.offerToken;
    }

    /** يرسل حالة الاشتراك فقط. رمز الشراء يبقى على الجهاز ولا يعبر إلى الواجهة. */
    private static JSArray purchasesJson(List<Purchase> purchases) {
        JSArray out = new JSArray();
        if (purchases == null) return out;
        for (Purchase purchase : purchases) {
            JSObject item = new JSObject();
            List<String> products = purchase.getProducts();
            item.put("productId", products.isEmpty() ? "" : products.get(0));
            item.put("purchaseState", purchase.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "purchased");
            item.put("autoRenewing", purchase.isAutoRenewing());
            item.put("acknowledged", purchase.isAcknowledged());
            item.put("purchaseTimeMs", purchase.getPurchaseTime());
            out.put(item);
        }
        return out;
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
        if (productId == null || productId.isEmpty()) {
            call.reject("missing_product");
            return;
        }
        withClient(call, billing -> billing.queryProductDetailsAsync(productParams(productId), (result, products) -> {
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                call.reject("product_unavailable");
                return;
            }
            JSObject out = new JSObject();
            out.put("plans", plansJson(products));
            call.resolve(out);
        }));
    }

    @PluginMethod
    public void purchase(final PluginCall call) {
        final String productId = call.getString("productId");
        final String basePlanId = call.getString("basePlanId");
        final Activity activity = getActivity();
        if (productId == null || basePlanId == null) {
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
        withClient(call, billing -> billing.queryProductDetailsAsync(productParams(productId), (result, products) -> {
            ProductDetails details = products == null || products.isEmpty() ? null : products.get(0);
            String token = details == null ? null : offerTokenFor(details, basePlanId);
            if (token == null) {
                resolveOutcome(call, "unavailable");
                return;
            }
            BillingFlowParams flow = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                    BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .setOfferToken(token)
                        .build()))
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
        withClient(call, billing -> billing.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
            (result, purchases) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("query_failed");
                    return;
                }
                acknowledge(purchases);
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
            // الاشتراك موجود بالفعل: نقرأ الحالة الحقيقية بدل تخمينها.
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                (queryResult, owned) -> {
                    acknowledge(owned);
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
