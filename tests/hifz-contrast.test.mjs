import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const theme = fs.readFileSync(new URL('../src/theme-engine.css', import.meta.url), 'utf8');
const cards = fs.readFileSync(new URL('../src/home-cards.css', import.meta.url), 'utf8');

test('hover rule is gated to real hover devices and preserves selected and primary controls', () => {
  const re = /@media \(hover: hover\) and \(pointer: fine\) \{\s*#root \.app button:hover:not\(:disabled\):not\(\.is-active\):not\(\.active\):not\(\.selected\):not\(\.primary\):not\(\.ach-btn-primary\):not\(\.ach-digest-export-btn\):not\(\.hero-btn\),\s*#root \.app \[role="button"\]:hover:not\(\.is-active\):not\(\.active\):not\(\.selected\) \{\s*background-color: var\(--state-hover\);/;
  assert.match(theme, re);
  assert.doesNotMatch(theme, /filter:\s*brightness/);
});

test('active/pressed rule preserves selected and primary controls', () => {
  assert.match(theme, /#root \.app button:active:not\(:disabled\):not\(\.is-active\):not\(\.active\):not\(\.selected\):not\(\.primary\):not\(\.ach-btn-primary\):not\(\.ach-digest-export-btn\):not\(\.hero-btn\),\s*#root \.app \[role="button"\]\[aria-pressed="true"\]:not\(\.is-active\):not\(\.active\):not\(\.selected\) \{\s*background-color: var\(--state-pressed\);/);
});

test('hifz pressed toggle/chip have a distinct filled look', () => {
  assert.match(cards, /\.hf-top \.hf-icon-btn\[aria-pressed="true"\]/);
  assert.match(cards, /\.hf-screen \.hf-chip\[aria-pressed="true"\]/);
  assert.match(cards, /#1E6F5C/i);
});

test('hf-next keeps a dark fill on desktop hover (light)', () => {
  assert.match(cards, /@media \(hover: hover\) and \(pointer: fine\) \{\s*html:not\(\[data-theme="dark"\]\) #root \.app \.hf-next:hover:not\(:disabled\) \{ background-color: #175a4a; \}/);
});
