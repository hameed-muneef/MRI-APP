// يتحقق أن تحويل :has(...) إلى صنف وقت البناء مكافئ للمعنى، وأن ملف الأصناف
// المولَّد (src/lib/legacy-has-markers.ts) مطابق لما في CSS — لا يبتعد عنه بصمت.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {transformHas, collectHasMarkers, hasClassName} from '../scripts/legacy-has.mjs';
import {expandCssSelectors} from '../scripts/expand-selectors.mjs';

const SRC = new URL('../src/', import.meta.url);

const cssTexts = async () => {
  const entries = await readdir(SRC, {recursive: true, withFileTypes: true});
  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith('.css'))
    .map((e) => pathToFileURL(join(e.parentPath ?? e.path, e.name)));
  const out = [];
  for (const file of files) out.push(expandCssSelectors(await readFile(file, 'utf8')));
  return out;
};

test(':has(.x) يتحول لصنف ويُسجَّل في الخريطة', () => {
  const {css, markers} = transformHas('.a:has(.b) .c{color:red}');
  const cls = hasClassName('.b');
  assert.equal(css, `.a.${cls} .c{color:red}`);
  assert.equal(markers[cls], '.b');
});

test('نفس الوسيط يعطي نفس الصنف في ملفات مختلفة', () => {
  const a = transformHas('.x:has(.home-date-bar){}');
  const b = transformHas('.y:has(.home-date-bar){}');
  assert.deepEqual(Object.keys(a.markers), Object.keys(b.markers));
});

test(':has بوسيط نسبي (>) يبقى كما هو في الخريطة', () => {
  const {markers} = transformHas('.row:has(> input[type=checkbox]){}');
  assert.deepEqual(Object.values(markers), ['> input[type=checkbox]']);
});

test(':has بقائمة وسائط يتحول لصنف واحد', () => {
  const {css, markers} = transformHas('.m:has(.a, .b){}');
  assert.ok(!css.includes(':has('));
  assert.deepEqual(Object.values(markers), ['.a, .b']);
});

test('لا يلمس نصوص التصريحات', () => {
  const css = '.a{content:":has(x)"}';
  assert.equal(transformHas(css).css, css);
});

test('كل CSS المشروع يخرج بلا :has بعد التحويل', async () => {
  for (const text of await cssTexts()) {
    const {css} = transformHas(text);
    assert.ok(!css.includes(':has('));
  }
});

test('ملف الأصناف المولَّد مطابق لـCSS (شغّل node scripts/generate-has-markers.mjs)', async () => {
  const generated = await readFile(new URL('../src/lib/legacy-has-markers.ts', import.meta.url), 'utf8');
  const actual = Object.fromEntries(
    [...generated.matchAll(/'([^']+)': ("(?:[^"\\]|\\.)*"),/g)].map((m) => [m[1], JSON.parse(m[2])]),
  );
  const expected = collectHasMarkers(await cssTexts());
  assert.deepEqual(actual, expected);
  assert.ok(Object.keys(expected).length > 10, `عدد الأصناف قليل: ${Object.keys(expected).length}`);
});
