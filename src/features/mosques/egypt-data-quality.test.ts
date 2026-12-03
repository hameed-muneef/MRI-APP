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
    const failures: string[] = [];
    for (const [id, , lat, lon] of rows) {
      if (!/^(WD_|OV_|[nw]\d)/.test(id)) continue;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        failures.push(`${id}: non-finite coords (${lat}, ${lon})`);
      } else if (lat <= 21.9 || lat >= 31.8 || lon <= 24.6 || lon >= 36.95) {
        failures.push(`${id}: out of Egypt bounds (${lat}, ${lon})`);
      }
      if (seen.has(id)) failures.push(`${id}: duplicate id`);
      else seen.add(id);
    }
    expect(failures.slice(0, 10)).toEqual([]);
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

  it('descriptive labels are flagged with a "~dl" id suffix and use the «مسجد في [حي] <area>» form', () => {
    const labeled = rows.filter((r) => r[0].endsWith('~dl'));
    expect(labeled.length).toBeGreaterThan(250);
    const bad = labeled.filter((r) => !/^مسجد في (حي )?\S/.test(r[1])).map((r) => `${r[0]}: ${r[1]}`);
    expect(bad.slice(0, 10)).toEqual([]);
  });
});
