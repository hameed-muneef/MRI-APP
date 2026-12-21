import { describe, expect, it } from 'vitest';
import { describeLocationSource, toArabicDigits } from './location-source';

describe('describeLocationSource', () => {
  it('لا يقول شيئًا قبل تحديد الموقع', () => {
    expect(describeLocationSource({ source: null })).toBeNull();
  });

  it('يعرض المصدر والدقة لموقع الجهاز', () => {
    expect(describeLocationSource({ source: 'device', accuracy: 20 })).toBe('الموقع: GPS · دقة ±20 م');
    expect(describeLocationSource({ source: 'device', accuracy: 7.6 })).toBe('الموقع: GPS · دقة ±8 م');
    expect(describeLocationSource({ source: 'device', accuracy: 1500 })).toBe('الموقع: GPS · دقة ±1.5 كم');
  });

  it('يعرض الموقع بدون دقة لو الجهاز ما رجّعش دقة', () => {
    expect(describeLocationSource({ source: 'device', accuracy: 0 })).toBe('الموقع: GPS');
    expect(describeLocationSource({ source: 'device' })).toBe('الموقع: GPS');
    expect(describeLocationSource({ source: 'device', accuracy: Number.NaN })).toBe('الموقع: GPS');
  });

  it('يقول إن المسافات محسوبة من المدينة اليدوية', () => {
    expect(describeLocationSource({ source: 'manual', label: 'القاهرة، مصر' })).toBe('محسوبة من: القاهرة، مصر');
    expect(describeLocationSource({ source: 'manual', label: '  ' })).toBe('محسوبة من: مدينة مختارة');
    expect(describeLocationSource({ source: 'manual' })).toBe('محسوبة من: مدينة مختارة');
  });
});

describe('toArabicDigits', () => {
  it('يحوّل الأرقام والفاصل', () => {
    expect(toArabicDigits('20')).toBe('20');
    expect(toArabicDigits('1.5')).toBe('1.5');
  });
});
