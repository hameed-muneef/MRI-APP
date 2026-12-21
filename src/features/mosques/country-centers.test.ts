import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Meta = { countries: Record<string, { file: string; center: [number, number] }> };
const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8')) as Meta;

describe('country fallback centers', () => {
  // Countries with overseas territories used to get a center in the ocean (0 mosques nearby).
  it.each(['ID', 'NL', 'FR', 'GB', 'KZ', 'US', 'IN', 'DE', 'NG'])(
    '%s center is exactly a mosque in its data file',
    (cc) => {
      const c = meta.countries[cc];
      const rows = JSON.parse(readFileSync(`public/data/${c.file}`, 'utf8')) as [string, string, number, number][];
      expect(rows.some((r) => r[2] === c.center[0] && r[3] === c.center[1])).toBe(true);
    },
  );
});
