// يتحقق أن توسيع المحددات الحديثة (:is / :where / :not(a, b)) إلى محددات يفهمها
// WebView قديم (Chrome 69 على Android 9) يحافظ على المعنى ولا يغيّر عدد القواعد.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expandCssSelectors, expandSelectorList} from '../scripts/expand-selectors.mjs';

const cssFiles = async (dir = new URL('../src/', import.meta.url)) => {
  const entries = await readdir(dir, {recursive: true, withFileTypes: true});
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.css'))
    .map((e) => pathToFileURL(join(e.parentPath ?? e.path, e.name)));
};

test(':is(a, b) يُوسَّع إلى محددين', () => {
  assert.deepEqual(expandSelectorList('.a :is(.b, .c) .d'), ['.a .b .d', '.a .c .d']);
});

test(':where() يُوسَّع بنفس الطريقة', () => {
  assert.deepEqual(expandSelectorList('.x:where(.p, .q)'), ['.x.p', '.x.q']);
});

test(':not(:where(a, b)) يُحوَّل إلى :not(a):not(b) ولا ينتج بدائل', () => {
  assert.deepEqual(
    expandSelectorList('.p :is(.x, button:not(:where(.primary, .active)))'),
    ['.p .x', '.p button:not(.primary):not(.active)'],
  );
});

test(':not(a, b) يُحوَّل إلى :not(a):not(b)', () => {
  assert.deepEqual(expandSelectorList('.x:not(.a, .b)'), ['.x:not(.a):not(.b)']);
});

test(':not بمحدد واحد يبقى كما هو', () => {
  assert.deepEqual(expandSelectorList('.q:not(.notif-panel *)'), ['.q:not(.notif-panel *)']);
});

test('تراكب :is يُنتج الضرب الكامل', () => {
  assert.deepEqual(expandSelectorList('.y:is(.a, .b):is(.c, .d)'), ['.y.a.c', '.y.a.d', '.y.b.c', '.y.b.d']);
});

test(':is داخل قائمة محددات لا يغيّر المحددات الأخرى', () => {
  assert.deepEqual(expandSelectorList('.k, .a :is(.b, .c), .z'), ['.k', '.a .b', '.a .c', '.z']);
});

test('التعليقات داخل قائمة المحددات لا تُفقد ولا تكسر التوسيع', () => {
  const out = expandCssSelectors('.a,\n/* تعليق */\n.b :is(.c, .d) {color:red}');
  assert.match(out, /\/\* تعليق \*\//);
  assert.ok(!out.includes(':is('));
  assert.equal((out.match(/\{/g) || []).length, 1);
});

test('at-rules لا تُلمس', () => {
  const css = '@media (max-width: 480px) {.a :is(.b, .c) {color: red}}';
  const out = expandCssSelectors(css);
  assert.equal(out, '@media (max-width: 480px) {.a .b, .a .c {color: red}}');
});

test('قيم التصريحات التي تحتوي :is لا تُلمس', () => {
  const css = '.a {content: ":is(x, y)"}';
  assert.equal(expandCssSelectors(css), css);
});

test('كل ملفات src/*.css تخرج بلا :is و:where وبنفس عدد القواعد', async () => {
  const files = await cssFiles();
  assert.ok(files.length > 40, `عدد ملفات CSS غير متوقع: ${files.length}`);
  for (const file of files) {
    const css = await readFile(file, 'utf8');
    const out = expandCssSelectors(css);
    assert.ok(!/:is\(|:where\(/.test(out), `بقي :is/:where في ${file.pathname}`);
    assert.equal((out.match(/\{/g) || []).length, (css.match(/\{/g) || []).length, file.pathname);
  }
});
