import { expect, test } from '@playwright/test';

test.describe('Arabic <-> English Localization & RTL/LTR Switching', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('switches cleanly between Arabic (RTL) and English (LTR) from header and persists across reload', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-testid="language-toggle"]').waitFor();

    // 1. First launch follows the device language (the suite runs with an Arabic device: see playwright.config.ts)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('[data-testid="language-toggle"]')).toHaveText('EN');

    // Language toggle sits directly beside AppearanceToggle inside .top-actions-pill
    const pillOrder = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.top-actions-pill > *')).map((el) => el.className),
    );
    const modeIdx = pillOrder.findIndex((c) => c.includes('appearance-toggle'));
    const langIdx = pillOrder.findIndex((c) => c.includes('language-toggle'));
    expect(modeIdx).toBeGreaterThanOrEqual(0);
    expect(Math.abs(langIdx - modeIdx)).toBe(1);

    // 2. Tap header toggle -> instant switch to English LTR
    await page.locator('[data-testid="language-toggle"]').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-testid="language-toggle"]')).toHaveText('ع');
    await expect(page.locator('.topbar-brand-name')).toContainText('الرَّبَّانِيُّون');

    // Sacred Quranic Ayah stays Arabic RTL
    const ayah = page.locator('.hero-ayah-text');
    if (await ayah.count()) {
      await expect(ayah.first()).toHaveAttribute('lang', 'ar');
    }

    // Zero horizontal overflow in English LTR Light Mode
    const overflowLight = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowLight).toBeLessThanOrEqual(1);

    // 3. Reload -> English LTR persists
    await page.reload();
    await page.locator('[data-testid="language-toggle"]').waitFor();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // 4. Toggle Dark Mode in English -> zero overflow
    await page.locator('.appearance-toggle').click();
    const overflowDark = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowDark).toBeLessThanOrEqual(1);

    // 5. Open Settings -> LanguagePanel reflects English and switches back to Arabic
    await page.locator('.top-actions-pill button[aria-label*="Settings"]').click();
    await page.locator('.language-panel').waitFor();
    await expect(page.locator('[data-testid="lang-option-en"]')).toHaveAttribute('aria-checked', 'true');
    await page.locator('[data-testid="lang-option-ar"]').click();

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  });
});

test.describe('First launch follows the device language', () => {
  test.use({ viewport: { width: 390, height: 844 }, locale: 'en-US' });

  test('an English device starts in English LTR and stores nothing', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-testid="language-toggle"]').waitFor();

    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-testid="language-toggle"]')).toHaveText('ع');

    // The device answer is not a choice: nothing is written, so the app keeps following the device.
    expect(await page.evaluate(() => localStorage.getItem('rb.locale.v1'))).toBeNull();
  });
});

test.describe('A stored choice beats the device language', () => {
  test.use({ viewport: { width: 390, height: 844 }, locale: 'en-US' });

  test('stored Arabic wins over an English device', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('rb.locale.v1', 'ar'));
    await page.goto('/');
    await page.locator('[data-testid="language-toggle"]').waitFor();

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('[data-testid="language-toggle"]')).toHaveText('EN');
  });
});
