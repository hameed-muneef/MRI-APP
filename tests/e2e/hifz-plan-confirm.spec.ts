import {expect, test, type Page} from '@playwright/test';

// تبديل الخطة أو إيقافها مابيضيّعش التقدم: الخطة بتتنقل للأرشيف بتقدمها، وبتترجع بالاستئناف.
const PLAN_KEY = 'rabbani-bilquran-plan-v1';
const ARCHIVE_KEY = 'rabbani-bilquran-plan-archive-v1';
const planState = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), PLAN_KEY);
const archiveState = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), ARCHIVE_KEY);

async function openHifz(page: Page) {
  await page.goto('/');
  await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
  await page.locator('.quran-section-grid button[data-quran-tab="hifz"]').click();
  await expect(page.locator('.hf-entry')).toBeVisible({timeout: 15_000});
}

async function dismissTip(page: Page) {
  const ok = page.locator('.hf-tip-ok');
  if (await ok.count()) await ok.first().click({timeout: 5000});
}

async function finishDay(page: Page) {
  await dismissTip(page);
  for (let i = 0; i < 8; i += 1) {
    const startRecite = page.locator('.hf-ask .hf-ok');
    if (await startRecite.count()) await startRecite.first().click({timeout: 5000});
    const next = page.locator('.hf-next');
    if (!(await next.count())) break;
    await next.first().click({timeout: 5000});
    await dismissTip(page);
  }
  await page.locator('.hf-assess button').first().click();
}

// يفعّل خطة ويتمّم يومًا واحدًا، ويرجع لشاشة الدخول بخطوة منجزة واحدة.
async function startPlanWithOneDay(page: Page) {
  await openHifz(page);
  await page.locator('.hf-plans-row').click();
  await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).first().click();
  await page.locator('.hf-plan-preview-actions .hf-ok').click();
  await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
  await finishDay(page);
  await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();
  expect((await planState(page)).completedIndices).toEqual([0]);
}

test.describe('hifz entry starts a session', () => {
  test.use({viewport: {width: 360, height: 780}});

  // شاشة الدخول زرّان فقط: «حفظ» بيفتح مقرر اليوم، و«مراجعة» بيفتح المستحق أو اختيار المقطع.
  test('«حفظ» opens today\'s new portion', async ({page}) => {
    await startPlanWithOneDay(page);
    await dismissTip(page);
    await page.locator('.hf-two .hf-big').first().click();
    await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
  });

  test('«مراجعة» opens what is due, or the range picker when nothing is due', async ({page}) => {
    await startPlanWithOneDay(page);
    await dismissTip(page);
    await page.locator('.hf-two .hf-big').nth(1).click();
    await expect(page.locator('.hf-reading, .hf-range-card').first()).toBeVisible({timeout: 15_000});
  });
});

test.describe('hifz plan confirmations', () => {
  test.use({viewport: {width: 360, height: 780}});

  test('switching plan archives the old one with its steps, and resume brings it back', async ({page}) => {
    await startPlanWithOneDay(page);
    const before = await planState(page);

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).nth(1).click();
    await page.locator('.hf-plan-preview-actions .hf-ok').click();
    const sheet = page.locator('.hf-sheet', {hasText: 'تبديل الخطة؟'});
    await expect(sheet).toBeVisible({timeout: 10_000});
    // الشيت بيطمّن: أرشيف واستئناف، والسجل مش متأثر، والخطة الجديدة من اليوم الأول
    await expect(sheet).toContainText('بتتنقل للأرشيف');
    await expect(sheet).toContainText('سجلك وحفظك مش بيتأثروا');
    await expect(sheet).toContainText('هتبدأ');
    await expect(sheet).toContainText('من اليوم الأول');
    // صيغة العدد صحيحة، وأرقام لاتينية زي باقي الشاشة
    await expect(sheet).toContainText('خطوة واحدة منجزة');
    await expect(sheet).not.toContainText('١');

    await sheet.locator('.hf-ghost').click();
    await expect(sheet).toBeHidden();
    expect(await planState(page)).toEqual(before);
    expect(await archiveState(page)).toEqual([]);
    await page.locator('.hf-icon-btn').first().click();
    await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).nth(1).click();
    await page.locator('.hf-plan-preview-actions .hf-ok').click();
    await page.locator('.hf-sheet', {hasText: 'تبديل الخطة؟'}).locator('.hf-ok').click();
    await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});

    const after = await planState(page);
    expect(after.planId).not.toBe(before.planId);
    const archived = await archiveState(page);
    expect(archived).toHaveLength(1);
    expect(archived[0].planId).toBe(before.planId);
    expect(archived[0].completedIndices).toEqual([0]);

    // الأرشيف ظاهر في «خططي» بعدّاده، والاستئناف بيرجّع الخطة القديمة بتقدمها
    await page.locator('.hf-icon-btn').first().click();
    await page.locator('.hf-plans-row').click();
    const row = page.locator('.hf-archive-row', {hasText: 'أُنجز مقرر واحد'});
    await expect(row).toBeVisible({timeout: 10_000});
    await row.locator('button', {hasText: 'استئناف'}).click();
    const resumed = await planState(page);
    expect(resumed.planId).toBe(before.planId);
    expect(resumed.completedIndices).toEqual([0]);
    // الخطة اللي كانت نشطة وقت الاستئناف هي اللي بتتنقل للأرشيف
    const afterResume = await archiveState(page);
    expect(afterResume).toHaveLength(1);
    expect(afterResume[0].planId).toBe(after.planId);
  });

  test('pausing the plan archives it instead of wiping it', async ({page}) => {
    await startPlanWithOneDay(page);
    const before = await planState(page);

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-link-quiet', {hasText: 'إيقاف الخطة'}).click();
    const sheet = page.locator('.hf-sheet', {hasText: 'إيقاف الخطة؟'});
    await expect(sheet).toBeVisible({timeout: 10_000});
    await expect(sheet).toContainText('بتتنقل للأرشيف');
    await expect(sheet).toContainText('خطوة واحدة منجزة');

    await sheet.locator('.hf-ghost').click();
    await expect(sheet).toBeHidden();
    expect(await planState(page)).toEqual(before);
    await page.locator('.hf-icon-btn').first().click();
    await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-link-quiet', {hasText: 'إيقاف الخطة'}).click();
    await page.locator('.hf-sheet', {hasText: 'إيقاف الخطة؟'}).locator('.hf-ok').click();
    await page.locator('.hf-icon-btn').first().click();
    await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();
    expect(await planState(page)).toBeNull();
    const archived = await archiveState(page);
    expect(archived).toHaveLength(1);
    expect(archived[0].planId).toBe(before.planId);
    expect(archived[0].completedIndices).toEqual([0]);
    await page.locator('.hf-plans-row').click();
    await expect(page.locator('.hf-archive-row', {hasText: 'أُنجز مقرر واحد'})).toBeVisible({timeout: 10_000});
  });
});

test.describe('hifz plan archive failures', () => {
  test.use({viewport: {width: 360, height: 780}});

  const breakArchiveWrites = (page: Page) => page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'rabbani-bilquran-plan-archive-v1') throw new Error('QuotaExceededError');
      return original.call(this, key, value);
    };
  });

  test('a failed archive write aborts the switch and leaves the plan as it was', async ({page}) => {
    await startPlanWithOneDay(page);
    const before = await planState(page);
    await breakArchiveWrites(page);

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).nth(1).click();
    await page.locator('.hf-plan-preview-actions .hf-ok').click();
    await page.locator('.hf-sheet', {hasText: 'تبديل الخطة؟'}).locator('.hf-ok').click();

    await expect(page.locator('.hf-reading')).toHaveCount(0);
    expect(await planState(page)).toEqual(before);
    expect(await archiveState(page)).toEqual([]);
  });

  test('a failed archive write aborts pausing and leaves the plan active', async ({page}) => {
    await startPlanWithOneDay(page);
    const before = await planState(page);
    await breakArchiveWrites(page);

    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-link-quiet', {hasText: 'إيقاف الخطة'}).click();
    await page.locator('.hf-sheet', {hasText: 'إيقاف الخطة؟'}).locator('.hf-ok').click();

    expect(await planState(page)).toEqual(before);
    expect(await archiveState(page)).toEqual([]);
    await page.locator('.hf-icon-btn').first().click();
    await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();
  });
});
