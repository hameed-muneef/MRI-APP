#!/usr/bin/env node
// البند 15: ميزانية حجم الحزمة.
// يفشل البناء إذا تجاوز أي ملف JS في dist الحد (افتراضيًا 420 kB قبل الضغط)،
// حتى لا يتسلل تضخّم جديد بصمت. شغّله بعد البناء: npm run check:bundle
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

// الحد نزل من 700 لـ420 kB بعد ما الـentry نزل من 678 لـ377 kB (فصل constants عن شاشات كاملة).
const BUDGET_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 420);
const dir = join(process.cwd(), 'dist', 'assets');

let files;
try {
  files = readdirSync(dir).filter(name => name.endsWith('.js'));
} catch {
  console.error(`لم أجد ${dir}. شغّل البناء أولًا.`);
  process.exit(1);
}
if (files.length === 0) {
  console.error(`لا ملفات JS في ${dir}. شغّل البناء أولًا.`);
  process.exit(1);
}

const rows = files.map(name => {
  const path = join(dir, name);
  const bytes = statSync(path).size;
  const gzip = gzipSync(readFileSync(path)).length;
  return {name, bytes, gzip};
}).sort((a, b) => b.bytes - a.bytes);

const kb = n => (n / 1024).toFixed(1);
console.log(`ميزانية الحزمة: ${BUDGET_KB} kB لكل ملف JS (قبل الضغط)\n`);
console.log('أكبر 10 ملفات:');
for (const row of rows.slice(0, 10)) {
  console.log(`  ${kb(row.bytes).padStart(8)} kB  (${kb(row.gzip).padStart(7)} gzip)  ${row.name}`);
}

const over = rows.filter(row => row.bytes / 1024 > BUDGET_KB);
if (over.length > 0) {
  console.error(`\n✗ ${over.length} ملف تجاوز الميزانية:`);
  for (const row of over) console.error(`  ${row.name}: ${kb(row.bytes)} kB > ${BUDGET_KB} kB`);
  console.error('\nقلّل الحجم (import ديناميكي أو manualChunks) أو ارفع BUNDLE_BUDGET_KB بقرار مكتوب.');
  process.exit(1);
}
console.log(`\n✓ كل ملفات JS داخل ${BUDGET_KB} kB`);
