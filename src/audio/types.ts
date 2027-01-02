export type AudioCategory = 'quran' | 'azkar' | 'haramain';

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export interface AudioTrack {
  id: string;
  title: string;
  subtitle?: string;
  url: string;
  fallbackUrls?: string[];
  category: AudioCategory;
  isLive?: boolean;
  meta?: Record<string, string | number>;
}

export type SleepTimerMode = 'off' | 'timed' | 'end-of-track';

export interface SleepTimerState {
  mode: SleepTimerMode;
  endsAt: number | null;
  remainingSec: number;
  presetMinutes: number | null;
  fadeOut: boolean;
  /** True when a running timer was frozen by pausing playback. */
  paused?: boolean;
}

export interface AudioPlayerState {
  completedTrackId?: string;
  status: AudioStatus;
  category: AudioCategory | null;
  queue: AudioTrack[];
  currentIndex: number;
  currentTrack: AudioTrack | null;
  currentTime: number;
  duration: number;
  error: string | null;
  sleepTimer?: SleepTimerState;
}
