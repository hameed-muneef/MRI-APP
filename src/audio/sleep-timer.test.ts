import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {backgroundAudio, computeFadeVolume} from './background-player';
import type {AudioTrack} from './types';
import {formatMinutesLabel, formatSleepTriggerLabel} from '../views/quran/SleepTimerSheet';

const TRACKS: AudioTrack[] = [
  {id: 's1', title: 'الفاتحة', url: 'https://example.com/001.mp3', category: 'quran', isLive: false},
  {id: 's2', title: 'البقرة', url: 'https://example.com/002.mp3', category: 'quran', isLive: false},
];

let origAudio: typeof Audio;

beforeEach(() => {
  origAudio = globalThis.Audio;
  globalThis.Audio = function FakeAudio() {
    const listeners: Record<string, Array<() => void>> = {};
    const a: Record<string, unknown> = {
      src: '',
      currentTime: 0,
      duration: 120,
      paused: false,
      ended: false,
      volume: 1,
      muted: false,
      loop: false,
      preload: 'auto',
      defaultPlaybackRate: 1,
      playbackRate: 1,
      addEventListener: vi.fn((ev: string, fn: () => void) => {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      }),
      removeEventListener: vi.fn((ev: string, fn: () => void) => {
        listeners[ev] = (listeners[ev] || []).filter(f => f !== fn);
      }),
      dispatchEvent: vi.fn((ev: string) => {
        (listeners[ev] || []).forEach(fn => fn());
      }),
      pause: vi.fn(() => { a.paused = true; }),
      load: vi.fn(),
      removeAttribute: vi.fn(),
      play: vi.fn(() => {
        a.paused = false;
        (listeners.playing || []).forEach(fn => fn());
        return Promise.resolve();
      }),
    };
    return a as unknown as HTMLAudioElement;
  } as unknown as typeof Audio;
  vi.useFakeTimers();
});

afterEach(async () => {
  await backgroundAudio.stop();
  globalThis.Audio = origAudio;
  vi.useRealTimers();
});

describe('computeFadeVolume', () => {
  it('stays at full volume outside the fade window and ramps down smoothly', () => {
    expect(computeFadeVolume(12000)).toBe(1);
    expect(computeFadeVolume(8000)).toBe(1);
    const mid = computeFadeVolume(4000);
    const nearEnd = computeFadeVolume(1000);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(nearEnd);
    expect(nearEnd).toBeGreaterThan(0.04);
    expect(computeFadeVolume(0)).toBe(0.04);
  });
});

describe('BackgroundAudioEngine sleep timer', () => {
  it('counts down, fades volume in the final 8s, pauses gently on expiry, and restores volume', async () => {
    await backgroundAudio.playQueue(TRACKS, 0, 'quran');
    await backgroundAudio.setSleepTimer(1, {fadeOut: true});

    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('timed');
    expect(backgroundAudio.getState().sleepTimer?.remainingSec).toBe(60);

    await vi.advanceTimersByTimeAsync(55_000);
    const audioEl = (backgroundAudio as unknown as {audioEl: {volume: number}}).audioEl;
    expect(backgroundAudio.getState().sleepTimer?.remainingSec).toBe(5);
    expect(audioEl.volume).toBeLessThan(0.8);

    await vi.advanceTimersByTimeAsync(5_500);
    expect(backgroundAudio.getState().status).toBe('paused');
    expect(backgroundAudio.getState().currentTrack?.id).toBe('s1');
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('off');
    expect(audioEl.volume).toBe(1);
  });

  it('extends an active timer and restores volume if extended mid-fade', async () => {
    await backgroundAudio.playQueue(TRACKS, 0, 'quran');
    await backgroundAudio.setSleepTimer(1, {fadeOut: true});

    await vi.advanceTimersByTimeAsync(56_000);
    const audioEl = (backgroundAudio as unknown as {audioEl: {volume: number}}).audioEl;
    expect(audioEl.volume).toBeLessThan(0.7);

    await backgroundAudio.extendSleepTimer(5);
    expect(audioEl.volume).toBe(1);
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('timed');
    expect(backgroundAudio.getState().sleepTimer?.remainingSec).toBeGreaterThan(300);
  });

  it('stops cleanly at end of current Surah without advancing the queue', async () => {
    await backgroundAudio.playQueue(TRACKS, 0, 'quran');
    await backgroundAudio.setSleepTimerEndOfTrack();
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('end-of-track');

    const audioEl = (backgroundAudio as unknown as {audioEl: {dispatchEvent: (e: string) => void}}).audioEl;
    audioEl.dispatchEvent('ended');
    await Promise.resolve();

    expect(backgroundAudio.getState().status).toBe('idle');
    expect(backgroundAudio.getState().currentTrack).toBeNull();
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('off');
  });

  it('cancels cleanly when setSleepTimer(0) is called', async () => {
    await backgroundAudio.playQueue(TRACKS, 0, 'quran');
    await backgroundAudio.setSleepTimer(10);
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('timed');

    await backgroundAudio.setSleepTimer(0);
    expect(backgroundAudio.getState().sleepTimer?.mode).toBe('off');
    expect(backgroundAudio.getState().sleepTimer?.remainingSec).toBe(0);
  });
});

describe('Sleep timer UI formatters', () => {
  it('formats Arabic and English minute labels cleanly', () => {
    expect(formatMinutesLabel(5, false)).toBe('٥ دقائق');
    expect(formatMinutesLabel(10, false)).toBe('١٠ دقائق');
    expect(formatMinutesLabel(15, false)).toBe('١٥ دقيقة');
    expect(formatMinutesLabel(30, true)).toBe('30 min');
  });

  it('formats trigger label across off, timed, and end-of-track states', () => {
    expect(formatSleepTriggerLabel(undefined, false)).toBe('مؤقّت النوم');
    expect(formatSleepTriggerLabel({mode: 'timed', endsAt: 1, remainingSec: 905, presetMinutes: 15, fadeOut: true}, false))
      .toBe('يتوقف بعد 15:05');
    expect(formatSleepTriggerLabel({mode: 'end-of-track', endsAt: null, remainingSec: 0, presetMinutes: null, fadeOut: true}, false))
      .toBe('يتوقف بنهاية السورة');
    expect(formatSleepTriggerLabel({mode: 'end-of-track', endsAt: null, remainingSec: 0, presetMinutes: null, fadeOut: true}, true))
      .toBe('Stops after Surah');
  });
});
