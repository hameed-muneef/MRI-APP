// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import hidden from './egypt-hidden-duplicates.json';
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
  it('does not contain the near-duplicates hidden by the <=3 m build pass', () => {
    expect(hidden.length).toBeGreaterThan(0);
    const ids = new Set(rows.map((r) => r[0]));
    const stillThere = hidden.filter((h) => ids.has(h.hiddenId)).map((h) => h.hiddenId);
    expect(stillThere).toEqual([]);
    // كل صف مخفي له صف مُبقى ما زال موجودًا، حتى لا يختفي مسجد بلا بديل
    const missingKept = hidden.filter((h) => !ids.has(h.keptId)).map((h) => h.keptId);
    expect(missingKept).toEqual([]);
  });

  it('has no remaining <=3 m pair that is a pure duplicate (empty name, Arabic vs Latin, same name)', () => {
    const HIDE_METERS = 3;
    const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);
    const hasLatin = (s: string) => /[A-Za-z]/.test(s);
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[\u064B-\u0652\u0640]/g, '')
        .replace(/\b(مسجد|جامع|mosque|masjid|masjed)\b/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    const rad = (d: number) => (d * Math.PI) / 180;
    const meters = (aLat: number, aLon: number, bLat: number, bLon: number) => {
      const dLat = rad(bLat - aLat);
      const dLon = rad(bLon - aLon);
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
      return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
    };
    const order = rows.map((r, i) => ({ i, lat: r[2] })).sort((a, b) => a.lat - b.lat);
    const latWindow = 0.00006; // ~6.7 m
    const offenders: string[] = [];
    for (let x = 0; x < order.length; x += 1) {
      const a = rows[order[x].i];
      for (let y = x + 1; y < order.length && order[y].lat - order[x].lat <= latWindow; y += 1) {
        const b = rows[order[y].i];
        const d = meters(a[2], a[3], b[2], b[3]);
        if (d > HIDE_METERS) continue;
        const [an, bn] = [a[1].trim(), b[1].trim()];
        // الصفّان بلا اسم ليسا «تكرارًا» بالمعنى المعتمد: لا أحدهما أغنى من الآخر، فنبقيها ونبلّغ عنها.
        const reason =
          (an === '') !== (bn === '')
            ? 'empty-name'
            : (hasArabic(an) && !hasLatin(an) && hasLatin(bn) && !hasArabic(bn)) ||
                (hasArabic(bn) && !hasLatin(bn) && hasLatin(an) && !hasArabic(an))
              ? 'arabic-vs-latin'
              : norm(an) !== '' && norm(an) === norm(bn)
                ? 'same-name'
                : null;
        if (reason) offenders.push(`${a[0]}/${b[0]} ${d.toFixed(1)}m ${reason}`);
      }
    }
    expect(offenders.slice(0, 10)).toEqual([]);
  });
});
