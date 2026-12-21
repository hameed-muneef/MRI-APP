// منسّق مقاطعة الصوت داخل التطبيق:
// عند دخول الأذان أو التنبيه، يُوقف مؤقتًا مشغّل القرآن/البث/الوسائط الجارية داخل التطبيق،
// ويعيد تشغيلها تلقائيًا فور انتهاء الأذان أو إيقافه، دون التدخل إذا أوقفها المستخدم يدويًا.

import {backgroundAudio} from '../audio/background-player';

export type InterruptiblePlayer = {
  getState: () => {status: string; currentTrack: {id: string} | null};
  pause: () => Promise<void> | void;
  resume: () => Promise<void> | void;
  subscribe: (listener: (state: {status: string; currentTrack: {id: string} | null}) => void) => () => void;
};

type MediaLike = Pick<HTMLMediaElement, 'paused' | 'ended' | 'muted' | 'pause' | 'play' | 'isConnected'>;

let interrupted = false;
let resumeBgTrackId: string | null = null;
let bgUnsubscribe: (() => void) | null = null;
let bgPausingInternally = false;
let interruptedElements = new Set<MediaLike>();
let delayedEndTimer: ReturnType<typeof globalThis.setTimeout> | null = null;

function clearDelayedEnd(): void {
  if (delayedEndTimer !== null) {
    globalThis.clearTimeout(delayedEndTimer);
    delayedEndTimer = null;
  }
}

function detachBgWatcher(): void {
  if (bgUnsubscribe) {
    try { bgUnsubscribe(); } catch { /* ignore */ }
    bgUnsubscribe = null;
  }
}

/**
 * Pause active in-app audio/video before an Adhan or alert plays.
 * Safe to call repeatedly while an interruption is already active (preserves original interrupted media).
 */
export function beginAlertInterruption(
  excludeElement?: MediaLike | null,
  player: InterruptiblePlayer = backgroundAudio,
): void {
  clearDelayedEnd();
  interrupted = true;

  if (resumeBgTrackId === null) {
    const snap = player.getState();
    if ((snap.status === 'playing' || snap.status === 'loading') && snap.currentTrack?.id) {
      const capturedTrackId = snap.currentTrack.id;
      resumeBgTrackId = capturedTrackId;
      detachBgWatcher();
      bgUnsubscribe = player.subscribe(next => {
        if (bgPausingInternally) return;
        // If user manually stopped, switched tracks, or resumed playback, cancel auto-resume.
        if (
          next.status === 'idle' ||
          next.status === 'playing' ||
          next.currentTrack?.id !== capturedTrackId
        ) {
          resumeBgTrackId = null;
          detachBgWatcher();
        }
      });
      bgPausingInternally = true;
      try {
        void player.pause();
      } finally {
        bgPausingInternally = false;
      }
    }
  }

  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    const nodes = document.querySelectorAll<HTMLMediaElement>('audio, video');
    for (const el of nodes) {
      if (excludeElement && el === excludeElement) continue;
      if (el.paused || el.ended || el.muted) continue;
      try {
        el.pause();
        interruptedElements.add(el);
      } catch { /* ignore */ }
    }
  }
}

/**
 * Resume media that was paused by beginAlertInterruption().
 * Idempotent: calling when nothing was interrupted is a clean no-op.
 */
export function endAlertInterruption(player: InterruptiblePlayer = backgroundAudio): void {
  clearDelayedEnd();
  if (!interrupted) return;
  interrupted = false;

  const trackIdToResume = resumeBgTrackId;
  resumeBgTrackId = null;
  detachBgWatcher();

  if (trackIdToResume) {
    const snap = player.getState();
    if (snap.status === 'paused' && snap.currentTrack?.id === trackIdToResume) {
      try {
        void player.resume();
      } catch { /* ignore */ }
    }
  }

  const elements = [...interruptedElements];
  interruptedElements.clear();
  for (const el of elements) {
    if (!el.isConnected || !el.paused || el.ended) continue;
    try {
      const res = el.play();
      if (res && typeof res.catch === 'function') {
        void res.catch(() => {});
      }
    } catch { /* ignore */ }
  }
}

/**
 * Schedule endAlertInterruption() after a short built-in Web Audio chime completes.
 */
export function scheduleEndAlertInterruption(delayMs: number, player: InterruptiblePlayer = backgroundAudio): void {
  clearDelayedEnd();
  delayedEndTimer = globalThis.setTimeout(() => {
    delayedEndTimer = null;
    endAlertInterruption(player);
  }, Math.max(0, delayMs));
}

export function isAlertInterruptionActive(): boolean {
  return interrupted;
}
