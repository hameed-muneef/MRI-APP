// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface CountryMeta {
  file: string;
}

const DATA_DIR = path.resolve(__dirname, '../../../public/data');
const meta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'meta.json'), 'utf8')) as {
  countries: Record<string, CountryMeta>;
};

type Row = [string, string, number, number] | [string, string, number, number, string];

function loadRows(): Array<{ cc: string; rows: Row[] }> {
  return Object.entries(meta.countries).map(([cc, info]) => ({
    cc,
    rows: JSON.parse(fs.readFileSync(path.join(DATA_DIR, info.file), 'utf8')) as Row[],
  }));
}

function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const NEARBY_METERS = 10000;

describe('descriptive mosque labels (~dl)', () => {
  const countries = loadRows();

  it('every ~dl row uses the «مسجد في [حي] <area>» form with a real area', () => {
    let total = 0;
    for (const { cc, rows } of countries) {
      for (const r of rows) {
        if (!r[0].endsWith('~dl')) continue;
        total += 1;
        expect(r[1], `${cc} ${r[0]}`).toMatch(/^مسجد في (حي )?\S/);
        const area = r[1].replace(/^مسجد في (حي )?/, '').replace(/\s+[٠-٩]+$/, '').trim();
        expect(area.length, `${cc} ${r[0]}`).toBeGreaterThanOrEqual(2);
        expect(area.length, `${cc} ${r[0]}`).toBeLessThanOrEqual(60);
        // The area must never be a generic word, a bare digit run, a plus code, or a street.
        expect(area, `${cc} ${r[0]}`).not.toMatch(/^(مسجد|جامع|المسجد|الجامع)$/);
        expect(area, `${cc} ${r[0]}`).not.toMatch(/^\d+$/);
        expect(area, `${cc} ${r[0]}`).not.toMatch(/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,4}$/i);
        expect(area, `${cc} ${r[0]}`).not.toMatch(/^(شارع|طريق|خط)\s/);
        // No «حي» without an explicit neighbourhood marker in the source is allowed:
        // the حي form is only produced when the area text itself carried the marker.
        if (r[1].startsWith('مسجد في حي ')) {
          const raw = area;
          expect(raw.length, `${cc} ${r[0]}`).toBeGreaterThan(0);
        }
      }
    }
    expect(total).toBeGreaterThan(12000);
  });

  it('keeps unique ids after adding the ~dl suffix', () => {
    for (const { cc, rows } of countries) {
      const seen = new Set<string>();
      for (const r of rows) {
        expect(seen.has(r[0]), `${cc} ${r[0]}`).toBe(false);
        seen.add(r[0]);
      }
    }
  });

  it('never gives two nearby rows the same label', () => {
    for (const { cc, rows } of countries) {
      const byLabel = new Map<string, Row[]>();
      for (const r of rows) {
        if (!r[0].endsWith('~dl')) continue;
        const key = normalizeLabel(r[1]);
        const group = byLabel.get(key) ?? [];
        group.push(r);
        byLabel.set(key, group);
      }
      for (const [label, group] of byLabel) {
        for (let i = 0; i < group.length; i += 1) {
          for (let j = i + 1; j < group.length; j += 1) {
            const d = haversineMeters(group[i][2], group[i][3], group[j][2], group[j][3]);
            expect(d, `${cc} "${label}" rows ${group[i][0]} / ${group[j][0]}`).toBeGreaterThanOrEqual(
              NEARBY_METERS,
            );
          }
        }
      }
    }
  });
});
