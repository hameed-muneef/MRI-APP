import {describe, expect, it} from 'vitest';
import {deferPastQuietHours, quietHoursSpanMinutes} from './quiet-hours-defer';

// ساعات الهدوء تؤجل ولا تحذف: النهاية نفسها داخل النافذة، فالموعد المؤجل هو أول دقيقة بعدها.

const at = (hours: number, minutes = 0) => new Date(2026, 11, 20, hours, minutes, 0, 0);
const quiet = (start: string, end: string, enabled = true) => ({quiet_hours: {enabled, start, end}});

describe('deferPastQuietHours', () => {
  it('leaves a time outside the window untouched', () => {
    const settings = quiet('22:00', '06:00');
    expect(deferPastQuietHours(settings, at(12, 0)).getTime()).toBe(at(12, 0).getTime());
  });

  it('moves a time inside a same-day window to the first minute after it', () => {
    const settings = quiet('13:00', '15:00');
    expect(deferPastQuietHours(settings, at(14, 0)).getTime()).toBe(at(15, 1).getTime());
    expect(deferPastQuietHours(settings, at(15, 0)).getTime()).toBe(at(15, 1).getTime());
  });

  it('moves a time inside a window that crosses midnight to the next morning', () => {
    const settings = quiet('22:00', '06:00');
    expect(deferPastQuietHours(settings, at(23, 30)).getTime()).toBe(new Date(2026, 11, 21, 6, 1).getTime());
    expect(deferPastQuietHours(settings, at(5, 59)).getTime()).toBe(at(6, 1).getTime());
    expect(deferPastQuietHours(settings, at(6, 0)).getTime()).toBe(at(6, 1).getTime());
  });

  it('is a no-op when quiet hours are switched off', () => {
    const settings = quiet('22:00', '06:00', false);
    expect(deferPastQuietHours(settings, at(23, 30)).getTime()).toBe(at(23, 30).getTime());
    expect(quietHoursSpanMinutes(settings)).toBe(0);
  });

  it('measures the window span, including the end minute and the midnight wrap', () => {
    expect(quietHoursSpanMinutes(quiet('13:00', '15:00'))).toBe(121);
    expect(quietHoursSpanMinutes(quiet('22:00', '06:00'))).toBe(481);
    expect(quietHoursSpanMinutes({})).toBe(0);
  });

  it('terminates on a window that covers the whole day', () => {
    const settings = quiet('00:00', '23:59');
    const deferred = deferPastQuietHours(settings, at(12, 0));
    expect(deferred.getTime()).toBeGreaterThan(at(12, 0).getTime());
  });
});
