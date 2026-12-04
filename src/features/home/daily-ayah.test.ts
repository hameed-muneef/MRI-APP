import {describe, expect, it} from 'vitest';
import {DAILY_AYAH_COUNT, DAILY_AYAH_SOURCE, dailyAyah} from './daily-ayah';

describe('آية اليوم', () => {
  it('تحتوي ٦٤ آية بمصدر معتمد ونصوص غير فارغة', () => {
    expect(DAILY_AYAH_COUNT).toBe(64);
    expect(DAILY_AYAH_SOURCE).toContain('مجمع الملك فهد');
  });

  it('لكل آية مرجع بالصيغة «السورة: رقم» بلا تكرار', () => {
    const refs = new Set<string>();
    for (let offset = 0; offset < DAILY_AYAH_COUNT; offset++) {
      const entry = dailyAyah(new Date(2026, 0, 1 + offset));
      expect(entry.text.trim().length).toBeGreaterThan(10);
      expect(entry.ref).toMatch(/^.+: [٠-٩]+$/);
      expect(entry.surah.length).toBeGreaterThanOrEqual(1);
      refs.add(entry.ref);
    }
    expect(refs.size).toBe(DAILY_AYAH_COUNT);
  });

  it('ثابتة خلال اليوم ومتغيرة بين الأيام وتدور بعد ٦٤ يومًا', () => {
    const morning = dailyAyah(new Date(2026, 4, 10, 6, 30));
    const night = dailyAyah(new Date(2026, 4, 10, 23, 45));
    const nextDay = dailyAyah(new Date(2026, 4, 11, 9, 0));
    expect(morning.ref).toBe(night.ref);
    expect(nextDay.ref).not.toBe(morning.ref);
    expect(dailyAyah(new Date(2026, 4, 10 + DAILY_AYAH_COUNT)).ref).toBe(morning.ref);
  });

  it('تتجاوز حدود السنة بلا خطأ', () => {
    expect(dailyAyah(new Date(2026, 11, 31)).ref).toMatch(/^.+: [٠-٩]+$/);
    expect(dailyAyah(new Date(2028, 1, 29)).ref).toMatch(/^.+: [٠-٩]+$/);
  });
});
