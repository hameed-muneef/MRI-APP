// Recompute meta.json country centers from the shipped data files (no data files change).
// Usage: node scripts/mosques-build/refresh-centers.mjs
import fs from 'node:fs';
import path from 'node:path';
import { denseCenter } from './dense-center.mjs';
const dir = path.resolve('public/data');
const metaPath = path.join(dir, 'meta.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
let changed = 0;
for (const c of Object.values(meta.countries)) {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, c.file), 'utf8'));
  const ctr = denseCenter(rows.map((r) => [r[2], r[3]]));
  if (ctr) { c.center = ctr; changed++; }
}
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
console.log(`updated ${changed} countries`);
