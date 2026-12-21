import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const view = readFileSync('src/features/settings/LicensesView.tsx', 'utf8');
const section = view.split('private-recordings')[1]?.split('</section>')[0] ?? '';

test('private recordings section lists every adhan/takbeer without a credit', () => {
  assert.match(view, /\.filter\(sound => !sound\.credit\)/);
  assert.match(section, /privateRecordings\.map\(/);
  assert.match(section, /<h2>\s*<Headphones size=\{18\}\/>\s*\{isEn \? 'Private Recordings' : 'تسجيلات خاصة'\}\s*<\/h2>/);
  assert.match(section, /'The following recordings are private recordings listed here for transparency\.' : 'التسجيلات التالية تسجيلات خاصة، مُدرجة هنا للشفافية\.'/);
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
