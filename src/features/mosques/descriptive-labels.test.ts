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
    const failures: string[] = [];
    const genericRe = /^(مسجد|جامع|المسجد|الجامع)$/;
    const digitsRe = /^\d+$/;
    const plusCodeRe = /^[A-Z0-9]{4,8}\+[A-Z0-9]{2,4}$/i;
    const streetRe = /^(شارع|طريق|خط)\s/;
    const formRe = /^مسجد في (حي )?\S/;
    for (const { cc, rows } of countries) {
      for (const r of rows) {
        if (!r[0].endsWith('~dl')) continue;
        total += 1;
        if (!formRe.test(r[1])) {
          failures.push(`${cc} ${r[0]}: bad form "${r[1]}"`);
          continue;
        }
        const area = r[1].replace(/^مسجد في (حي )?/, '').replace(/\s+[٠-٩]+$/, '').trim();
        if (area.length < 2 || area.length > 60) {
          failures.push(`${cc} ${r[0]}: area length ${area.length}`);
        } else if (genericRe.test(area) || digitsRe.test(area) || plusCodeRe.test(area) || streetRe.test(area)) {
          failures.push(`${cc} ${r[0]}: disallowed area "${area}"`);
        }
      }
    }
    expect(failures.slice(0, 10)).toEqual([]);
    expect(total).toBeGreaterThan(12000);
  });

  it('keeps unique ids after adding the ~dl suffix', () => {
    const duplicates: string[] = [];
    for (const { cc, rows } of countries) {
      const seen = new Set<string>();
      for (const r of rows) {
        if (seen.has(r[0])) duplicates.push(`${cc} ${r[0]}`);
        else seen.add(r[0]);
      }
    }
    expect(duplicates.slice(0, 10)).toEqual([]);
  });

  it('never gives two nearby rows the same label', () => {
    const collisions: string[] = [];
    for (const { cc, rows } of countries) {
      const byLabel = new Map<string, Row[]>();
      for (const r of rows) {
        if (!r[0].endsWith('~dl')) continue;
        const key = normalizeLabel(r[1]);
        const group = byLabel.get(key);
        if (group) group.push(r);
        else byLabel.set(key, [r]);
      }
      for (const [label, group] of byLabel) {
        for (let i = 0; i < group.length; i += 1) {
          for (let j = i + 1; j < group.length; j += 1) {
            const d = haversineMeters(group[i][2], group[i][3], group[j][2], group[j][3]);
            if (d < NEARBY_METERS) {
              collisions.push(`${cc} "${label}" rows ${group[i][0]} / ${group[j][0]} (${Math.round(d)}m)`);
            }
          }
        }
      }
    }
    expect(collisions.slice(0, 10)).toEqual([]);
  });
});
