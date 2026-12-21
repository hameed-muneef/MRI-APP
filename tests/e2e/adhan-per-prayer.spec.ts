import {expect, test, type Page} from '@playwright/test';

// سيناريو تخصيص صلاة: اختيار مؤذن موحّد، وفتح خيارات إضافية لتخصيص صلاة والتحقق من البقاء بعد التحديث.
async function openAdhan(page: Page) {
  await page.getByRole('button', {name: 'الإعدادات', exact: true}).first().click();
  await page.getByRole('tab', {name: /المنبهات/}).first().waitFor({timeout: 10000});
  await page.getByRole('tab', {name: /الأذان/}).first().click();
  const adhanSettings = page.locator('details.pgp-adhan-collapse');
  if ((await adhanSettings.count()) > 0 && (await adhanSettings.getAttribute('open')) === null) {
    await adhanSettings.locator('> summary').click();
  }
  await page.locator('#unified-muezzin-select').waitFor({timeout: 10000});
}

async function openPerPrayerExtras(page: Page) {
  const details = page.locator('.notif-prayer-panel details.notif-extras');
  if ((await details.getAttribute('open')) === null) {
    await details.locator('> summary').click();
  }
  await page.locator('.notif-prayer-toggle').first().waitFor({timeout: 10000});
}

test.describe('تخصيص الأذان لكل صلاة والمؤذن الموحّد', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('unified muezzin applies to all prayers, per-prayer extras start collapsed, and channel/adjust UI are removed', async ({page}) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await openAdhan(page);

    const extrasDetails = page.locator('.notif-prayer-panel details.notif-extras');
    await expect(extrasDetails).toBeVisible();
    expect(await extrasDetails.getAttribute('open')).toBeNull();
    await expect(page.locator('.notif-prayer-card').first()).toBeHidden();

    // Select unified muezzin
    await page.locator('#unified-muezzin-select').selectOption('alafasy');
    await expect(page.locator('.notif-extras-summary')).toContainText('مشاري راشد العفاسي');

    // Expand per-prayer extras and confirm no channel selector or manual time adjust exist
    await openPerPrayerExtras(page);
    const fajr = page.locator('.notif-prayer-card').first();
    await fajr.locator('.notif-prayer-expand').click();
    await expect(fajr.locator('#prayer-0-type')).toBeVisible();
    await expect(fajr.locator('#prayer-0-channel')).toHaveCount(0);
    await expect(fajr.locator('#prayer-0-adjust')).toHaveCount(0);
    await expect(page.locator('.notif-prayer-panel')).not.toContainText('تعديل يدوي للوقت');
    await expect(page.locator('.notif-prayer-panel')).not.toContainText('طريقة وصول التنبيه');

    // Override Fajr voice, then change unified muezzin -> clears override back to unified voice
    await fajr.locator('label', {hasText: 'صوت الصلاة'}).locator('select').selectOption('adhan:madinah');
    await fajr.locator('button', {hasText: 'حفظ إعدادات الفجر'}).click();
    await page.waitForTimeout(400);
    await expect(page.locator('.adhan-override-note')).toContainText('الفجر');

    await page.locator('#unified-muezzin-select').selectOption('qatami');
    await page.waitForTimeout(400);
    await expect(page.locator('.adhan-override-note')).toHaveCount(0);

    await page.reload();
    await page.locator('.home-dashboard').waitFor();
    await openAdhan(page);
    await expect(page.locator('#unified-muezzin-select')).toHaveValue('qatami');
    expect(errors).toEqual([]);
  });

  test('turning a prayer off, saving, and reloading keeps it off', async ({page}) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openAdhan(page);
    await openPerPrayerExtras(page);

    const fajr = page.locator('.notif-prayer-card').first();
    const toggle = fajr.locator('input[type=checkbox]');
    const before = await toggle.isChecked();
    await fajr.locator('.notif-prayer-toggle').click();
    await page.waitForTimeout(700);
    expect(await toggle.isChecked()).toBe(!before);

    const quickSave = page.locator('.notif-prayer-quick-save').first();
    await expect(quickSave).toBeVisible();
    await quickSave.click();
    await page.waitForTimeout(1500);

    await page.reload();
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openAdhan(page);
    await openPerPrayerExtras(page);
    expect(await page.locator('.notif-prayer-card').first().locator('input[type=checkbox]').isChecked()).toBe(!before);
    expect(errors).toEqual([]);
  });

  test('an unsaved prayer change is not silently lost when switching tabs', async ({page}) => {
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openAdhan(page);
    await openPerPrayerExtras(page);

    const fajr = page.locator('.notif-prayer-card').first();
    const before = await fajr.locator('input[type=checkbox]').isChecked();
    await fajr.locator('.notif-prayer-toggle').click();
    await page.waitForTimeout(600);
    await page.getByRole('tab', {name: /^عام/}).first().click();
    await page.waitForTimeout(600);
    await page.getByRole('tab', {name: /الأذان/}).first().click();
    await page.waitForTimeout(900);
    // التغيير غير المحفوظ يبقى معروضًا مع زر الحفظ السريع
    expect(await page.locator('.notif-prayer-card').first().locator('input[type=checkbox]').isChecked()).toBe(!before);
    await expect(page.locator('.notif-prayer-quick-save').first()).toBeVisible();
  });
});
