import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');

// الحزمة الرئيسية كانت 678 kB وأغلبها كود بتاعنا، لأن constants صغيرة كانت بتتعمل import
// من موديولات شاشات كاملة فتسحبها للـentry. التست ده بيثبت إن الـimports دي خفيفة ومحدش رجّعها.
test('مفتاح النطاق المعلّق في موديول مستقل، ومحدش بيستورده من شاشة مصحف الحفظ', async () => {
  assert.ok(existsSync(new URL('src/views/quran/pending-range-key.ts', root)), 'لازم يكون فيه src/views/quran/pending-range-key.ts');
  const key = await read('src/views/quran/pending-range-key.ts');
  assert.match(key, /export const PENDING_RANGE_KEY = 'rabbani-hifz-pending-range-v1';/);
  for (const file of ['src/features/app-shell/ViewRouter.tsx', 'src/views/quran/QuranPlansCard.tsx']) {
    const src = await read(file);
    assert.doesNotMatch(src, /PENDING_RANGE_KEY\}? from '[^']*HifzMushafMode'/, `${file} لسه بيستورد المفتاح من شاشة مصحف الحفظ`);
  }
});

test('requestNotificationSection في موديول مستقل، ومحدش بيستورده من شاشة إعدادات التنبيهات', async () => {
  assert.ok(existsSync(new URL('src/views/notifications/open-section.ts', root)), 'لازم يكون فيه src/views/notifications/open-section.ts');
  const mod = await read('src/views/notifications/open-section.ts');
  assert.match(mod, /export function requestNotificationSection\(/);
  for (const file of ['src/features/app-shell/ViewRouter.tsx', 'src/features/home/HomeDashboard.tsx']) {
    const src = await read(file);
    assert.doesNotMatch(src, /from '[^']*NotificationSettings'/, `${file} لسه بيستورد من شاشة إعدادات التنبيهات`);
  }
});
