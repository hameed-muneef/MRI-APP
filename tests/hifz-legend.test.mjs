import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../src/views/quran/HifzMushafMode.tsx', import.meta.url), 'utf8');
test('legend has the four decided lines', () => {
  const m = src.match(/const BUTTON_LEGEND[^=]*= \[([\s\S]*?)\n\];/);
  assert.ok(m);
  assert.equal((m[1].match(/key:/g) || []).length, 4);
  for (const k of ['يقفل الجلسة', 'المرحلة اللي بعدها', 'تقلّب المصحف بس', 'المقرر السابق']) assert.ok(m[1].includes(k), k);
});
test('legend renders only inside the once-per-session tip', () => {
  const i = src.indexOf('{tip && <div className="hf-tip"');
  const j = src.indexOf('hf-legend');
  assert.ok(i > 0 && src.indexOf('<ul className="hf-legend"') > i);
  assert.equal((src.match(/className="hf-legend"/g) || []).length, 1);
  assert.ok(j > 0);
});
test('leave() is untouched (no confirm dialog)', () => {
  assert.doesNotMatch(src, /window\.confirm\(/);
});
