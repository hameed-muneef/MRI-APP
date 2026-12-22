import {expect, test, type Page} from '@playwright/test';

// سيناريو هدف جديد: تعبئة الهدف والنية والتاريخ، إنجاز خطوة، وبقاء الهدف وسجله بعد التحميل.
async function openGoals(page: Page) {
  await page.locator('.home-pathways-grid button[data-pathway="goals"]').click();
  await expect(page.locator('.strong-goals')).toBeVisible();
}

test.describe('الأهداف', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('a new goal with a date is listed, survives a reload and appears in the history', async ({page}) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openGoals(page);

    // The create form is only on screen once the goal list has a goal: an empty list offers the
    // «إضافة هدف» call to action, a populated one the «هدف جديد» button.
    await page.getByRole('button', {name: /^(إضافة هدف|هدف جديد)$/}).click();
    await page.locator('input[placeholder*="قراءة كتاب نافع"]').fill('هدف اختبار آلي');
    await page.locator('textarea[placeholder*="تعلّم ما ينفعني"]').fill('نية اختبار آلي');
    const targetDate = await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 30);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    });
    await page.locator('.goal-create-form input[type=date]').fill(targetDate);
    await page.getByRole('button', {name: 'إضافة الهدف'}).click();
    await expect(page.getByText('هدف اختبار آلي').first()).toBeVisible();
    await page.locator('.goal-add-step input[placeholder="خطوة عملية لهذا الهدف"]').fill('خطوة اختبار آلي');
    await page.locator('.goal-add-step button[type="submit"]').click();
    await page.getByRole('checkbox', {name: 'إنجاز خطوة اختبار آلي', exact: true}).check();
    await expect(page.locator('.goal-history-list')).toContainText('هدف اختبار آلي');

    await page.reload();
    await openGoals(page);
    await expect(page.getByText('هدف اختبار آلي').first()).toBeVisible({timeout: 8000});
    await expect(page.locator('.goal-history-list')).toContainText('هدف اختبار آلي');
    expect(errors).toEqual([]);
  });
});
