import {describe, expect, it} from 'vitest';
import {arabicSurahType} from './content';

describe('arabicSurahType', () => {
  it('keeps Arabic values as they are', () => { expect(arabicSurahType('مكية')).toBe('مكية'); });
  it('translates English values', () => { expect(arabicSurahType('Meccan')).toBe('مكية'); expect(arabicSurahType(' medinan ')).toBe('مدنية'); });
  it('returns empty for undefined', () => { expect(arabicSurahType(undefined)).toBe(''); });
});
