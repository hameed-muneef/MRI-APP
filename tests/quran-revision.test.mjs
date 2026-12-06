// الحارس: مراجعة نص القرآن في الـService Worker لازم تكون محسوبة من المحتوى.
// العيب القديم: النص مكتوب بالإيد في vite.config.ts، فتحديث الملف من غير تعديل النص
// كان بيخلّي مستخدمي الـPWA يشوفوا النص القديم من الكاش للأبد.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QURAN_HAFS_PATH, quranAssetRevision} from '../scripts/quran-revision.mjs';

const viteConfig = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');

test('المراجعة بتتغيّر لما محتوى الملف يتغيّر', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quran-rev-'));
  const file = join(dir, 'quran.json');
  writeFileSync(file, '{"ayahs":["نسخة أولى"]}');
  const first = quranAssetRevision(file);
  writeFileSync(file, '{"ayahs":["نسخة ثانية"]}');
  const second = quranAssetRevision(file);
  assert.notEqual(first, second);
});

test('نفس المحتوى يدي نفس المراجعة (ثابتة بين البناءات)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quran-rev-'));
  const a = join(dir, 'a.json');
  const b = join(dir, 'b.json');
  writeFileSync(a, '{"ayahs":[1,2,3]}');
  writeFileSync(b, '{"ayahs":[1,2,3]}');
  assert.equal(quranAssetRevision(a), quranAssetRevision(b));
});

test('ملف ناقص يفشل بصوت عالي بدل ما يطلع مراجعة قديمة', () => {
  assert.throws(() => quranAssetRevision(join(tmpdir(), 'does-not-exist-quran.json')));
});

test('vite.config.ts بيستخدم الدالة ومفيش مراجعة مكتوبة بالإيد', () => {
  assert.match(viteConfig, /quranAssetRevision\(\)/);
  assert.doesNotMatch(viteConfig, /revision:\s*'[^']*'/);
});

test('مراجعة الملف الحقيقي متطابقة مع حساب مستقل', () => {
  const revision = quranAssetRevision(fileURLToPath(new URL(`../${QURAN_HAFS_PATH}`, import.meta.url)));
  assert.match(revision, /^kfgqpc-hafs-[0-9a-f]{16}$/);
  assert.equal(revision, quranAssetRevision());
});
