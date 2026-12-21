#!/usr/bin/env node
// البند 32: ميزانية تعليمات !important.
// تراكم 3,500+ تعليمة !important هو سبب الحاجة إلى !important جديدة فوقها في كل تعديل بصري.
// هذا الفحص لا يصلح الملفات، لكنه يوقف الزيادة: أي PR يزيد العدد الكلي يفشل،
// وأي PR يقلّله يحدّث خط الأساس بأمر `node scripts/check-css-budget.mjs --update`.
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';

const ROOT = process.cwd();
const BASELINE_PATH = join(ROOT, 'scripts', 'css-budget.json');
const SRC = join(ROOT, 'src');

function cssFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) out.push(...cssFiles(full));
    else if (entry.endsWith('.css')) out.push(full);
  }
  return out;
}

const counts = cssFiles(SRC).map(file => {
  const text = readFileSync(file, 'utf8');
  const matches = text.match(/!important/g);
  return {file: relative(ROOT, file), count: matches ? matches.length : 0};
}).filter(row => row.count > 0).sort((a, b) => b.count - a.count);

const total = counts.reduce((sum, row) => sum + row.count, 0);
const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));

console.log(`!important الآن: ${total} (خط الأساس: ${baseline.important}) في ${counts.length} ملفًا`);
console.log('أكبر 5 ملفات:');
for (const row of counts.slice(0, 5)) console.log(`  ${String(row.count).padStart(5)}  ${row.file}`);

if (process.argv.includes('--update')) {
  writeFileSync(BASELINE_PATH, JSON.stringify({important: total}, null, 2) + '\n');
  console.log(`\n✓ حُدّث خط الأساس إلى ${total}`);
  process.exit(0);
}

if (total > baseline.important) {
  console.error(`\n✗ زادت تعليمات !important بمقدار ${total - baseline.important}.`);
  console.error('أزل !important من التعديل الجديد (أو قلّل غيرها)، ولو كان لا بد منها فراجع السبب أولًا.');
  process.exit(1);
}
console.log('\n✓ لم تزد تعليمات !important عن خط الأساس');
