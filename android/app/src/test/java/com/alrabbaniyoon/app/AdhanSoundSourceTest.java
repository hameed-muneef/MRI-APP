package com.alrabbaniyoon.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** لا قناة إشعار بصوت غير موجود: القرار نقي ومُختبر بلا أندرويد. */
public class AdhanSoundSourceTest {

    @Test
    public void bundledSoundUsesRawResource() {
        assertEquals(AdhanSoundSource.Kind.RAW, AdhanSoundSource.of(true, false));
        assertEquals(AdhanSoundSource.Kind.RAW, AdhanSoundSource.of(true, true));
    }

    @Test
    public void downloadedSoundUsesFileUri() {
        assertEquals(AdhanSoundSource.Kind.FILE, AdhanSoundSource.of(false, true));
    }

    @Test
    public void missingSoundProducesNoChannel() {
        assertEquals(AdhanSoundSource.Kind.NONE, AdhanSoundSource.of(false, false));
        assertFalse(AdhanSoundSource.hasSound(AdhanSoundSource.Kind.NONE));
        assertFalse(AdhanSoundSource.hasSound(null));
    }

    @Test
    public void rawOrFileMeansSoundExists() {
        assertTrue(AdhanSoundSource.hasSound(AdhanSoundSource.Kind.RAW));
        assertTrue(AdhanSoundSource.hasSound(AdhanSoundSource.Kind.FILE));
    }
}
