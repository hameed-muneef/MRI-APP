import {test, expect} from '@playwright/test';
import {openSection} from './nav';

// Regression checks for fixes made on the smart-coach branch. Browser (Chromium) only, not an Android device.

test.describe('settings tabs keep unsaved changes', () => {
  test.use({viewport: {width: 390, height: 844}});
  test('quiet-hours change survives switching to the adhan tab and back', async ({page}) => {
    await page.goto('/');
    await expect(page.locator('.home-dashboard')).toBeVisible();
    // The «التذكيرات القادمة» card only renders while a reminder is upcoming; the header settings
    // button opens the same tabs.
    await page.locator('button.topbar-settings').click();
    const tab = (n: string) => page.locator('.settings-tabs button[role="tab"]', {hasText: n});
    await tab('الهدوء').click();
    const cb = page.locator('label', {hasText: 'ساعات الهدوء (لا'}).locator('input[type=checkbox]').first();
    const before = await cb.isChecked();
    await cb.click();
    await tab('الأذان').click();
    await expect(cb).toBeHidden();
    await tab('الهدوء').click();
    await expect(cb).toBeChecked({checked: !before});
  });
});

test.describe('notification panel position', () => {
  for (const width of [360, 390, 1280]) {
    test(`panel stays inside the viewport at ${width}px`, async ({page}) => {
      await page.setViewportSize({width, height: 800});
      await page.goto('/');
      await expect(page.locator('.home-dashboard')).toBeVisible();
      await page.locator('.notif-bell').first().click();
      const box = await page.locator('.notif-panel').boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      expect(box!.y).toBeGreaterThanOrEqual(0);
    });
  }
});

test.describe('wird delete asks first', () => {
  test.use({viewport: {width: 390, height: 844}});
  test('cancel keeps the wird, confirm removes it', async ({page}) => {
    // The default state no longer seeds wirds, so seed the one this test deletes.
    await page.addInitScript(() => {
      // Mark the device as already migrated so the one-time seed-cleanup sweep does not wipe the fixture.
      localStorage.setItem('seed_cleanup_v1_done', 'true');
      localStorage.setItem('seed_cleanup_tracks_v2_done', 'true');
      localStorage.setItem('clean_slate_v3_done', 'true');
      const raw = localStorage.getItem('rabbani-v1');
      const st = raw ? JSON.parse(raw) : {};
      if (Array.isArray(st.wirds) && st.wirds.length > 0) return;
      const now = new Date();
      const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      st.wirds = [{id: 'wird-test', title: 'ورد اختباري', target: 100, count: 0, period: 'daily', periodKey: key}];
      localStorage.setItem('rabbani-v1', JSON.stringify(st));
    });
    await page.goto('/');
    await openSection(page, 'حاسب نفسك');
    await page.getByRole('tab', {name: 'زكِّ نفسك'}).click();
    const cards = page.locator('.wird-card');
    await expect(cards.first()).toBeVisible();
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    const title = (await cards.first().locator('h3').innerText()).trim();
    await cards.first().getByRole('button', {name: `حذف ${title}`}).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    expect(await cards.count()).toBe(n);
    await page.getByRole('button', {name: 'إلغاء'}).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(await cards.count()).toBe(n);
    await cards.first().getByRole('button', {name: `حذف ${title}`}).click();
    await page.getByRole('button', {name: 'تأكيد الحذف'}).click();
    await expect(cards).toHaveCount(n - 1);
  });
});
test.describe('task reminder toggle before the task is scheduled', () => {
  test.use({viewport: {width: 390, height: 844}});
  test('says the choice applies when the schedule is saved', async ({page}) => {
    // The default state no longer seeds tasks; this test needs one unscheduled task to open.
    await page.addInitScript(() => {
      // Mark the device as already migrated so the one-time seed-cleanup sweep does not wipe the fixture.
      localStorage.setItem('seed_cleanup_v1_done', 'true');
      localStorage.setItem('seed_cleanup_tracks_v2_done', 'true');
      localStorage.setItem('clean_slate_v3_done', 'true');
      const raw = localStorage.getItem('rabbani-v1');
      const st = raw ? JSON.parse(raw) : {};
      st.tasks = [{id: 't1', title: 'مهمة تجريبية', period: 'daily', done: false, optional: false}];
      localStorage.setItem('rabbani-v1', JSON.stringify(st));
    });
    await page.goto('/');
    await openSection(page, 'حياتي');
    await page.getByRole('button', {name: 'الأجندة'}).first().click();
    // لوحة الجدولة بقت جوه قائمة «خيارات <المهمة>»، فبنفتحها من غير ما نحفظ
    const taskCard = page.locator('.today-task-card:not(.today-wird-row)').first();
    await taskCard.getByRole('button', {name: /^خيارات /}).first().click();
    await page.getByRole('button', {name: 'جدولة'}).first().click();
    await taskCard.getByRole('button', {name: /^(إيقاف|تفعيل) التنبيه لـ/}).first().click();
    await expect(page.getByText(/عند حفظ موعده/).first()).toBeVisible();
  });
});
