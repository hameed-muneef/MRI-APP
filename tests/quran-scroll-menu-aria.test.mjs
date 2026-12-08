import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const src = await readFile(new URL('../src/views/quran/QuranReader.tsx', import.meta.url), 'utf8');

// قائمة التمرير التلقائي كانت aria-label عربي ثابت، فمستخدم قارئ الشاشة بالإنجليزي
// كان بيسمع عربي. التست ده بيثبت إن الليبل بقى بيلف مع اللغة.
test('aria-label قائمة التمرير التلقائي بيتغيّر مع اللغة (مش عربي ثابت)', () => {
  const line = src.split('\n').find((l) => l.includes('className="quran-scroll-menu"'));
  assert.ok(line, 'مش لاقي عنصر قائمة التمرير (quran-scroll-menu) في QuranReader.tsx');
  assert.doesNotMatch(line, /aria-label="[^"]*[\u0600-\u06FF][^"]*"/, 'الليبل لسه عربي ثابت من غير فرع إنجليزي');
  assert.match(line, /aria-label=\{isEn \? '[^']+' : '[^']+'\}/, 'لازم الليبل يبقى ternary بين إنجليزي وعربي');
  assert.match(line, /Auto-scroll options/, 'لازم يكون فيه ليبل إنجليزي');
});
