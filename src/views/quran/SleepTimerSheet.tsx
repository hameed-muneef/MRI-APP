import {useEffect} from 'react';
import {Check, Moon, Plus, Volume2, X} from 'lucide-react';
import {formatAudioClock} from '../../audio/background-player';
import type {SleepTimerState} from '../../audio/types';

export const SLEEP_TIMER_PRESETS = [5, 10, 15, 30, 45, 60] as const;

export const SLEEP_FADE_STORAGE_KEY = 'rabbani.mushaf.sleepTimerFadeOut';

export function readSleepFadePreference(): boolean {
  try {
    const raw = localStorage.getItem(SLEEP_FADE_STORAGE_KEY);
    return raw === null ? true : raw !== 'false';
  } catch {
    return true;
  }
}

export function writeSleepFadePreference(enabled: boolean): void {
  try {
    localStorage.setItem(SLEEP_FADE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch { /* ignore storage quota / private mode */ }
}

export function formatMinutesLabel(minutes: number, isEn: boolean): string {
  if (isEn) return `${minutes} min`;
  const arabicDigits = String(minutes).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const unit = minutes <= 10 ? 'دقائق' : 'دقيقة';
  return `${arabicDigits} ${unit}`;
}

export function formatSleepTriggerLabel(timer: SleepTimerState | undefined, isEn: boolean): string {
  if (!timer || timer.mode === 'off') {
    return isEn ? 'Sleep timer' : 'مؤقّت النوم';
  }
  if (timer.mode === 'end-of-track') {
    return isEn ? 'Stops after Surah' : 'يتوقف بنهاية السورة';
  }
  const clock = formatAudioClock(timer.remainingSec);
  if (timer.paused) {
    return isEn ? `Paused · ${clock}` : `متوقف مؤقتًا · ${clock}`;
  }
  if (timer.endsAt === null) {
    return isEn ? `Starts on play · ${clock}` : `يبدأ عند التشغيل · ${clock}`;
  }
  return isEn ? `Stops in ${clock}` : `يتوقف بعد ${clock}`;
}

interface SleepTimerSheetProps {
  open: boolean;
  timer: SleepTimerState;
  surahLabel: string;
  isEn: boolean;
  onSelectMinutes: (minutes: number) => void;
  onSelectEndOfSurah: () => void;
  onExtendMinutes: (extraMinutes: number) => void;
  onToggleFadeOut: (enabled: boolean) => void;
  onCancel: () => void;
  onClose: () => void;
}

export default function SleepTimerSheet({
  open,
  timer,
  surahLabel,
  isEn,
  onSelectMinutes,
  onSelectEndOfSurah,
  onExtendMinutes,
  onToggleFadeOut,
  onCancel,
  onClose,
}: SleepTimerSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isActive = timer.mode !== 'off';
  const isTimed = timer.mode === 'timed';
  const isPaused = isTimed && timer.paused === true;
  const isArmed = isTimed && timer.endsAt === null && !isPaused;
  const isEndOfSurah = timer.mode === 'end-of-track';

  return (
    <div className="mf-sheet-backdrop" onClick={onClose}>
      <div
        className="mf-sleep-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Sleep timer' : 'مؤقّت النوم'}
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-drag-handle" aria-hidden="true"/>

        <div className="mf-sleep-head">
          <div className="mf-sleep-title-group">
            <span className="mf-sleep-head-icon" aria-hidden="true">
              <Moon size={18}/>
            </span>
            <div>
              <h3>{isEn ? 'Sleep Timer' : 'مؤقّت النوم'}</h3>
              <p className="mf-sleep-subtitle">
                {isEn
                  ? 'Pause recitation automatically after your chosen time'
                  : 'يُوقف التلاوة تلقائيًا بهدوء بعد المدة المختارة'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="mf-sleep-close"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
          >
            <X size={18} aria-hidden="true"/>
          </button>
        </div>

        {isActive && (
          <div className="mf-sleep-active-card" role="status" aria-live="polite">
            <div className="mf-sleep-active-info">
              <span className="mf-sleep-active-kicker">
                {isPaused
                  ? (isEn ? 'Paused — resumes on play' : 'متوقف مؤقتًا — يكمل عند التشغيل')
                  : isArmed
                    ? (isEn ? 'Ready — starts with playback' : 'جاهز — يبدأ مع التشغيل')
                    : (isEn ? 'Active timer' : 'المؤقّت قيد العمل')}
              </span>
              {isTimed ? (
                <strong className="mf-sleep-active-clock" dir="ltr">
                  {formatAudioClock(timer.remainingSec)}
                </strong>
              ) : (
                <strong className="mf-sleep-active-text">
                  {isEn ? `End of ${surahLabel}` : `نهاية سورة ${surahLabel}`}
                </strong>
              )}
            </div>
            <div className="mf-sleep-active-actions">
              {isTimed && (
                <button
                  type="button"
                  className="mf-sleep-action-btn"
                  onClick={() => onExtendMinutes(5)}
                >
                  <Plus size={14} aria-hidden="true"/>
                  <span>{isEn ? '5 min' : '٥ د'}</span>
                </button>
              )}
              <button
                type="button"
                className="mf-sleep-action-btn is-cancel"
                onClick={onCancel}
              >
                {isEn ? 'Turn off' : 'إيقاف المؤقّت'}
              </button>
            </div>
          </div>
        )}

        <div className="mf-sleep-grid" role="group" aria-label={isEn ? 'Timer durations' : 'مدد مؤقّت النوم'}>
          {SLEEP_TIMER_PRESETS.map(minutes => {
            const selected = isTimed && timer.presetMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                className={`mf-sleep-preset${selected ? ' is-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => onSelectMinutes(minutes)}
              >
                <span className="mf-sleep-preset-label">{formatMinutesLabel(minutes, isEn)}</span>
                {selected && <Check size={15} className="mf-sleep-preset-check" aria-hidden="true"/>}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`mf-sleep-end-surah${isEndOfSurah ? ' is-selected' : ''}`}
          aria-pressed={isEndOfSurah}
          onClick={onSelectEndOfSurah}
        >
          <span className="mf-sleep-end-surah-text">
            <strong>{isEn ? 'End of current Surah' : 'عند نهاية السورة الحالية'}</strong>
            <span>
              {isEn
                ? `Stops cleanly once ${surahLabel} finishes`
                : `يتوقف تلقائيًا فور انتهاء تلاوة سورة ${surahLabel}`}
            </span>
          </span>
          {isEndOfSurah && <Check size={17} className="mf-sleep-end-check" aria-hidden="true"/>}
        </button>

        <div className="mf-sleep-fade-row">
          <div className="mf-sleep-fade-text">
            <span className="mf-sleep-fade-title">
              <Volume2 size={15} aria-hidden="true"/>
              <span>{isEn ? 'Gentle fade-out' : 'خفض الصوت تدريجيًا قبل التوقف'}</span>
            </span>
            <small>
              {isEn
                ? 'Softens volume over the last 8 seconds before pausing'
                : 'يخفض الصوت بلطف في آخر ٨ ثوانٍ دون انقطاع مفاجئ'}
            </small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={timer.fadeOut}
            aria-label={isEn ? 'Gentle fade-out' : 'خفض الصوت تدريجيًا قبل التوقف'}
            className={`mf-switch${timer.fadeOut ? ' on' : ''}`}
            onClick={() => onToggleFadeOut(!timer.fadeOut)}
          />
        </div>
      </div>
    </div>
  );
}
