import { describe, expect, it } from 'vitest';
import { QIBLA_CITIES, searchCities } from './qibla-cities';
import { localizedPlaceName } from '../i18n/display-names';

describe('city search and labels', () => {
  it('finds a city by its English name', () => {
    expect(searchCities('cairo')[0]?.name).toBe('القاهرة');
  });

  it('still finds a city by its Arabic name', () => {
    expect(searchCities('القاهرة')[0]?.name).toBe('القاهرة');
  });

  it('finds a city by its English country', () => {
    expect(searchCities('egypt').some((c) => c.name === 'القاهرة')).toBe(true);
  });

  it('gives every bundled city an English label', () => {
    expect(QIBLA_CITIES.every((c) => Boolean(c.nameEn) && Boolean(c.countryEn))).toBe(true);
  });

  it('localizes the stored manual label without losing the Arabic one', () => {
    expect(localizedPlaceName('القاهرة، مصر', true)).toBe('Cairo, Egypt');
    expect(localizedPlaceName('القاهرة، مصر', false)).toBe('القاهرة، مصر');
  });
});
