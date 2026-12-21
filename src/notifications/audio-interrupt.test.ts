import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  beginAlertInterruption,
  endAlertInterruption,
  isAlertInterruptionActive,
  scheduleEndAlertInterruption,
  type InterruptiblePlayer,
} from './audio-interrupt';

function createMockPlayer(initialStatus: string, trackId: string | null) {
  let state = {
    status: initialStatus,
    currentTrack: trackId ? {id: trackId} : null,
  };
  const listeners = new Set<(s: typeof state) => void>();
  const emit = () => {
    for (const fn of listeners) fn(state);
  };
  const pause = vi.fn(() => {
    state = {...state, status: 'paused'};
    emit();
  });
  const resume = vi.fn(() => {
    state = {...state, status: 'playing'};
    emit();
  });
  const player: InterruptiblePlayer & {
    setExternalState: (status: string, nextTrackId: string | null) => void;
  } = {
    getState: () => state,
    pause,
    resume,
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setExternalState: (status, nextTrackId) => {
      state = {status, currentTrack: nextTrackId ? {id: nextTrackId} : null};
      emit();
    },
  };
  return {player, pause, resume};
}

describe('audio-interrupt coordinator', () => {
  afterEach(() => {
    vi.useRealTimers();
    endAlertInterruption();
  });

  it('pauses active Quran playback when Adhan begins and resumes it when Adhan ends', () => {
    const {player, pause, resume} = createMockPlayer('playing', 'surah:18');

    beginAlertInterruption(null, player);
    expect(isAlertInterruptionActive()).toBe(true);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(player.getState().status).toBe('paused');

    endAlertInterruption(player);
    expect(isAlertInterruptionActive()).toBe(false);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(player.getState().status).toBe('playing');
  });

  it('does not resume playback if nothing was playing before Adhan', () => {
    const {player, pause, resume} = createMockPlayer('paused', 'surah:18');

    beginAlertInterruption(null, player);
    expect(pause).not.toHaveBeenCalled();

    endAlertInterruption(player);
    expect(resume).not.toHaveBeenCalled();
  });

  it('does not auto-resume if the user stopped or switched tracks during Adhan', () => {
    const {player, pause, resume} = createMockPlayer('playing', 'surah:18');

    beginAlertInterruption(null, player);
    expect(pause).toHaveBeenCalledTimes(1);

    // User manually stops playback while Adhan is playing
    player.setExternalState('idle', null);

    endAlertInterruption(player);
    expect(resume).not.toHaveBeenCalled();
  });

  it('preserves the original interrupted track across back-to-back alerts', () => {
    const {player, pause, resume} = createMockPlayer('playing', 'surah:2');

    beginAlertInterruption(null, player);
    // Second alert triggers before first ends
    beginAlertInterruption(null, player);
    expect(pause).toHaveBeenCalledTimes(1);

    endAlertInterruption(player);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(player.getState().status).toBe('playing');
  });

  it('resumes after built-in chime delay when using scheduleEndAlertInterruption', () => {
    vi.useFakeTimers();
    const {player, pause, resume} = createMockPlayer('playing', 'surah:36');

    beginAlertInterruption(null, player);
    expect(pause).toHaveBeenCalledTimes(1);

    scheduleEndAlertInterruption(1200, player);
    vi.advanceTimersByTime(1100);
    expect(resume).not.toHaveBeenCalled();

    vi.advanceTimersByTime(150);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(player.getState().status).toBe('playing');
  });
});
