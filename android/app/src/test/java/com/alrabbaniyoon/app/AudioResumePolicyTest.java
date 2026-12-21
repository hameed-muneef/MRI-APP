package com.alrabbaniyoon.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.media.AudioManager;

import org.junit.Test;

public class AudioResumePolicyTest {

    @Test
    public void dispatchesFallbackPlayOnlyWhenExternalWasActiveAndDidNotSelfResume() {
        assertTrue(AudioResumePolicy.shouldDispatchMediaPlayFallback(
            true,
            true,
            false,
            AudioManager.MODE_NORMAL
        ));
    }

    @Test
    public void skipsFallbackWhenExternalAppAlreadyResumedViaAudioFocusGain() {
        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(
            true,
            true,
            true,
            AudioManager.MODE_NORMAL
        ));
    }

    @Test
    public void skipsFallbackWhenNoExternalMediaWasPlayingBeforeAdhan() {
        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(
            false,
            true,
            false,
            AudioManager.MODE_NORMAL
        ));
    }

    @Test
    public void skipsFallbackWhenAdhanWasInterruptedByFocusLossOrNoisyHeadset() {
        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(
            true,
            false,
            false,
            AudioManager.MODE_NORMAL
        ));
    }

    @Test
    public void neverResumesExternalMediaDuringPhoneOrVoipCall() {
        assertTrue(AudioResumePolicy.isCallAudioMode(AudioManager.MODE_RINGTONE));
        assertTrue(AudioResumePolicy.isCallAudioMode(AudioManager.MODE_IN_CALL));
        assertTrue(AudioResumePolicy.isCallAudioMode(AudioManager.MODE_IN_COMMUNICATION));
        assertFalse(AudioResumePolicy.isCallAudioMode(AudioManager.MODE_NORMAL));

        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(true, true, false, AudioManager.MODE_RINGTONE));
        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(true, true, false, AudioManager.MODE_IN_CALL));
        assertFalse(AudioResumePolicy.shouldDispatchMediaPlayFallback(true, true, false, AudioManager.MODE_IN_COMMUNICATION));
    }
}
