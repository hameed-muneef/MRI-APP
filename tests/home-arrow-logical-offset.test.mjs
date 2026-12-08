import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// سهم الكارت لازم يقعد عند نهاية الكارت (inline-end) في الاتجاهين: يسار في RTL ويمين في LTR.
// `left` ثابت كان بيحطه تحت النص في الإنجليزي.
function block(css, selectorStart) {
  const i = css.indexOf(selectorStart);
  assert.ok(i >= 0, `selector not found: ${selectorStart}`);
  return css.slice(i, css.indexOf('}', i));
}

test('feature-arrow offset is logical in ui-hardening.css', async () => {
  const css = await readFile(new URL('../src/ui-hardening.css', import.meta.url), 'utf8');
  const b = block(css, '#root .app .feature-arrow {');
  assert.match(b, /inset-inline-end:\s*12px/);
  assert.doesNotMatch(b, /(^|[\s;])(left|right):/);
});

test('card arrow offset is logical in home-unified-cards.css', async () => {
  const css = await readFile(new URL('../src/home-unified-cards.css', import.meta.url), 'utf8');
  const b = block(css, ':is(.feature-arrow, .card-arrow) {');
  assert.match(b, /inset-inline-end:\s*12px\s*!important/);
  assert.doesNotMatch(b, /(^|[\s;])(left|right):/);
});

test('base .feature-arrow rule in styles.css has no physical left/right', async () => {
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const m = css.match(/\.feature-arrow\{[^}]*\}/);
  assert.ok(m, 'base .feature-arrow rule not found');
  assert.match(m[0], /inset-inline-end:\s*15px/);
  assert.doesNotMatch(m[0], /(^|[{;])(left|right):/);
});
