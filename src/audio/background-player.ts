import { getNativeBackgroundAudioPlugin, type NativeAudioStateSnapshot } from './native-bridge';
import type { AudioCategory, AudioPlayerState, AudioStatus, AudioTrack, SleepTimerState } from './types';
import {
  expandAudioFallbackUrls,
  isBundledWebAssetUrl,
  isLocalOrBundledAudioUrl,
  isWebOnlyAudioUrl,
  loadLocalAudioObjectUrlForWebView,
  resolveAudioUrlForNative,
  resolveAudioUrlForWeb,
} from './url-resolver';

type HlsInstance = {
  loadSource(url: string): void;
  attachMedia(el: HTMLMediaElement): void;
  on(event: string, cb: (event: unknown, data: { fatal?: boolean }) => void): void;
  destroy(): void;
};

type StateListener = (state: AudioPlayerState) => void;

export const SLEEP_TIMER_FADE_WINDOW_MS = 8000;

export const INITIAL_SLEEP_TIMER: SleepTimerState = {
  mode: 'off',
  endsAt: null,
  remainingSec: 0,
  presetMinutes: null,
  fadeOut: true,
  paused: false,
};

export function computeFadeVolume(remainingMs: number, fadeWindowMs = SLEEP_TIMER_FADE_WINDOW_MS): number {
  if (!Number.isFinite(remainingMs) || fadeWindowMs <= 0) return 1;
  if (remainingMs >= fadeWindowMs) return 1;
  if (remainingMs <= 0) return 0.04;
  const ratio = remainingMs / fadeWindowMs;
  return Math.max(0.04, Math.min(1, Number((ratio * ratio * 0.65 + ratio * 0.35).toFixed(3))));
}

const INITIAL_STATE: AudioPlayerState = {
  status: 'idle',
  category: null,
  queue: [],
  currentIndex: -1,
  currentTrack: null,
  currentTime: 0,
  duration: 0,
  error: null,
  sleepTimer: { ...INITIAL_SLEEP_TIMER },
};

function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|$)/i.test(url);
}

export function formatAudioClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

class BackgroundAudioEngine {
  private lazy: {size:number;index:number;resolve:(index:number)=>Promise<AudioTrack|null>;onMissing:(index:number)=>void;generation:number}|null=null;
  private lazyGeneration=0;
  private state: AudioPlayerState = { ...INITIAL_STATE };
  private listeners = new Set<StateListener>();
  private audioEl: HTMLAudioElement | null = null;
  private hlsInstance: HlsInstance | null = null;
  private webLoadToken = 0;
  private webPaused=false;
  private sleepTimerHandle: ReturnType<typeof globalThis.setTimeout> | null = null;
  private sleepTickHandle: ReturnType<typeof globalThis.setInterval> | null = null;
  private sleepFadeHandle: ReturnType<typeof globalThis.setInterval> | null = null;
  private sleepTimer: SleepTimerState = { ...INITIAL_SLEEP_TIMER };
  private nativeInitDone = false;
  private usingWebFallback = false;
  private nativeFallbackAttemptKey: string | null = null;
  private lastNativeStatus: AudioStatus | null = null;
  private activeWebBlobRevoke: (() => void) | null = null;

  constructor() {
    this.initNativeSync();
    // انقطاع الاتصال أثناء التشغيل: إيقاف هادئ برسالة هادئة، لا خطأ أحمر ولا لفّ تحميل.
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('offline', () => {
        const track = this.state.currentTrack;
        if (this.state.status === 'playing' && track && !isLocalOrBundledAudioUrl(track.url)) {
          try { this.audioEl?.pause(); } catch { /* ignore */ }
          this.setState({ ...this.state, status: 'error', error: 'انقطع الاتصال بالإنترنت؛ توقف الصوت مؤقتًا. أعد التشغيل عند عودة الاتصال.' });
        }
      });
    }
  }

  private initNativeSync() {
    if (this.nativeInitDone || typeof window === 'undefined') return;
    const plugin = getNativeBackgroundAudioPlugin();
    if (!plugin) return;
    this.nativeInitDone = true;

    void plugin.addListener('stateChange', (snap) => {
      this.applyNativeSnapshot(snap);
    }).catch(() => {});

    void plugin.getState().then((snap) => {
      if (snap && snap.status && snap.status !== 'idle') {
        this.applyNativeSnapshot(snap);
      }
    }).catch(() => {});
  }

  private applyNativeSnapshot(snap: NativeAudioStateSnapshot) {
    if ((this.usingWebFallback || this.audioEl) && (snap.status === 'idle' || snap.status === 'error')) {
      return;
    }

    const previousNativeStatus = this.lastNativeStatus;
    this.lastNativeStatus = snap.status;

    if (snap.status === 'idle') {
      // مؤقّت النوم المختار قبل بدء الاستماع يبقى «مجهّزًا» ولا يظهر كأنه انتهى
      // بسبب إشعار idle عابر من الخدمة الأصلية قبل التشغيل.
      const keepArmedTimer = this.sleepTimer.mode === 'timed'
        && this.sleepTimer.endsAt === null
        && this.sleepTimer.paused !== true;
      const keepPendingEndOfTrack = this.sleepTimer.mode === 'end-of-track' && !this.state.currentTrack;
      if (!snap.completedTrackId) {
        this.lazy = null;
        this.lazyGeneration++;
        if (!keepArmedTimer && !keepPendingEndOfTrack) {
          this.clearSleepTimerTimers();
          this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut: this.sleepTimer.fadeOut };
        }
      } else if (this.sleepTimer.mode === 'end-of-track') {
        this.clearSleepTimerTimers();
        this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut: this.sleepTimer.fadeOut };
      }
      this.setState({ ...INITIAL_STATE, completedTrackId: snap.completedTrackId, sleepTimer: { ...this.sleepTimer } });
      return;
    }

    const idx = typeof snap.currentIndex === 'number' ? snap.currentIndex : -1;
    const matchedFromQueue = idx >= 0 && idx < this.state.queue.length
      ? this.state.queue[idx]
      : (snap.currentTrack ? this.state.queue.find((t) => t.id === snap.currentTrack?.id) : undefined);

    const track: AudioTrack | null = matchedFromQueue ?? (snap.currentTrack
      ? {
          id: snap.currentTrack.id,
          title: snap.currentTrack.title,
          subtitle: snap.currentTrack.subtitle,
          url: snap.currentTrack.url,
          category: snap.currentTrack.category,
          isLive: snap.currentTrack.isLive,
        }
      : null);

    if (snap.status === 'error' && track?.url) {
      const attemptKey = `${idx}:${track.id}:${track.url}`;
      const canTryWeb = isLocalOrBundledAudioUrl(track.url) || typeof navigator === 'undefined' || navigator.onLine !== false;
      if (canTryWeb && this.nativeFallbackAttemptKey !== attemptKey && typeof Audio !== 'undefined') {
        this.nativeFallbackAttemptKey = attemptKey;
        this.usingWebFallback = true;
        const fallbackQueue = this.state.queue.length > 0 ? this.state.queue : [track];
        const fallbackIdx = idx >= 0 && idx < fallbackQueue.length ? idx : 0;
        this.state = {
          ...this.state,
          category: snap.category ?? track.category ?? this.state.category,
          queue: fallbackQueue,
        };
        void getNativeBackgroundAudioPlugin()?.stop().catch(() => {});
        void this.startWebTrack(fallbackIdx);
        return;
      }
    }

    if (snap.status === 'playing') {
      this.usingWebFallback = false;
      this.nativeFallbackAttemptKey = null;
    }

    this.setState({
      ...this.state,
      status: snap.status,
      category: snap.category ?? track?.category ?? this.state.category,
      currentIndex: idx,
      currentTrack: track,
      currentTime: Number.isFinite(snap.currentTime) ? snap.currentTime : 0,
      duration: Number.isFinite(snap.duration) ? snap.duration : 0,
      error: snap.error ?? null,
    });
    if (snap.status === 'playing') {
      if (this.sleepTimer.mode === 'timed' && this.sleepTimer.endsAt === null) {
        this.resumePendingSleepTimer();
      } else if (this.sleepTimer.mode === 'end-of-track' && previousNativeStatus !== 'playing') {
        this.syncNativeSleepTimer();
      }
    } else if (snap.status === 'paused') {
      this.freezeActiveSleepTimer();
    }
  }

  private setState(next: AudioPlayerState) {
    this.state = {
      ...next,
      sleepTimer: next.sleepTimer ? { ...next.sleepTimer } : { ...this.sleepTimer },
    };
    const lazy=this.lazy;
    if(lazy&&next.completedTrackId&&next.completedTrackId===lazyTrackId(lazy.generation,lazy.index)&&lazy.index+1<lazy.size){
      if (this.sleepTimer.mode === 'end-of-track') {
        this.clearSleepTimerState(false);
        this.lazy = null;
      } else {
        const index=lazy.index+1;
        queueMicrotask(()=>{if(this.lazy===lazy)void this.loadLazy(index,lazy);});
      }
    }
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  getState(): AudioPlayerState {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async playLazy(size:number,resolve:(index:number)=>Promise<AudioTrack|null>,onMissing:(index:number)=>void):Promise<void>{
    await this.stop(undefined, {preserveSleepTimer: true});
    const lazy={size,index:0,resolve,onMissing,generation:++this.lazyGeneration};this.lazy=lazy;
    if(size>0)await this.loadLazy(0,lazy);
  }

  private async loadLazy(index:number,lazy:NonNullable<BackgroundAudioEngine['lazy']>):Promise<void>{
    lazy.index=index;
    const track=await lazy.resolve(index);
    if(this.lazy!==lazy||lazy.index!==index)return;
    if(!track){this.lazy=null;lazy.onMissing(index);await this.stop();return;}
    await this.playQueue([{...track,id:lazyTrackId(lazy.generation,index)}],0,track.category,true);
  }

  async playQueue(tracks: AudioTrack[], startIndex = 0, category?: AudioCategory,keepLazy=false): Promise<void> {
    if(!keepLazy){this.lazy=null;this.lazyGeneration++;}
    if (!tracks.length) return;
    const sanitizedTracks: AudioTrack[] = tracks.map((t) => {
      const safeWeb = resolveAudioUrlForWeb(t.url) ?? t.url;
      const expandedWeb = expandAudioFallbackUrls(t.url, t.fallbackUrls, 'web');
      return {
        ...t,
        url: safeWeb,
        fallbackUrls: expandedWeb.slice(1),
      };
    });
    const idx = Math.max(0, Math.min(startIndex, sanitizedTracks.length - 1));
    const resolvedCategory = category ?? sanitizedTracks[idx].category;

    this.usingWebFallback = false;
    this.nativeFallbackAttemptKey = null;
    this.lastNativeStatus = null;

    const hasWebOnlyTrack = sanitizedTracks.some((t) => isWebOnlyAudioUrl(t.url) || !resolveAudioUrlForNative(t.url));
    const native = !hasWebOnlyTrack ? getNativeBackgroundAudioPlugin() : null;
    if (native) {
      this.destroyWebAudio();
      this.setState({
        status: 'loading',
        category: resolvedCategory,
        queue: sanitizedTracks,
        currentIndex: idx,
        currentTrack: sanitizedTracks[idx],
        currentTime: 0,
        duration: 0,
        error: null,
      });
      try {
        await native.playQueue({
          queue: sanitizedTracks.map((t, i) => {
            const orig = tracks[i] ?? t;
            const nativeCandidates = expandAudioFallbackUrls(orig.url, orig.fallbackUrls, 'native');
            return {
              id: t.id,
              title: t.title,
              subtitle: t.subtitle ?? '',
              url: nativeCandidates[0] ?? resolveAudioUrlForNative(orig.url) ?? t.url,
              fallbackUrls: nativeCandidates.slice(1),
              category: t.category,
              isLive: Boolean(t.isLive),
              playbackRate:Number(t.meta?.playbackRate??1),
            };
          }),
          startIndex: idx,
          category: resolvedCategory,
        });
        return;
      } catch {
        this.usingWebFallback = true;
      }
    }

    this.state = {
      ...this.state,
      category: resolvedCategory,
      queue: sanitizedTracks,
    };
    await this.startWebTrack(idx);
  }

  async playSingle(track: AudioTrack): Promise<void> {
    await this.playQueue([track], 0, track.category);
  }

  supportsPlaybackRate(): boolean {return true;}
  setPlaybackRate(rate:number): boolean {
    if(!this.supportsPlaybackRate()||!Number.isFinite(rate)||rate<.5||rate>2)return false;
    if(this.state.currentTrack)this.state.currentTrack.meta={...this.state.currentTrack.meta,playbackRate:rate};
    if(this.audioEl){this.audioEl.defaultPlaybackRate=rate;this.audioEl.playbackRate=rate;}
    else {const native=getNativeBackgroundAudioPlugin();if(native)void native.setPlaybackRate({rate}).catch(()=>{this.setState({...this.state,status:'error',error:'تعذر تغيير سرعة التشغيل.'});});}
    return true;
  }
  async pause(): Promise<void> {
    this.webPaused=true;
    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      await native.pause();
      this.freezeActiveSleepTimer();
      return;
    }
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    if (this.state.status === 'playing' || this.state.status === 'loading') {
      this.setState({ ...this.state, status: 'paused' });
      this.updateWebMediaSessionPlaybackState();
    }
    this.freezeActiveSleepTimer();
  }

  async resume(): Promise<void> {
    this.webPaused=false;
    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      await native.resume();
      return;
    }
    if (!this.state.currentTrack) return;
    if (!this.audioEl || this.state.status === 'error' || this.state.currentTrack.isLive) {
      await this.startWebTrack(Math.max(0, this.state.currentIndex));
      return;
    }
    try {
      await this.audioEl.play();
      this.setState({ ...this.state, status: 'playing', error: null });
      this.updateWebMediaSessionPlaybackState();
      this.resumePendingSleepTimer();
    } catch {
      this.setState({ ...this.state, status: 'error', error: 'تعذر استئناف التشغيل الصوتي.' });
    }
  }

  async togglePlayPause(): Promise<void> {
    if (this.state.status === 'playing' || this.state.status === 'loading') {
      await this.pause();
    } else if (this.state.status === 'paused' || this.state.status === 'error') {
      await this.resume();
    }
  }

  async next(): Promise<void> {
    if(this.lazy){if(this.lazy.index+1<this.lazy.size)await this.loadLazy(this.lazy.index+1,this.lazy);return;}
    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      await native.next();
      return;
    }
    if (this.state.currentIndex + 1 < this.state.queue.length) {
      await this.startWebTrack(this.state.currentIndex + 1);
    }
  }

  async previous(): Promise<void> {
    if(this.lazy){await this.loadLazy(Math.max(0,this.lazy.index-1),this.lazy);return;}
    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      await native.previous();
      return;
    }
    if (this.audioEl && this.audioEl.currentTime > 4) {
      this.audioEl.currentTime = 0;
      this.setState({ ...this.state, currentTime: 0 });
      return;
    }
    if (this.state.currentIndex > 0) {
      await this.startWebTrack(this.state.currentIndex - 1);
    }
  }

  async seekTo(positionSec: number): Promise<void> {
    const track = this.state.currentTrack;
    if (!track || track.isLive) return;
    const clamped = Math.max(0, positionSec);
    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      await native.seekTo({ positionSec: clamped });
      return;
    }
    if (this.audioEl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = Math.min(clamped, this.audioEl.duration);
      this.setState({ ...this.state, currentTime: this.audioEl.currentTime });
    }
  }

  async stop(completedTrackId?: string, options?: {preserveSleepTimer?: boolean}): Promise<void> {
    if(!completedTrackId){this.lazy=null;this.lazyGeneration++;}
    this.usingWebFallback = false;
    this.nativeFallbackAttemptKey = null;
    this.lastNativeStatus = null;
    const native = getNativeBackgroundAudioPlugin();
    if (native) {
      await native.stop().catch(() => {});
    }
    if (!options?.preserveSleepTimer && (!completedTrackId || this.sleepTimer.mode === 'end-of-track')) {
      this.clearSleepTimerTimers();
      this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut: this.sleepTimer.fadeOut };
    }
    this.webLoadToken += 1;
    this.destroyWebAudio();
    this.clearWebMediaSession();
    this.setState({ ...INITIAL_STATE, completedTrackId, sleepTimer: { ...this.sleepTimer } });
  }

  private hasPlaybackSession(): boolean {
    return this.state.status === 'playing' || this.state.status === 'loading' || Boolean(this.state.currentTrack);
  }

  /** Sleep timer: pause playback gently after `minutes`. 0 = cancel. */
  async setSleepTimer(minutes: number, options?: { fadeOut?: boolean }): Promise<{ minutes: number }> {
    const cleanMinutes = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
    const fadeOut = options?.fadeOut ?? this.sleepTimer.fadeOut;
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();

    const native = getNativeBackgroundAudioPlugin();
    const useNative = Boolean(native && !this.usingWebFallback && !this.audioEl);

    if (cleanMinutes <= 0) {
      this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut };
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      if (useNative && native && this.hasPlaybackSession()) {
        const res = await native.setSleepTimer({ minutes: 0, mode: 'off', fadeOut })
          .catch(() => ({ minutes: 0 }));
        return { minutes: res?.minutes ?? 0 };
      }
      return { minutes: 0 };
    }

    const durationMs = cleanMinutes * 60 * 1000;
    if (!this.hasPlaybackSession()) {
      // اختيار المؤقّت قبل تشغيل الاستماع: نجهّزه بالكامل ونؤجّل العدّاد والجدولة
      // الأصلية حتى يبدأ التشغيل فعلًا، فلا ينتهي المؤقّت أثناء الانتظار.
      this.sleepTimer = {
        mode: 'timed',
        endsAt: null,
        remainingSec: cleanMinutes * 60,
        presetMinutes: cleanMinutes,
        fadeOut,
        paused: false,
      };
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      return { minutes: cleanMinutes };
    }

    if (this.state.status !== 'playing') {
      // أثناء التوقف المؤقت أو التحميل: نثبّت المدة كاملة دون بدء العدّاد،
      // ويبدأ/يكمل العدّاد تلقائيًا عند دخول حالة التشغيل.
      const paused = this.state.status === 'paused';
      this.sleepTimer = {
        mode: 'timed',
        endsAt: null,
        remainingSec: cleanMinutes * 60,
        presetMinutes: cleanMinutes,
        fadeOut,
        paused,
      };
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      if (useNative && native) {
        const res = await this.syncNativeSleepTimer();
        return { minutes: res?.minutes ?? cleanMinutes };
      }
      return { minutes: cleanMinutes };
    }

    const endsAt = Date.now() + durationMs;
    this.sleepTimer = {
      mode: 'timed',
      endsAt,
      remainingSec: cleanMinutes * 60,
      presetMinutes: cleanMinutes,
      fadeOut,
      paused: false,
    };
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });

    if (useNative && native) {
      this.startSleepCountdownTicker(false);
      const res = await native.setSleepTimer({ minutes: cleanMinutes, mode: 'timed', fadeOut })
        .catch(() => ({ minutes: cleanMinutes }));
      return { minutes: res?.minutes ?? cleanMinutes };
    }

    this.scheduleWebSleepExpiry(durationMs);
    this.startSleepCountdownTicker(true);
    return { minutes: cleanMinutes };
  }

  /** Sleep timer: stop cleanly when the current Surah / track finishes. */
  async setSleepTimerEndOfTrack(): Promise<{ mode: 'end-of-track' }> {
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();
    this.sleepTimer = {
      mode: 'end-of-track',
      endsAt: null,
      remainingSec: 0,
      presetMinutes: null,
      fadeOut: this.sleepTimer.fadeOut,
      paused: false,
    };
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
    await this.syncNativeSleepTimer();
    return { mode: 'end-of-track' };
  }

  /** Extend active timed sleep timer by `extraMinutes`, or start a new timer if inactive. */
  async extendSleepTimer(extraMinutes: number): Promise<{ minutes: number }> {
    const extra = Number.isFinite(extraMinutes) ? Math.max(1, Math.round(extraMinutes)) : 5;
    if (this.sleepTimer.mode !== 'timed') {
      return this.setSleepTimer(extra, { fadeOut: this.sleepTimer.fadeOut });
    }
    if (!this.sleepTimer.endsAt) {
      // المؤقّت مجهّز قبل التشغيل أو موقوف مؤقتًا: نزيد المدة المحفوظة دون بدء العدّاد.
      const remainingSec = Math.max(1, this.sleepTimer.remainingSec || (this.sleepTimer.presetMinutes ?? 0) * 60)
        + extra * 60;
      this.sleepTimer = {
        ...this.sleepTimer,
        mode: 'timed',
        endsAt: null,
        remainingSec,
        presetMinutes: null,
        paused: this.sleepTimer.paused === true,
      };
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      await this.syncNativeSleepTimer();
      return { minutes: Math.max(1, Math.ceil(remainingSec / 60)) };
    }
    const remainingMs = Math.max(0, this.sleepTimer.endsAt - Date.now()) + extra * 60 * 1000;
    const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();

    const endsAt = Date.now() + remainingMs;
    this.sleepTimer = {
      ...this.sleepTimer,
      mode: 'timed',
      endsAt,
      remainingSec: Math.max(1, Math.ceil(remainingMs / 1000)),
      presetMinutes: null,
      paused: false,
    };
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });

    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl && this.hasPlaybackSession()) {
      this.startSleepCountdownTicker(false);
      await native.setSleepTimer({
        minutes: this.sleepTimer.remainingSec / 60,
        mode: 'timed',
        fadeOut: this.sleepTimer.fadeOut,
      }).catch(() => {});
      return { minutes: totalMinutes };
    }

    this.scheduleWebSleepExpiry(remainingMs);
    this.startSleepCountdownTicker(true);
    return { minutes: totalMinutes };
  }

  /** Starts or resumes a timed timer (armed pre-play or frozen by pause) once playback runs. */
  private resumePendingSleepTimer(): void {
    if (this.sleepTimer.mode !== 'timed' || this.sleepTimer.endsAt !== null) return;
    if (this.state.status !== 'playing') return;
    const remainingSec = Math.max(
      1,
      Math.round(this.sleepTimer.remainingSec || (this.sleepTimer.presetMinutes ?? 0) * 60),
    );
    const remainingMs = remainingSec * 1000;
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();
    this.sleepTimer = {
      ...this.sleepTimer,
      mode: 'timed',
      endsAt: Date.now() + remainingMs,
      remainingSec,
      paused: false,
    };
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });

    const native = getNativeBackgroundAudioPlugin();
    if (native && !this.usingWebFallback && !this.audioEl) {
      this.startSleepCountdownTicker(false);
      void native.setSleepTimer({
        minutes: remainingSec / 60,
        mode: 'timed',
        fadeOut: this.sleepTimer.fadeOut,
      }).catch(() => {});
      return;
    }

    this.scheduleWebSleepExpiry(remainingMs);
    this.startSleepCountdownTicker(true);
  }

  /** Freezes an active timed countdown on pause and restores full volume. */
  private freezeActiveSleepTimer(): void {
    if (this.sleepTimer.mode !== 'timed') return;
    if (this.sleepTimer.endsAt === null) {
      if (this.sleepTimer.paused || !this.hasPlaybackSession()) return;
      this.sleepTimer = { ...this.sleepTimer, paused: true };
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      return;
    }
    const remainingMs = Math.max(0, this.sleepTimer.endsAt - Date.now());
    const remainingSec = Math.max(1, Math.ceil(remainingMs / 1000));
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();
    this.sleepTimer = {
      ...this.sleepTimer,
      endsAt: null,
      remainingSec,
      paused: true,
    };
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
  }

  /** Pushes the current JS sleep timer state to the native service when it owns playback. */
  private syncNativeSleepTimer(): Promise<{ minutes: number }> | undefined {
    const native = getNativeBackgroundAudioPlugin();
    if (!native || this.usingWebFallback || this.audioEl || !this.hasPlaybackSession()) return undefined;
    const timer = this.sleepTimer;
    if (timer.mode === 'off') {
      return native.setSleepTimer({ minutes: 0, mode: 'off', fadeOut: timer.fadeOut })
        .catch(() => ({ minutes: 0 }));
    }
    if (timer.mode === 'end-of-track') {
      return native.setSleepTimer({ minutes: 0, mode: 'end-of-track', fadeOut: timer.fadeOut })
        .catch(() => ({ minutes: 0 }));
    }
    const remainingMs = timer.endsAt !== null
      ? Math.max(0, timer.endsAt - Date.now())
      : Math.max(0, timer.remainingSec * 1000);
    const remainingSec = Math.max(1, Math.ceil(remainingMs / 1000));
    const minutes = remainingSec / 60;
    return native.setSleepTimer({ minutes, mode: 'timed', fadeOut: timer.fadeOut })
      .catch(() => ({ minutes }));
  }

  setSleepTimerFadeOut(fadeOut: boolean): void {
    this.sleepTimer = { ...this.sleepTimer, fadeOut };
    if (!fadeOut) {
      this.restoreAudioVolume();
    }
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
    if (this.hasPlaybackSession()) {
      void this.syncNativeSleepTimer();
    }
  }

  private restoreAudioVolume() {
    if (this.audioEl) {
      try { this.audioEl.volume = 1; } catch { /* ignore */ }
    }
  }

  private scheduleWebSleepExpiry(delayMs: number) {
    this.sleepTimerHandle = globalThis.setTimeout(() => {
      void this.handleSleepTimerExpired();
    }, Math.max(0, delayMs));
  }

  private startSleepCountdownTicker(controlWebFade: boolean) {
    this.sleepTickHandle = globalThis.setInterval(() => {
      if (this.sleepTimer.mode !== 'timed' || !this.sleepTimer.endsAt) {
        this.clearSleepTimerTimers();
        return;
      }
      const remainingMs = Math.max(0, this.sleepTimer.endsAt - Date.now());
      const remainingSec = Math.ceil(remainingMs / 1000);
      if (remainingMs <= 0) {
        if (controlWebFade) {
          void this.handleSleepTimerExpired();
        } else {
          this.clearSleepTimerState(true);
        }
        return;
      }
      if (controlWebFade && this.sleepTimer.fadeOut && remainingMs <= SLEEP_TIMER_FADE_WINDOW_MS && this.sleepFadeHandle == null) {
        this.startSleepFadeLoop();
      }
      if (remainingSec !== this.sleepTimer.remainingSec) {
        this.sleepTimer = { ...this.sleepTimer, remainingSec };
        this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
      }
    }, 1000);

    if (controlWebFade && this.sleepTimer.fadeOut && this.sleepTimer.endsAt) {
      const remainingMs = this.sleepTimer.endsAt - Date.now();
      if (remainingMs <= SLEEP_TIMER_FADE_WINDOW_MS) {
        this.startSleepFadeLoop();
      }
    }
  }

  private startSleepFadeLoop() {
    if (this.sleepFadeHandle != null) return;
    const applyFade = () => {
      if (this.sleepTimer.mode !== 'timed' || !this.sleepTimer.endsAt || !this.sleepTimer.fadeOut) {
        if (this.sleepFadeHandle != null) {
          globalThis.clearInterval(this.sleepFadeHandle);
          this.sleepFadeHandle = null;
        }
        return;
      }
      const remainingMs = Math.max(0, this.sleepTimer.endsAt - Date.now());
      if (this.audioEl && this.state.status === 'playing') {
        try {
          this.audioEl.volume = computeFadeVolume(remainingMs);
        } catch { /* ignore */ }
      }
    };
    applyFade();
    this.sleepFadeHandle = globalThis.setInterval(applyFade, 250);
  }

  private async handleSleepTimerExpired(): Promise<void> {
    this.clearSleepTimerTimers();
    this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut: this.sleepTimer.fadeOut };
    if (this.state.status === 'playing' || this.state.status === 'loading') {
      await this.pause();
    }
    this.restoreAudioVolume();
    this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
  }

  private clearSleepTimerState(emit: boolean) {
    this.clearSleepTimerTimers();
    this.restoreAudioVolume();
    this.sleepTimer = { ...INITIAL_SLEEP_TIMER, fadeOut: this.sleepTimer.fadeOut };
    if (emit) {
      this.setState({ ...this.state, sleepTimer: { ...this.sleepTimer } });
    }
  }

  private clearSleepTimerTimers() {
    if (this.sleepTimerHandle != null) {
      globalThis.clearTimeout(this.sleepTimerHandle);
      this.sleepTimerHandle = null;
    }
    if (this.sleepTickHandle != null) {
      globalThis.clearInterval(this.sleepTickHandle);
      this.sleepTickHandle = null;
    }
    if (this.sleepFadeHandle != null) {
      globalThis.clearInterval(this.sleepFadeHandle);
      this.sleepFadeHandle = null;
    }
  }

  private destroyHls() {
    if (this.hlsInstance) {
      try {
        this.hlsInstance.destroy();
      } catch { /* ignore */ }
      this.hlsInstance = null;
    }
  }

  private revokeWebBlobUrl() {
    if (this.activeWebBlobRevoke) {
      try { this.activeWebBlobRevoke(); } catch { /* ignore */ }
      this.activeWebBlobRevoke = null;
    }
  }

  private destroyWebAudio() {
    this.destroyHls();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch { /* ignore */ }
      this.audioEl = null;
    }
    this.revokeWebBlobUrl();
  }

  private async startWebTrack(index: number, candidateIndex = 0): Promise<void> {
    const queue = this.state.queue;
    if (index < 0 || index >= queue.length) {
      await this.stop();
      return;
    }
    if (typeof Audio === 'undefined') return;

    const track = queue[index];
    const token = ++this.webLoadToken;
    if(candidateIndex===0)this.webPaused=false;
    this.destroyWebAudio();

    const candidates = expandAudioFallbackUrls(track.url, track.fallbackUrls, 'web');
    const resolvedUrl = candidates[candidateIndex] ?? resolveAudioUrlForWeb(track.url);
    if (!resolvedUrl) {
      this.setState({
        status: 'error',
        category: track.category,
        queue,
        currentIndex: index,
        currentTrack: track,
        currentTime: 0,
        duration: 0,
        error: 'مسار الصوت غير صالح.',
      });
      this.updateWebMediaSessionPlaybackState();
      return;
    }

    const audio = new Audio();
    audio.preload = 'auto';
    const requestedRate=Number(track.meta?.playbackRate??1);
    audio.defaultPlaybackRate=Number.isFinite(requestedRate)?Math.max(.5,Math.min(2,requestedRate)):1;
    audio.playbackRate=audio.defaultPlaybackRate;
    this.audioEl = audio;

    if (candidateIndex === 0) {
      this.setState({
        status: 'loading',
        category: track.category,
        queue,
        currentIndex: index,
        currentTrack: track,
        currentTime: 0,
        duration: 0,
        error: null,
      });
      this.installWebMediaSession(track);
    }

    let attemptSettled = false;
    const handleAttemptFailure = (reason?: unknown) => {
      if (attemptSettled || token !== this.webLoadToken) return;
      attemptSettled = true;
      if (candidateIndex + 1 < candidates.length) {
        void this.startWebTrack(index, candidateIndex + 1);
        return;
      }
      const errName = reason instanceof Error ? reason.name : '';
      const offline = !isLocalOrBundledAudioUrl(resolvedUrl) && typeof navigator !== 'undefined' && navigator.onLine === false;
      this.setState({
        ...this.state,
        status: 'error',
        error: offline
          ? 'انقطع الاتصال بالإنترنت؛ توقف الصوت مؤقتًا. أعد التشغيل عند عودة الاتصال.'
          : errName === 'NotAllowedError'
            ? 'اضغط زر التشغيل لبدء الاستماع.'
            : 'تعذر تحميل أو تشغيل الصوت. تحقق من الاتصال ثم أعد المحاولة.',
      });
      this.updateWebMediaSessionPlaybackState();
    };

    audio.addEventListener('playing', () => {
      if (token !== this.webLoadToken) return;
      attemptSettled = true;
      this.setState({
        ...this.state,
        status: 'playing',
        error: null,
      });
      this.updateWebMediaSessionPlaybackState();
      this.resumePendingSleepTimer();
    });

    audio.addEventListener('pause', () => {
      if (token !== this.webLoadToken) return;
      if (!audio.ended && this.state.status === 'playing') {
        this.setState({ ...this.state, status: 'paused' });
        this.updateWebMediaSessionPlaybackState();
        this.freezeActiveSleepTimer();
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (token !== this.webLoadToken || track.isLive) return;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      if (Math.abs(cur - this.state.currentTime) >= 0.4 || dur !== this.state.duration) {
        this.setState({ ...this.state, currentTime: cur, duration: dur });
      }
    });

    audio.addEventListener('loadedmetadata', () => {
      if (token !== this.webLoadToken || track.isLive) return;
      audio.playbackRate=Number(track.meta?.playbackRate??1);
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.setState({ ...this.state, duration: dur });
    });

    audio.addEventListener('ended', () => {
      if (token !== this.webLoadToken) return;
      if (this.sleepTimer.mode === 'end-of-track') {
        this.clearSleepTimerState(false);
        void this.stop();
        return;
      }
      if (track.isLive) {
        void this.startWebTrack(index);
      } else if (index + 1 < this.state.queue.length) {
        void this.startWebTrack(index + 1);
      } else {
        void this.stop(track.id);
      }
    });

    audio.addEventListener('error', () => {
      handleAttemptFailure();
    });

    try {
      let effectiveUrl = resolvedUrl;
      let playedFromOfflineCache = false;
      if (!isHlsUrl(effectiveUrl) && typeof caches !== 'undefined' && typeof URL?.createObjectURL === 'function') {
        try {
          const cache = await caches.open('rabbani-quran-audio-v1');
          const cachedResponse = await cache.match(effectiveUrl);
          if (cachedResponse && cachedResponse.ok) {
            const blob = await cachedResponse.blob();
            if (token !== this.webLoadToken) return;
            if (blob && blob.size > 128) {
              const objUrl = URL.createObjectURL(blob);
              this.activeWebBlobRevoke = () => {
                try { URL.revokeObjectURL(objUrl); } catch { /* ignore */ }
              };
              effectiveUrl = objUrl;
              playedFromOfflineCache = true;
            }
          }
        } catch { /* ignore CacheStorage access errors */ }
      }

      if (!playedFromOfflineCache && !isHlsUrl(effectiveUrl) && isBundledWebAssetUrl(effectiveUrl)) {
        const localBlob = await loadLocalAudioObjectUrlForWebView(effectiveUrl);
        if (token !== this.webLoadToken) {
          localBlob?.revoke();
          return;
        }
        if (localBlob) {
          this.activeWebBlobRevoke = localBlob.revoke;
          effectiveUrl = localBlob.url;
        }
      }

      if (isHlsUrl(effectiveUrl)) {
        const { default: Hls } = await import('hls.js');
        if (token !== this.webLoadToken) return;
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 60 });
          this.hlsInstance = hls as unknown as HlsInstance;
          hls.loadSource(effectiveUrl);
          hls.attachMedia(audio);
          hls.on(Hls.Events.ERROR, (_ev, data) => {
            if (token !== this.webLoadToken || !data.fatal) return;
            handleAttemptFailure();
          });
        } else {
          audio.src = effectiveUrl;
        }
      } else {
        audio.src = effectiveUrl;
      }
      if(token!==this.webLoadToken)return;
      if(this.webPaused)return;
      await audio.play();
    } catch (err) {
      handleAttemptFailure(err);
    }
  }

  private installWebMediaSession(track: AudioTrack) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: track.title,
          artist: track.subtitle || (track.category === 'azkar' ? 'أذكار المسلم' : track.category === 'haramain' ? 'بث الحرمين المباشر' : 'القرآن الكريم'),
          album: 'الربانيون',
          artwork: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
      ms.setActionHandler('play', () => { void this.resume(); });
      ms.setActionHandler('pause', () => { void this.pause(); });
      ms.setActionHandler('stop', () => { void this.stop(); });
      ms.setActionHandler('previoustrack', this.state.queue.length > 1 && !track.isLive ? () => { void this.previous(); } : null);
      ms.setActionHandler('nexttrack', this.state.queue.length > 1 && !track.isLive ? () => { void this.next(); } : null);
      ms.setActionHandler('seekto', !track.isLive ? (details) => {
        if (typeof details.seekTime === 'number') void this.seekTo(details.seekTime);
      } : null);
    } catch { /* ignore unsupported MediaSession fields */ }
  }

  private updateWebMediaSessionPlaybackState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState =
        this.state.status === 'playing' || this.state.status === 'loading'
          ? 'playing'
          : this.state.status === 'paused'
            ? 'paused'
            : 'none';
    } catch { /* ignore */ }
  }

  private clearWebMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    } catch { /* ignore */ }
  }
}

export const backgroundAudio = new BackgroundAudioEngine();

function lazyTrackId(generation:number,index:number):string{return `lazy:${generation}:${index}`;}
