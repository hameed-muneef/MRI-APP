import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import OpeningWisdomPopup, {formatCountdown, resolveOpeningContext} from './OpeningWisdomPopup';
import {parseStoredState} from '../state-schema';
import {
  DEFAULT_COACH_PREFERENCES,
  resolveCoachPreferences,
  setSuggestionsEnabled,
  updateCoachPreferences,
  type CoachSettings,
} from './types';

describe('OpeningWisdomPopup preferences & rendering', () => {
  it('enables opening wisdom popup by default with a 60-second (1-minute) duration', () => {
    expect(DEFAULT_COACH_PREFERENCES.wisdomPopupOnLaunch).toBe(true);
    expect(DEFAULT_COACH_PREFERENCES.wisdomPopupDurationSec).toBe(60);

    const resolved = resolveCoachPreferences(undefined);
    expect(resolved.wisdomPopupOnLaunch).toBe(true);
    expect(resolved.wisdomPopupDurationSec).toBe(60);
  });

  it('clamps custom popup durations safely between 15 and 180 seconds', () => {
    const tooShort = resolveCoachPreferences({
      globalEnabled: true,
      preferences: {wisdomPopupDurationSec: 3},
    });
    expect(tooShort.wisdomPopupDurationSec).toBe(15);

    const tooLong = resolveCoachPreferences({
      globalEnabled: true,
      preferences: {wisdomPopupDurationSec: 999},
    });
    expect(tooLong.wisdomPopupDurationSec).toBe(180);

    const custom = resolveCoachPreferences({
      globalEnabled: true,
      preferences: {wisdomPopupDurationSec: 120},
    });
    expect(custom.wisdomPopupDurationSec).toBe(120);
  });

  it('formats countdown cleanly as M:SS', () => {
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(59)).toBe('0:59');
    expect(formatCountdown(5)).toBe('0:05');
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(-4)).toBe('0:00');
    expect(formatCountdown(120)).toBe('2:00');
  });

  it('chooses time-of-day and Friday contextual tags accurately', () => {
    // 2026-04-17 is a Friday
    const fridayMorning = resolveOpeningContext(new Date(2026, 3, 17, 8, 30));
    expect(fridayMorning.category).toBe('season');
    expect(fridayMorning.preferredTags).toContain('friday');
    expect(fridayMorning.preferredTags).toContain('morning');

    // 2026-04-18 is Saturday morning
    const satMorning = resolveOpeningContext(new Date(2026, 3, 18, 9, 0));
    expect(satMorning.category).toBe('planning');
    expect(satMorning.preferredTags).toContain('morning');

    const satMidday = resolveOpeningContext(new Date(2026, 3, 18, 14, 0));
    expect(satMidday.category).toBe('peak');
    expect(satMidday.preferredTags).toContain('midday');

    const satNight = resolveOpeningContext(new Date(2026, 3, 18, 22, 30));
    expect(satNight.category).toBe('reflection');
    expect(satNight.preferredTags).toContain('night');
  });

  it('renders dialog with wisdom quote, close controls, and default 1:00 timer when enabled', () => {
    const html = renderToStaticMarkup(
      <OpeningWisdomPopup
        coachSettings={{globalEnabled: true}}
        onCoachSettings={() => {}}
        currentDate="2026-04-18"
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('حكمة اليوم');
    expect(html).not.toContain('المدرّب الذكي');
    expect(html).not.toContain('وقفة قصيرة قبل أن تبدأ');
    expect(html).toContain('إغلاق والمتابعة');
    expect(html).toContain('إغلاق نافذة الحكمة');
    expect(html).toContain('1:00');
  });

  it('renders nothing when wisdomPopupOnLaunch is turned off, dailyWisdom is off, or Smart Coach is paused', () => {
    const popupOff: CoachSettings = updateCoachPreferences(
      {globalEnabled: true},
      {wisdomPopupOnLaunch: false},
    );
    expect(
      renderToStaticMarkup(
        <OpeningWisdomPopup
          coachSettings={popupOff}
          onCoachSettings={() => {}}
          currentDate="2026-04-18"
        />,
      ),
    ).toBe('');

    const wisdomOff: CoachSettings = updateCoachPreferences(
      {globalEnabled: true},
      {dailyWisdom: false},
    );
    expect(
      renderToStaticMarkup(
        <OpeningWisdomPopup
          coachSettings={wisdomOff}
          onCoachSettings={() => {}}
          currentDate="2026-04-18"
        />,
      ),
    ).toBe('');

    const coachPaused = setSuggestionsEnabled({globalEnabled: true}, false, '2026-04-18');
    expect(
      renderToStaticMarkup(
        <OpeningWisdomPopup
          coachSettings={coachPaused}
          onCoachSettings={() => {}}
          currentDate="2026-04-18"
        />,
      ),
    ).toBe('');
  });

  it('persists wisdomPopupOnLaunch and wisdomPopupDurationSec through storedStateSchema without stripping', () => {
    const raw = JSON.stringify({
      coachSettings: {
        globalEnabled: true,
        preferences: {
          wisdomPopupOnLaunch: false,
          wisdomPopupDurationSec: 120,
        },
      },
    });
    const parsed = parseStoredState(raw);
    expect(parsed.coachSettings?.preferences?.wisdomPopupOnLaunch).toBe(false);
    expect(parsed.coachSettings?.preferences?.wisdomPopupDurationSec).toBe(120);
  });
});
