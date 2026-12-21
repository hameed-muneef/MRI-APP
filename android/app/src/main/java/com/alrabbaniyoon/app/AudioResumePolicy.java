package com.alrabbaniyoon.app;

import android.media.AudioManager;
import android.os.SystemClock;
import android.view.KeyEvent;

/**
 * Coordinates safe post-Adhan / post-alarm media resume on Android.
 *
 * When Adhan starts with AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE, compliant apps (our own
 * BackgroundAudioService, Spotify, YouTube Music, Quran players, etc.) receive
 * AUDIOFOCUS_LOSS_TRANSIENT and pause. When Adhan finishes and abandons focus, Android sends
 * AUDIOFOCUS_GAIN so compliant apps auto-resume.
 *
 * Some third-party media apps (e.g. YouTube video or older Quran players) pause on transient
 * focus loss but do not auto-resume on AUDIOFOCUS_GAIN. If external audio was genuinely active
 * right before Adhan began, Adhan ended normally (not interrupted by a call or unplugged headset),
 * and STREAM_MUSIC is still inactive after a short grace window, we dispatch KEYCODE_MEDIA_PLAY
 * so playback resumes seamlessly.
 */
public final class AudioResumePolicy {

    /** Grace window after abandonAudioFocus() so apps handling AUDIOFOCUS_GAIN resume first. */
    public static final long EXTERNAL_RESUME_DELAY_MS = 450L;

    /** Short Adhan playback cap (opening Takbirat & Shahadatain) when played through AdhanPlaybackService. */
    public static final long SHORT_ADHAN_MAX_MS = 22_000L;

    private AudioResumePolicy() {}

    /** True when the device is in a cellular/VoIP call or ringing — never resume media over a call. */
    public static boolean isCallAudioMode(int audioMode) {
        return audioMode == AudioManager.MODE_RINGTONE
            || audioMode == AudioManager.MODE_IN_CALL
            || audioMode == AudioManager.MODE_IN_COMMUNICATION;
    }

    /**
     * Pure decision: should we dispatch KEYCODE_MEDIA_PLAY as a fallback after abandoning audio focus?
     */
    public static boolean shouldDispatchMediaPlayFallback(
        boolean externalMediaWasActive,
        boolean allowResume,
        boolean musicNowActive,
        int audioMode
    ) {
        if (!externalMediaWasActive || !allowResume) return false;
        if (musicNowActive) return false;
        return !isCallAudioMode(audioMode);
    }

    /**
     * Dispatches KEYCODE_MEDIA_PLAY (not PLAY_PAUSE, so it never accidentally pauses already-playing media).
     */
    public static boolean dispatchMediaPlay(AudioManager audioManager) {
        if (audioManager == null) return false;
        try {
            long eventTime = SystemClock.uptimeMillis();
            KeyEvent down = new KeyEvent(eventTime, eventTime, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY, 0);
            KeyEvent up = new KeyEvent(eventTime, eventTime, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PLAY, 0);
            audioManager.dispatchMediaKeyEvent(down);
            audioManager.dispatchMediaKeyEvent(up);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
