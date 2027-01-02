import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Clock, Heart, Quote, RefreshCw, Sparkles, X} from 'lucide-react';
import {useLocale} from '../i18n/locale';
import {addAppResumeListener} from '../lib/settings-opener';
import {registerBackHandler} from '../navigation/back-stack';
import {
  recordWisdomHistory,
  resolveCoachPreferences,
  suggestionsEnabled,
  toggleFavoriteWisdom,
  type CoachSettings,
} from './types';
import {
  formatWisdomSource,
  getAppLaunchSeed,
  selectWisdom,
  type WisdomCategory,
  type WisdomEntry,
  type WisdomTag,
} from './wisdom';
import './opening-wisdom-popup.css';

/** Minimum background duration (ms) before reopening the popup on app resume. */
const RESUME_MIN_AWAY_MS = 15_000;

export interface OpeningWisdomPopupProps {
  coachSettings?: CoachSettings;
  onCoachSettings: (settings: CoachSettings) => void;
  currentDate: string;
  notify?: (message: string) => void;
}

export function resolveOpeningContext(now: Date): {
  category: WisdomCategory;
  preferredTags: WisdomTag[];
} {
  const hour = now.getHours();
  const isFriday = now.getDay() === 5;
  const tags: WisdomTag[] = [];

  if (isFriday) tags.push('friday');

  if (hour >= 4 && hour < 12) {
    tags.push('morning', 'intention', 'time_value', 'dhikr');
    return {category: isFriday ? 'season' : 'planning', preferredTags: tags};
  }
  if (hour >= 12 && hour < 17) {
    tags.push('midday', 'consistency', 'prayer', 'high_resolve');
    return {category: isFriday ? 'season' : 'peak', preferredTags: tags};
  }
  if (hour >= 17 && hour < 21) {
    tags.push('evening', 'muhasabah', 'gratitude', 'dhikr');
    return {category: 'reflection', preferredTags: tags};
  }
  tags.push('night', 'muhasabah', 'tawakkul', 'sincerity');
  return {category: 'reflection', preferredTags: tags};
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Automated browser test runners (Playwright/WebDriver in CI) navigate straight to `/`
 * and click home/topbar controls without expecting an opening modal. Real devices
 * (Android APK WebView, mobile/desktop browsers) always have `navigator.webdriver !== true`.
 * Dedicated E2E tests for this popup can opt in via `window.__rbForceWisdomPopup = true`.
 */
function isAutomatedTestBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if ((window as unknown as {__rbForceWisdomPopup?: boolean}).__rbForceWisdomPopup === true) {
    return false;
  }
  return navigator.webdriver === true;
}

/**
 * Calm opening Smart Coach Wisdom popup:
 * - Appears automatically whenever the user opens the app (and when returning after >= 15s away).
 * - Displays a fresh, non-repeating classical wisdom quote with clear close buttons (X + Close + Escape + Back + backdrop).
 * - Auto-closes after 60 seconds by default (configurable in Smart Coach settings).
 */
export default function OpeningWisdomPopup({
  coachSettings,
  onCoachSettings,
  currentDate,
  notify,
}: OpeningWisdomPopupProps) {
  const locale = useLocale();
  const isEn = locale === 'en';

  const coachOn = suggestionsEnabled(coachSettings);
  const prefs = resolveCoachPreferences(coachSettings);
  const enabled = coachOn && prefs.dailyWisdom && prefs.wisdomPopupOnLaunch && !isAutomatedTestBrowser();
  const durationSec = prefs.wisdomPopupDurationSec;
  const durationMs = durationSec * 1000;

  const coachSettingsRef = useRef(coachSettings);
  coachSettingsRef.current = coachSettings;
  const onCoachSettingsRef = useRef(onCoachSettings);
  onCoachSettingsRef.current = onCoachSettings;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const [launchSeed] = useState(() => getAppLaunchSeed());
  const [open, setOpen] = useState(() => enabled);
  const [openCycle, setOpenCycle] = useState(0);
  const [quoteStep, setQuoteStep] = useState(0);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const sessionShownRef = useRef<string[]>([]);
  const hiddenAtRef = useRef<number | null>(null);
  const deadlineRef = useRef<number>(Date.now() + durationMs);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const pickFreshWisdom = useCallback(
    (cycle: number, step: number): WisdomEntry => {
      const {category, preferredTags} = resolveOpeningContext(new Date());
      const history = coachSettingsRef.current?.wisdomHistory ?? [];
      const exclude = [...history, ...sessionShownRef.current];
      return selectWisdom(category, currentDate, `opening-popup:${cycle}:${step}`, exclude, {
        preferredTags,
        sessionSeed: `${launchSeed}:c${cycle}:s${step}`,
      });
    },
    [currentDate, launchSeed],
  );

  const [wisdom, setWisdom] = useState<WisdomEntry>(() => pickFreshWisdom(0, 0));

  const closePopup = useCallback(() => {
    setOpen(false);
  }, []);

  // If the user disables the popup or Smart Coach in settings, close immediately.
  useEffect(() => {
    if (!enabled && open) {
      setOpen(false);
    }
  }, [enabled, open]);

  // Record every displayed wisdom quote into history so subsequent launches stay fresh.
  useEffect(() => {
    if (!open || !wisdom?.id) return;
    if (!sessionShownRef.current.includes(wisdom.id)) {
      sessionShownRef.current = [...sessionShownRef.current.slice(-40), wisdom.id];
    }
    const current = coachSettingsRef.current;
    const prevHistory = current?.wisdomHistory ?? [];
    if (prevHistory[prevHistory.length - 1] !== wisdom.id) {
      onCoachSettingsRef.current(recordWisdomHistory(current, wisdom.id, 250));
    }
  }, [open, wisdom?.id]);

  // Auto-close countdown timer (default 60 seconds). Resets whenever the popup opens or rotates quote.
  useEffect(() => {
    if (!open) return;
    const totalMs = Math.max(15, durationSec) * 1000;
    deadlineRef.current = Date.now() + totalMs;
    setRemainingMs(totalMs);

    const interval = window.setInterval(() => {
      const left = deadlineRef.current - Date.now();
      if (left <= 0) {
        window.clearInterval(interval);
        setRemainingMs(0);
        setOpen(false);
      } else {
        setRemainingMs(left);
      }
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [open, openCycle, quoteStep, durationSec]);

  // Reopen with a fresh quote whenever the user leaves the app for >= 15s and opens it again.
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const stopResume = addAppResumeListener(() => {
      if (!enabledRef.current) return;
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (hiddenAt == null) return;
      if (Date.now() - hiddenAt < RESUME_MIN_AWAY_MS) return;

      setOpenCycle((prev) => {
        const nextCycle = prev + 1;
        setQuoteStep(0);
        setWisdom(pickFreshWisdom(nextCycle, 0));
        setOpen(true);
        return nextCycle;
      });
    });

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopResume();
    };
  }, [pickFreshWisdom]);

  // Keyboard Escape + Android hardware Back button dismissal.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePopup();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const unregisterBack = registerBackHandler(closePopup);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregisterBack();
    };
  }, [open, closePopup]);

  const handleNextWisdom = () => {
    const nextStep = quoteStep + 1;
    setQuoteStep(nextStep);
    setWisdom(pickFreshWisdom(openCycle, nextStep));
  };

  const isFavorite = useMemo(
    () => Boolean(coachSettings?.favoriteWisdomIds?.includes(wisdom.id)),
    [coachSettings?.favoriteWisdomIds, wisdom.id],
  );

  const handleToggleFavorite = () => {
    const wasFav = isFavorite;
    onCoachSettings(toggleFavoriteWisdom(coachSettings, wisdom.id));
    if (notify) {
      notify(
        wasFav
          ? isEn
            ? 'Removed from favorite wisdom'
            : 'أُزيلت الحكمة من المفضلة'
          : isEn
            ? 'Saved to favorite wisdom'
            : 'حُفظت الحكمة في المفضلة',
      );
    }
  };

  if (!open || !enabled) return null;

  const progressRatio = Math.max(0, Math.min(1, remainingMs / Math.max(1000, durationMs)));
  const remainingSec = Math.ceil(remainingMs / 1000);
  const quoteText = isEn ? wisdom.textEn : wisdom.textAr;
  const authorText = isEn ? wisdom.authorEn : wisdom.authorAr;
  const bookText = formatWisdomSource(wisdom, isEn);

  return (
    <div
      className="rb-wisdom-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePopup();
      }}
    >
      <div
        className="rb-wisdom-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rb-wisdom-popup-title"
        aria-describedby="rb-wisdom-popup-quote"
      >
        <div className="rb-wisdom-progress-track" aria-hidden="true">
          <div
            className="rb-wisdom-progress-fill"
            style={{transform: `scaleX(${progressRatio})`}}
          />
        </div>

        <div className="rb-wisdom-inner">
          <div className="rb-wisdom-header">
            <div className="rb-wisdom-brand">
              <span className="rb-wisdom-emblem" aria-hidden="true">
                <Sparkles size={20} />
              </span>
              <div className="rb-wisdom-titles">
                <h2 id="rb-wisdom-popup-title" className="rb-wisdom-title">
                  {isEn ? 'Daily Wisdom' : 'حكمة اليوم'}
                </h2>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              className="rb-wisdom-close-icon"
              aria-label={isEn ? 'Close wisdom popup' : 'إغلاق نافذة الحكمة'}
              onClick={closePopup}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className="rb-wisdom-body">
            <div className="rb-wisdom-ornament" aria-hidden="true">
              <Quote size={18} />
              <span className="rb-wisdom-ornament-line" />
            </div>

            <p id="rb-wisdom-popup-quote" className="rb-wisdom-quote">
              «{quoteText}»
            </p>

            <p className="rb-wisdom-cite">
              <span className="rb-wisdom-author">— {authorText}</span>
              {bookText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="rb-wisdom-book">{bookText}</span>
                </>
              )}
            </p>
          </div>

          <div className="rb-wisdom-timer-row">
            <span className="rb-wisdom-countdown" aria-live="off">
              <Clock size={14} aria-hidden="true" />
              <span>
                {isEn ? 'Closes automatically in' : 'تُغلق تلقائيًا خلال'}
              </span>
              <span className="rb-wisdom-countdown-num" data-testid="wisdom-popup-timer">
                {formatCountdown(remainingSec)}
              </span>
            </span>
          </div>

          <div className="rb-wisdom-actions">
            <button
              type="button"
              className="rb-wisdom-primary-btn"
              onClick={closePopup}
            >
              {isEn ? 'Close & Continue' : 'إغلاق والمتابعة'}
            </button>

            <button
              type="button"
              className="rb-wisdom-secondary-btn"
              onClick={handleNextWisdom}
              aria-label={isEn ? 'Show another wisdom quote' : 'عرض حكمة أخرى'}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{isEn ? 'Another' : 'حكمة أخرى'}</span>
            </button>

            <button
              type="button"
              className={`rb-wisdom-fav-btn${isFavorite ? ' is-fav' : ''}`}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? isEn
                    ? 'Remove from favorites'
                    : 'إزالة من المفضلة'
                  : isEn
                    ? 'Save to favorites'
                    : 'حفظ في المفضلة'
              }
              onClick={handleToggleFavorite}
            >
              <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
