package com.alrabbaniyoon.app;

import java.util.List;

/**
 * اختيار العرض المناسب لخطة أساسية من بيانات Play.
 * لا يعتمد على مكتبة Play نفسها حتى يُختبر في JUnit عادي.
 */
public final class OfferChoice {

    /** مرحلة سعر واحدة كما تُقرأ من Play. recurrenceMode: 1 متجدد دائمًا، 2 متجدد لعدد مرات، 3 مرة واحدة. */
    public static final class Phase {
        public final long priceMicros;
        public final String formattedPrice;
        public final int recurrenceMode;
        public final String billingPeriod;
        public final String currencyCode;

        public Phase(long priceMicros, String formattedPrice, int recurrenceMode) {
            this(priceMicros, formattedPrice, recurrenceMode, "", "");
        }

        public Phase(long priceMicros, String formattedPrice, int recurrenceMode, String billingPeriod, String currencyCode) {
            this.priceMicros = priceMicros;
            this.formattedPrice = formattedPrice == null ? "" : formattedPrice;
            this.recurrenceMode = recurrenceMode;
            this.billingPeriod = billingPeriod == null ? "" : billingPeriod;
            this.currencyCode = currencyCode == null ? "" : currencyCode;
        }
    }

    /** عرض مرشّح لخطة أساسية واحدة. */
    public static final class Offer {
        public final String basePlanId;
        public final String offerId;
        public final String offerToken;
        public final List<Phase> phases;

        public Offer(String basePlanId, String offerId, String offerToken, List<Phase> phases) {
            this.basePlanId = basePlanId == null ? "" : basePlanId;
            this.offerId = offerId == null ? "" : offerId;
            this.offerToken = offerToken == null ? "" : offerToken;
            this.phases = phases;
        }

        public boolean hasTrial() {
            return OfferChoice.hasTrial(phases);
        }

        public String price() {
            return OfferChoice.paidPrice(phases);
        }

        public long priceMicros() {
            return OfferChoice.paidPriceMicros(phases);
        }

        public String billingPeriod() {
            return OfferChoice.paidBillingPeriod(phases);
        }

        public String currencyCode() {
            return OfferChoice.paidCurrencyCode(phases);
        }

        public String trialPeriod() {
            return OfferChoice.trialPeriod(phases);
        }
    }

    private OfferChoice() {}

    /** مرحلة تجربة: بلا سعر وليست شراءً لمرة واحدة. */
    public static boolean isTrialPhase(Phase phase) {
        return phase != null && phase.priceMicros == 0L && phase.recurrenceMode != 3;
    }

    public static Phase trialPhase(List<Phase> phases) {
        if (phases == null) return null;
        for (Phase phase : phases) {
            if (isTrialPhase(phase)) return phase;
        }
        return null;
    }

    public static boolean hasTrial(List<Phase> phases) {
        return trialPhase(phases) != null;
    }

    public static String trialPeriod(List<Phase> phases) {
        Phase phase = trialPhase(phases);
        return phase == null ? "" : phase.billingPeriod;
    }

    /** أول مرحلة مدفوعة في العرض. */
    public static Phase paidPhase(List<Phase> phases) {
        if (phases == null) return null;
        for (Phase phase : phases) {
            if (phase == null) continue;
            if (phase.priceMicros > 0L && !phase.formattedPrice.isEmpty()) return phase;
        }
        return null;
    }

    /** سعر أول مرحلة مدفوعة، وإلا نص فارغ. */
    public static String paidPrice(List<Phase> phases) {
        Phase phase = paidPhase(phases);
        return phase == null ? "" : phase.formattedPrice;
    }

    /** السعر بالميكرو لأول مرحلة مدفوعة (لحساب نسبة التوفير ديناميكيًا). */
    public static long paidPriceMicros(List<Phase> phases) {
        Phase phase = paidPhase(phases);
        return phase == null ? 0L : phase.priceMicros;
    }

    /** فترة الفوترة (ISO-8601 مثل P1M / P1Y) لأول مرحلة مدفوعة. */
    public static String paidBillingPeriod(List<Phase> phases) {
        Phase phase = paidPhase(phases);
        return phase == null ? "" : phase.billingPeriod;
    }

    /** رمز العملة (مثل SAR / USD / EGP) لأول مرحلة مدفوعة. */
    public static String paidCurrencyCode(List<Phase> phases) {
        Phase phase = paidPhase(phases);
        return phase == null ? "" : phase.currencyCode;
    }

    /** يفضّل عرض التجربة إن وُجد، وإلا العرض الأساسي بلا معرّف عرض، وإلا الأول. */
    public static Offer pick(List<Offer> offers) {
        if (offers == null || offers.isEmpty()) return null;
        for (Offer offer : offers) {
            if (offer != null && offer.hasTrial()) return offer;
        }
        for (Offer offer : offers) {
            if (offer != null && offer.offerId.isEmpty()) return offer;
        }
        for (Offer offer : offers) {
            if (offer != null) return offer;
        }
        return null;
    }
}
