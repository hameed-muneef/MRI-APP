// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalFileProvider } from './provider';

const dir = path.resolve(__dirname, '../../../public/data');

function stubFetch(log: string[]) {
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.replace('/data/', '');
    log.push(file);
    const fp = path.join(dir, file);
    if (!fs.existsSync(fp)) return new Response('nf', { status: 404 });
    return new Response(fs.readFileSync(fp), { status: 200 });
  });
}

describe('border country selection (real data)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Cairo: single country, no extra country file loaded', async () => {
    const log: string[] = [];
    stubFetch(log);
    const p = new LocalFileProvider('/data');
    const r = await p.findNearby(30.0444, 31.2357, 3000, 50);
    expect(r.countryCode).toBe('EG');
    expect(r.mosques.length).toBeGreaterThan(0);
    expect(log.filter((f) => f !== 'meta.json')).toEqual(['eg.json']);
    p.dispose();
  });

  it('Taba: merges Egypt and Jordan results by distance', async () => {
    const log: string[] = [];
    stubFetch(log);
    const p = new LocalFileProvider('/data');
    const r = await p.findNearby(29.4925, 34.8967, 15000, 200);
    const meta = await p.getMeta();
    expect(meta.countries.EG).toBeDefined();
    expect(log).toContain('eg.json');
    const d = r.mosques.map((m) => m.distanceMeters);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    // The Egyptian side is no longer dropped when Jordan ranks first.
    const eg = JSON.parse(fs.readFileSync(path.join(dir, 'eg.json'), 'utf8')) as Array<[string, string, number, number]>;
    const egIds = new Set(eg.map((t) => t[0]));
    expect(r.mosques.some((m) => egIds.has(m.id))).toBe(true);
    p.dispose();
  });

  it('Aqaba: nearest mosque is within a few km and results are sorted', async () => {
    stubFetch([]);
    const p = new LocalFileProvider('/data');
    const r = await p.findNearby(29.5320, 35.0063, 5000, 50);
    expect(r.mosques.length).toBeGreaterThan(0);
    expect(r.mosques[0].distanceMeters).toBeLessThan(2000);
    p.dispose();
  });

  it('Rafah: returns mosques, sorted by distance', async () => {
    stubFetch([]);
    const p = new LocalFileProvider('/data');
    const r = await p.findNearby(31.2969, 34.2435, 5000, 50);
    expect(r.mosques.length).toBeGreaterThan(0);
    const d = r.mosques.map((m) => m.distanceMeters);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    p.dispose();
  });
});
