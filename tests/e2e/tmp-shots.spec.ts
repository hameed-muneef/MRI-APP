import {expect, test, type Page} from '@playwright/test';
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
test('shots', async ({page}) => {
  await openHifz(page);
  await page.screenshot({path: '/downloads/hifz-entry-empty.png'});
  await page.locator('.hf-plan-launch').click();
  await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).first().click();
  await page.locator('.hf-plan-preview-actions .hf-ok').click();
  await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
  await finishDay(page);
  await expect(page.locator('.hf-active-plan')).toBeVisible({timeout: 15_000});
  await page.screenshot({path: '/downloads/hifz-entry-simple.png'});
  await page.locator('.hf-plan-launch').click();
  await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).nth(1).click();
  await page.locator('.hf-plan-preview-actions .hf-ok').click();
  const sw = page.locator('.hf-sheet', {hasText: 'تبديل الخطة؟'});
  await expect(sw).toBeVisible({timeout: 10_000});
  await page.screenshot({path: '/downloads/hifz-switch-sheet.png'});
  console.log('SWITCH', (await sw.innerText()).replace(/\n+/g, ' | '));
  await sw.locator('.hf-ghost').click();
  await page.locator('.hf-icon-btn').first().click();
  await page.locator('.hf-plan-launch').click();
  await page.locator('.hf-link-quiet', {hasText: 'إيقاف الخطة'}).click();
  const st = page.locator('.hf-sheet', {hasText: 'إيقاف الخطة؟'});
  await expect(st).toBeVisible({timeout: 10_000});
  await page.screenshot({path: '/downloads/hifz-stop-sheet.png'});
  console.log('STOP', (await st.innerText()).replace(/\n+/g, ' | '));
  await st.locator('.hf-ok').click();
  await page.locator('.hf-icon-btn').first().click();
  await page.locator('.hf-plan-launch').click();
  await expect(page.locator('.hf-archive-row')).toBeVisible({timeout: 10_000});
  await page.screenshot({path: '/downloads/hifz-plans-screen.png'});
  console.log('ARCHIVE', (await page.locator('.hf-archive-row').first().innerText()).replace(/\n+/g, ' | '));
});
