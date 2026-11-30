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

        public Phase(long priceMicros, String formattedPrice, int recurrenceMode) {
            this.priceMicros = priceMicros;
            this.formattedPrice = formattedPrice == null ? "" : formattedPrice;
            this.recurrenceMode = recurrenceMode;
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
    }

    private OfferChoice() {}

    /** مرحلة تجربة: بلا سعر وليست شراءً لمرة واحدة. */
    public static boolean isTrialPhase(Phase phase) {
        return phase != null && phase.priceMicros == 0L && phase.recurrenceMode != 3;
    }

    public static boolean hasTrial(List<Phase> phases) {
        if (phases == null) return false;
        for (Phase phase : phases) {
            if (isTrialPhase(phase)) return true;
        }
        return false;
    }

    /** سعر أول مرحلة مدفوعة، وإلا نص فارغ (فتظهر أسعار الواجهة الاحتياطية). */
    public static String paidPrice(List<Phase> phases) {
        if (phases == null) return "";
        for (Phase phase : phases) {
            if (phase == null) continue;
            if (phase.priceMicros > 0L && !phase.formattedPrice.isEmpty()) return phase.formattedPrice;
        }
        return "";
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
