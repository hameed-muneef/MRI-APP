import {describe, expect, it} from 'vitest';
import {FOCUSABLE_SELECTOR, nextFocusIndex} from './useFocusTrap';

// The two shared modals (BottomSheet, LocationQuickModal) used to leave the focus
// outside the dialog. The DOM wiring cannot be exercised here (no jsdom in this repo),
// so the wrap-around arithmetic and the focusable set are covered as pure logic.
describe('modal focus trap', () => {
  it('walks forward and wraps from the last item to the first', () => {
    expect(nextFocusIndex(3, 0, false)).toBe(1);
    expect(nextFocusIndex(3, 1, false)).toBe(2);
    expect(nextFocusIndex(3, 2, false)).toBe(0);
  });

  it('walks backward and wraps from the first item to the last', () => {
    expect(nextFocusIndex(3, 0, true)).toBe(2);
    expect(nextFocusIndex(3, 2, true)).toBe(1);
    expect(nextFocusIndex(3, 1, true)).toBe(0);
  });

  it('enters the dialog when focus sits on the container itself', () => {
    // Tab from the dialog container goes to the first control, Shift+Tab to the last.
    expect(nextFocusIndex(4, -1, false)).toBe(0);
    expect(nextFocusIndex(4, -1, true)).toBe(3);
  });

  it('keeps focus on the only control of a one-control sheet', () => {
    expect(nextFocusIndex(1, 0, false)).toBe(0);
    expect(nextFocusIndex(1, 0, true)).toBe(0);
  });

  it('treats an index outside the list as "not inside the dialog"', () => {
    expect(nextFocusIndex(3, 7, false)).toBe(0);
    expect(nextFocusIndex(3, 7, true)).toBe(2);
  });

  it('reports nothing to focus for an empty dialog', () => {
    expect(nextFocusIndex(0, 0, false)).toBe(-1);
  });

  it('covers every kind of control the sheets render', () => {
    for (const selector of [
      'button:not([disabled])',
      'a[href]',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ]) {
      expect(FOCUSABLE_SELECTOR).toContain(selector);
    }
    expect(FOCUSABLE_SELECTOR).not.toContain('[tabindex]:not([tabindex="-1"])[tabindex="-1"]');
  });
});
