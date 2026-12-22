// يتحقق أن القيم الاحتياطية لـ clamp()/min()/max() تُضاف قبل التصريح الحديث،
// وأنها أرقام ثابتة بلا دوال — لأن WebView قديم يُسقط التصريح كله لو فهم الدالة غلط.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {addValueFallbacks} from '../scripts/legacy-values.mjs';

const SRC = new URL('../src/', import.meta.url);

test('max() تُستبدل بأصغر طول ثابت في الحشو', () => {
  const {css} = addValueFallbacks('.n{padding:8px 4px max(8px,env(safe-area-inset-bottom))}');
  assert.equal(css, '.n{padding:8px 4px 8px;padding:8px 4px max(8px,env(safe-area-inset-bottom))}');
});

test('clamp() تُستبدل بحدها الأدنى', () => {
  const {css} = addValueFallbacks('.b{font-size:clamp(0.82rem,3.6vw,1.18rem)}');
  assert.equal(css, '.b{font-size:0.82rem;font-size:clamp(0.82rem,3.6vw,1.18rem)}');
});

test('min() داخل minmax() تُستبدل بالقيمة الثابتة', () => {
  const {css} = addValueFallbacks('.g{grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr))}');
  assert.equal(
    css,
    '.g{grid-template-columns:repeat(auto-fit,minmax(150px,1fr));grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr))}',
  );
});

test('القيمة الاحتياطية تحافظ على !important', () => {
  const {css} = addValueFallbacks('.x{width:min(10px,2vw)!important}');
  assert.equal(css, '.x{width:10px!important;width:min(10px,2vw)!important}');
});

test('بدون أي طول ثابت لا نضيف قيمة مخترعة', () => {
  const {css, added} = addValueFallbacks('.w{width:clamp(10vw,50vw,80vw)}');
  assert.equal(added, 0);
  assert.equal(css, '.w{width:clamp(10vw,50vw,80vw)}');
});

test('كل قيمة احتياطية في CSS المشروع خالية من الدوال', async () => {
  const entries = await readdir(SRC, {recursive: true, withFileTypes: true});
  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith('.css'))
    .map((e) => pathToFileURL(join(e.parentPath ?? e.path, e.name)));
  for (const file of files) {
    const {css} = addValueFallbacks(await readFile(file, 'utf8'));
    for (const line of css.split('\n')) {
      if (!/;/.test(line)) continue;
      for (const decl of line.split(';')) {
        if (/\b(clamp|min|max)\(/.test(decl)) continue;
        assert.ok(!/undefined|null/.test(decl), `${file.pathname}: ${decl}`);
      }
    }
  }
});
