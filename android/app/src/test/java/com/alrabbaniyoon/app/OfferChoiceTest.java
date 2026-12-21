package com.alrabbaniyoon.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import org.junit.Test;

/** قواعد اختيار العرض: تجربة إن وُجدت، وإلا العرض الأساسي، مع سعر المرحلة المدفوعة. */
public class OfferChoiceTest {

    private static OfferChoice.Phase trial() {
        return new OfferChoice.Phase(0L, "مجانًا", 2);
    }

    private static OfferChoice.Phase paid(String price) {
        return new OfferChoice.Phase(100_000_000L, price, 1);
    }

    private static OfferChoice.Offer offer(String plan, String offerId, String token, List<OfferChoice.Phase> phases) {
        return new OfferChoice.Offer(plan, offerId, token, phases);
    }

    @Test
    public void trialPhaseIsZeroPriceAndNotOneTime() {
        assertTrue(OfferChoice.isTrialPhase(trial()));
        assertFalse(OfferChoice.isTrialPhase(paid("١٠٠ جنيه")));
        assertFalse(OfferChoice.isTrialPhase(new OfferChoice.Phase(0L, "مجانًا", 3)));
        assertFalse(OfferChoice.isTrialPhase(null));
    }

    @Test
    public void hasTrialDetectsAFreePhaseAnywhereInTheOffer() {
        assertTrue(OfferChoice.hasTrial(Arrays.asList(trial(), paid("١٠٠ جنيه"))));
        assertFalse(OfferChoice.hasTrial(Collections.singletonList(paid("١٠٠ جنيه"))));
        assertFalse(OfferChoice.hasTrial(null));
        assertFalse(OfferChoice.hasTrial(new ArrayList<OfferChoice.Phase>()));
    }

    @Test
    public void paidPriceSkipsTheTrialPhase() {
        assertEquals("١٠٠ جنيه", OfferChoice.paidPrice(Arrays.asList(trial(), paid("١٠٠ جنيه"))));
        assertEquals("٥٠٠ جنيه", OfferChoice.paidPrice(Collections.singletonList(paid("٥٠٠ جنيه"))));
        assertEquals("", OfferChoice.paidPrice(Collections.singletonList(trial())));
        assertEquals("", OfferChoice.paidPrice(null));
    }

    @Test
    public void pickPrefersTheTrialOffer() {
        OfferChoice.Offer plain = offer("monthly", "", "token-plain", Collections.singletonList(paid("١٠٠ جنيه")));
        OfferChoice.Offer withTrial = offer("monthly", "trial-7d", "token-trial", Arrays.asList(trial(), paid("١٠٠ جنيه")));
        assertSame(withTrial, OfferChoice.pick(Arrays.asList(plain, withTrial)));
        assertTrue(OfferChoice.pick(Arrays.asList(plain, withTrial)).hasTrial());
    }

    @Test
    public void pickFallsBackToTheBasePlanOffer() {
        OfferChoice.Offer discounted = offer("yearly", "promo", "token-promo", Collections.singletonList(paid("٤٠٠ جنيه")));
        OfferChoice.Offer base = offer("yearly", "", "token-base", Collections.singletonList(paid("٥٠٠ جنيه")));
        assertSame(base, OfferChoice.pick(Arrays.asList(discounted, base)));
    }

    @Test
    public void pickUsesTheFirstOfferWhenNothingElseFits() {
        OfferChoice.Offer only = offer("yearly", "promo", "token-promo", Collections.singletonList(paid("٤٠٠ جنيه")));
        assertSame(only, OfferChoice.pick(Collections.singletonList(only)));
    }

    @Test
    public void pickReturnsNullForNoOffers() {
        assertNull(OfferChoice.pick(null));
        assertNull(OfferChoice.pick(new ArrayList<OfferChoice.Offer>()));
    }

    @Test
    public void offerNormalizesNullTextFields() {
        OfferChoice.Offer offer = new OfferChoice.Offer(null, null, null, null);
        assertEquals("", offer.basePlanId);
        assertEquals("", offer.offerId);
        assertEquals("", offer.offerToken);
        assertEquals("", offer.price());
        assertEquals(0L, offer.priceMicros());
        assertEquals("", offer.billingPeriod());
        assertEquals("", offer.currencyCode());
        assertEquals("", offer.trialPeriod());
        assertFalse(offer.hasTrial());
    }

    @Test
    public void offerExtractsDynamicPriceMicrosBillingPeriodAndTrialPeriod() {
        OfferChoice.Phase trialPhase = new OfferChoice.Phase(0L, "مجانًا", 2, "P14D", "SAR");
        OfferChoice.Phase yearlyPhase = new OfferChoice.Phase(79_990_000L, "79.99 ر.س.", 1, "P1Y", "SAR");
        OfferChoice.Offer chosen = offer("yearlypro", "trial-14d", "tok-1", Arrays.asList(trialPhase, yearlyPhase));
        assertTrue(chosen.hasTrial());
        assertEquals("P14D", chosen.trialPeriod());
        assertEquals("79.99 ر.س.", chosen.price());
        assertEquals(79_990_000L, chosen.priceMicros());
        assertEquals("P1Y", chosen.billingPeriod());
        assertEquals("SAR", chosen.currencyCode());
    }
}
