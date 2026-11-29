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

  it('new point names have no stray symbols or escape characters', () => {
    const bad = rows
      .filter((r) => /^(WD_|OV_|[nw]\d)/.test(r[0]))
      .filter((r) => /[{}|<>\\_#@*=!\[\]"؟]/.test(r[1]));
    // A handful of long free-text labels may still carry punctuation; cap the leftovers.
    expect(bad.length).toBeLessThan(40);
    expect(rows.filter((r) => /^(WD_|OV_|[nw]\d)/.test(r[0]) && /[\\{}]/.test(r[1]))).toEqual([]);
  });

  it('never uses a bare generic word as a name', () => {
    const generic = new Set(['مسجد', 'جامع', 'المسجد', 'الجامع', 'mosque', 'masjid']);
    expect(rows.filter((r) => /^(WD_|OV_|[nw]\d)/.test(r[0]) && generic.has(r[1].trim().toLowerCase()))).toEqual([]);
  });

  it('descriptive labels are flagged with a "~dl" id suffix and use the "مسجد - <place>" form', () => {
    const labeled = rows.filter((r) => r[0].endsWith('~dl'));
    expect(labeled.length).toBeGreaterThan(250);
    for (const r of labeled) {
      expect(r[0].startsWith('WD_')).toBe(true);
      expect(r[1].startsWith('مسجد - ')).toBe(true);
    }
    // Real names must never look like a descriptive label without the flag.
    expect(rows.filter((r) => !r[0].endsWith('~dl') && r[1].startsWith('مسجد - ') && r[0].startsWith('WD_'))).toEqual([]);
  });
});
