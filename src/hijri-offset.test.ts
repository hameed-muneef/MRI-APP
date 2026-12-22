import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hijriDate } from './hijri';
import {
  getHijriOffset,
  hijriDateWithOffset,
  resetHijriOffsetForTests,
  setHijriOffsetSource,
  subscribeHijriOffset,
} from './hijri-offset';
import { formatReflectionDateAr } from './features/reflection/muhasabah-store';

// تعديل الرؤية المحفوظ في إعدادات المدرّب كان يُطبَّق في بعض الشاشات ويُتجاهل في غيرها،
// فيظهر تاريخان هجريان مختلفان لليوم نفسه. هذه الاختبارات تثبت أن المصدر واحد.

const DAY = '2026-03-20';

describe('hijri offset source', () => {
  beforeEach(() => {
    resetHijriOffsetForTests();
  });

  it('starts at zero when the user never set an offset', () => {
    expect(getHijriOffset()).toBe(0);
    expect(hijriDateWithOffset(DAY, 'en')).toBe(hijriDate(DAY, 'en', 0));
  });

  it('publishes the stored offset and every reader sees the same date', () => {
    setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: 1 });
    expect(getHijriOffset()).toBe(1);
    expect(hijriDateWithOffset(DAY, 'en')).toBe(hijriDate(DAY, 'en', 1));
    expect(hijriDateWithOffset(DAY, 'en')).not.toBe(hijriDate(DAY, 'en', 0));
  });

  it('clamps anything outside -2..+2 the same way the setting does', () => {
    expect(setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: 9 })).toBe(2);
    expect(setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: -7 })).toBe(-2);
    expect(setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: 0.4 })).toBe(0);
    expect(setHijriOffsetSource(undefined)).toBe(0);
  });

  it('notifies readers only when the value really changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHijriOffset(listener);
    setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: 1 });
    setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setHijriOffsetSource({ globalEnabled: true, hijriOffsetDays: -1 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('drives the reflection date formatter, which used to ignore the offset', () => {
    const day = new Date(`${DAY}T12:00:00`);
    const withoutOffset = formatReflectionDateAr(DAY, 'en');
    setHijriOffsetSource({globalEnabled: true, hijriOffsetDays: 1});
    const withOffset = formatReflectionDateAr(DAY, 'en');
    expect(withOffset).toContain(hijriDate(day, 'en', 1)!);
    expect(withOffset).not.toBe(withoutOffset);
  });
});
