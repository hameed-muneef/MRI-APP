package com.alrabbaniyoon.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** قرار الصلاحية المحلي: كل حالة تُختبر بلا Android ولا Play. */
public class EntitlementDeciderTest {

    private static final long NOW = 1_700_000_000_000L;
    private static final long DAY = 24L * 60L * 60L * 1000L;
    private static final String INSTALL = "install-1";

    private static EntitlementRecord record(String state, long checkedAt, boolean signed) {
        return new EntitlementRecord(state, "rabbani_premium", checkedAt, INSTALL, "tokenhash", "order", signed);
    }

    private static EntitlementDecider.Decision decide(EntitlementRecord r, long now, boolean tampered, boolean integrity) {
        return EntitlementDecider.decide(r, INSTALL, now, tampered, integrity);
    }

    @Test
    public void premiumWhenSignedFreshAndActive() {
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), NOW + DAY, false, true);
        assertTrue(d.premium);
        assertEquals("ok", d.reason);
    }

    @Test
    public void canceledStillPaidUntilGraceEnds() {
        assertTrue(decide(record(EntitlementRecord.STATE_CANCELED, NOW, true), NOW + DAY, false, true).premium);
    }

    @Test
    public void noRecordMeansFree() {
        EntitlementDecider.Decision d = decide(null, NOW, false, true);
        assertFalse(d.premium);
        assertEquals("no_record", d.reason);
    }

    @Test
    public void tamperedStoreMeansFreeEvenIfFresh() {
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), NOW, true, true);
        assertFalse(d.premium);
        assertEquals("tampered", d.reason);
    }

    @Test
    public void unsignedPurchaseMeansFree() {
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, false), NOW, false, true);
        assertFalse(d.premium);
        assertEquals("unsigned", d.reason);
    }

    @Test
    public void otherInstallMeansFree() {
        EntitlementRecord other = new EntitlementRecord(
            EntitlementRecord.STATE_ACTIVE, "rabbani_premium", NOW, "another-install", "t", "o", true);
        EntitlementDecider.Decision d = EntitlementDecider.decide(other, INSTALL, NOW, false, true);
        assertFalse(d.premium);
        assertEquals("other_install", d.reason);
    }

    @Test
    public void pendingOrNoneMeansFree() {
        assertEquals("state_pending", decide(record(EntitlementRecord.STATE_PENDING, NOW, true), NOW, false, true).reason);
        assertEquals("state_none", decide(record(EntitlementRecord.STATE_NONE, NOW, true), NOW, false, true).reason);
    }

    @Test
    public void staleAfterOfflineGrace() {
        long afterGrace = NOW + EntitlementDecider.OFFLINE_GRACE_MS + 1;
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), afterGrace, false, true);
        assertFalse(d.premium);
        assertEquals("stale", d.reason);
    }

    @Test
    public void badIntegrityShortensGraceToOneHour() {
        long afterShortGrace = NOW + EntitlementDecider.TAMPER_GRACE_MS + 1;
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), afterShortGrace, false, false);
        assertFalse(d.premium);
        assertEquals("stale", d.reason);
        // وقبل الساعة يبقى الوصول مفتوحًا حتى تُتاح فرصة فحص Play.
        assertTrue(decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), NOW + 60_000L, false, false).premium);
    }

    @Test
    public void clockMovedBackwardsMeansFree() {
        EntitlementDecider.Decision d = decide(record(EntitlementRecord.STATE_ACTIVE, NOW, true), NOW - DAY, false, true);
        assertFalse(d.premium);
        assertEquals("clock", d.reason);
    }

    @Test
    public void zeroCheckedAtMeansFree() {
        assertEquals("no_check", decide(record(EntitlementRecord.STATE_ACTIVE, 0L, true), NOW, false, true).reason);
    }
}
