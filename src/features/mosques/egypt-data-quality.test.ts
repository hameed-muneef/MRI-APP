// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import removed from './egypt-removed-ids.json';

const rows = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../public/data/eg.json'), 'utf8')) as Array<[string, string, number, number]>;

describe('Egypt mosque data quality', () => {
  it('does not contain the 157 points rejected by the water / no-building-or-road check', () => {
    // 8 fell inside OSM water polygons, 149 had no OSM building or road within ~250 m.
    expect(removed.length).toBe(157);
    const ids = new Set(rows.map((r) => r[0]));
    expect(removed.filter((id) => ids.has(id))).toEqual([]);
  });

  it('new points (WD_, OV_, OSM n/w ids) have valid, unique, in-range coordinates', () => {
    const seen = new Set<string>();
    for (const [id, , lat, lon] of rows.filter((r) => /^(WD_|OV_|[nw]\d)/.test(r[0]))) {
      expect(Number.isFinite(lat) && Number.isFinite(lon)).toBe(true);
      expect(lat).toBeGreaterThan(21.9);
      expect(lat).toBeLessThan(31.8);
      expect(lon).toBeGreaterThan(24.6);
      expect(lon).toBeLessThan(36.95);
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  });
});
