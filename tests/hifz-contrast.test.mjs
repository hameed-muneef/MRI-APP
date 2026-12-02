import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cards = fs.readFileSync(path.join(root, 'src', 'home-cards.css'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'src', 'theme-engine.css'), 'utf8');

const hexToRgb = (hex) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
};
const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

test('generic hover tint is limited to real pointers and cannot override filled buttons', () => {
  // التحويم مؤشر حقيقي بس، وعلى أولوية صفر، عشان أي زر عنده خلفية خاصة يحتفظ بلونه على اللمس.
  const block = engine.match(/@media \(hover: hover\) and \(pointer: fine\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.ok(block, 'missing pointer-gated hover block in theme-engine.css');
  assert.match(block, /:where\(#root \.app\)/);
  assert.match(block, /:where\(button:not\(:disabled\)/);
  assert.match(block, /background-color:\s*var\(--state-hover\)/);
  // مفيش قاعدة hover عالية الأولوية على كل الأزرار تفضل موجودة.
  assert.doesNotMatch(engine, /#root \.app button:hover:not\(:disabled\)\s*,/);
  // واللمس له تغذية راجعة من غير تغيير اللون.
  assert.match(engine, /@media \(hover: none\)[\s\S]{0,200}filter:\s*brightness/);
});

test('hifz filled buttons keep their own solid background (contrast-safe) on press', () => {
  // الأزرار الممتلئة في الحفظ بتحدد خلفيتها بنفسها، فقاعدة التحويم صفرية الأولوية مش بتلمسها.
  assert.match(cards, /html #root \.hf-next\{[^}]*background:\s*#1E6F5C/);
  assert.match(cards, /html #root \.hf-plus\{[^}]*background:\s*#1E6F5C/);
});

test('hifz filled buttons meet WCAG AA in both themes', () => {
  // النص الأبيض على الأخضر الأساسي والأغمق (حالة التحويم/اللمس).
  assert.ok(contrast('#ffffff', '#1E6F5C') >= 4.5, 'base hifz button contrast below AA');
  assert.ok(contrast('#ffffff', '#155446') >= 4.5, 'light hover hifz button contrast below AA');
  assert.ok(contrast('#ffffff', '#2f7f66') >= 4.5, 'dark hover hifz button contrast below AA');
  // الحالة المفعّلة للمفتاح في الوضع الليلي: نص داكن على تركواز فاتح.
  assert.ok(contrast('#16314D', '#7AD6B8') >= 4.5, 'dark pressed toggle contrast below AA');
  // والزر المفعّل لازم يبان على خلفية الهيدر الداكنة نفسها (تباين غير نصي >= 3).
  assert.ok(contrast('#7AD6B8', '#2d5276') >= 3, 'dark pressed toggle does not stand out from header');
});

test('hifz text toggle shows its pressed state', () => {
  assert.match(cards, /\.hf-top \.hf-icon-btn\[aria-pressed="true"\][\s\S]{0,200}background:\s*#1E6F5C\s*!important/);
  assert.match(cards, /\.hf-screen \.hf-chip\[aria-pressed="true"\][\s\S]{0,200}background:\s*#1E6F5C\s*!important/);
  const darkBlock = cards.match(/html\[data-theme="dark"\] #root \.hf-top \.hf-icon-btn\[aria-pressed="true"\][\s\S]{0,260}\}/)?.[0] ?? '';
  assert.match(darkBlock, /background:\s*#7AD6B8\s*!important/);
  assert.match(darkBlock, /color:\s*#16314D\s*!important/);
});
