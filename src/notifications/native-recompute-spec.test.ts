import {describe, expect, it} from 'vitest';
import {buildNativeRecomputeSpec, NATIVE_RECOMPUTE_SPEC_VERSION} from './native-recompute-spec';
import {DEFAULT_NOTIFICATION_PREFERENCE} from './types';

const loc = {latitude: 30.0444, longitude: 31.2357, label: 'Cairo'} as never;
const prefs = () => JSON.parse(JSON.stringify(DEFAULT_NOTIFICATION_PREFERENCE));

describe('buildNativeRecomputeSpec', () => {
  it('carries version, location, method, madhab, adjustments, quiet-hours fields and per-prayer settings', () => {
    const p = prefs();
    p.prayer_settings['الفجر'].adjust_minutes = 4;
    p.prayer_settings['العصر'].adhan_type = 'silent';
    p.quiet_hours = {enabled: true, start: '23:00', end: '04:00'};
    const s = buildNativeRecomputeSpec({location: loc, prefs: p, method: 'Egyptian', madhab: 'Hanafi'})!;
    expect(s.v).toBe(NATIVE_RECOMPUTE_SPEC_VERSION);
    expect(s).toMatchObject({lat: 30.0444, lon: 31.2357, method: 'Egyptian', hanafi: true});
    expect(s.adjust.Fajr).toBe(4);
    expect(s.prayers.Asr.type).toBe('silent');
    expect(s.prayers.Fajr.nameAr).toBe('الفجر');
    // الأذان مستثنى من ساعات الهدوء: المخطط يحمل النافذة لكنه لا يطلب كتمًا.
    expect(s.quiet).toEqual({enabled: false, start: '23:00', end: '04:00'});
    expect(Object.keys(s.prayers)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    // قاعدة خطوط العرض العالية تصل للمسلَّح: الافتراضي سُبع الليل، والاختيار يُرمَّز برقم.
    expect(s.highLat).toBe(0); // auto
    expect(s.v).toBe(2);
  });

  it('returns null (native stays idle) when master, DND or the prayer category blocks scheduling', () => {
    const a = prefs(); a.global_enabled = false;
    const b = prefs(); b.dnd_enabled = true;
    const c = prefs(); c.categories.prayer = false;
    for (const p of [a, b, c]) expect(buildNativeRecomputeSpec({location: loc, prefs: p})).toBeNull();
  });

  it('maps the chosen high-latitude rule to the native code (0 auto, 1 seventh, 2 middle, 3 angle)', () => {
    const code = (highLatitude: 'auto' | 'seventh' | 'middle' | 'angle') =>
      buildNativeRecomputeSpec({location: {latitude: 30.0444, longitude: 31.2357, label: 'Cairo', highLatitude} as never, prefs: prefs()})!.highLat;
    expect(code('auto')).toBe(0);
    expect(code('seventh')).toBe(1);
    expect(code('middle')).toBe(2);
    expect(code('angle')).toBe(3);
  });

  it('returns null for a non-finite location', () => {
    expect(buildNativeRecomputeSpec({location: {latitude: NaN, longitude: 1} as never, prefs: prefs()})).toBeNull();
  });
});
