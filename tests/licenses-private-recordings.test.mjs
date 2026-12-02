import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const view = readFileSync('src/features/settings/LicensesView.tsx', 'utf8');
const section = view.split('private-recordings')[1]?.split('</section>')[0] ?? '';

test('private recordings section lists every adhan/takbeer without a credit', () => {
  assert.match(view, /\.filter\(sound => !sound\.credit\)/);
  assert.match(section, /privateRecordings\.map\(/);
  assert.ok(section.includes('<h2><Headphones size={18}/> تسجيلات خاصة</h2>'));
  assert.ok(section.includes('التسجيلات التالية تسجيلات خاصة، مُدرجة هنا للشفافية.'));
});

test('private recordings section makes no licence, source or origin claim', () => {
  const visible = section.replace(/className="[^"]*"/g, '');
  for (const word of ['ترخيص', 'مرخّص', 'مرخص', 'رخصة', 'CC', 'مصدر', 'license', 'href', 'credit']) {
    assert.ok(!visible.includes(word), `section must not contain ${word}`);
  }
});

test('LICENSED-RECORDINGS.md is not referenced by the new section', () => {
  assert.ok(!section.includes('LICENSED-RECORDINGS'));
});
