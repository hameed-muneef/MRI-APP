import {expect, test} from '@playwright/test';

// حبر آيات المصحف في الوضع الداكن: ذهب هادئ بدل الأبيض الصارخ، مع بقاء العلامات كما هي.
const GOLD = 'rgb(226, 194, 133)';

test.describe('mushaf dark ink', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('dark theme paints the verse text in soft gold at readable contrast', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('rabbani-theme-v1', 'dark'));
    await page.goto('/');
    await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
    await page.locator('.quran-section-grid button[data-quran-tab="mushaf"]').click();
    await page.waitForSelector('.mf-page-text .mf-ayah', {timeout: 30_000});

    const measured = await page.evaluate(() => {
      const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = (rgb: number[]) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
      const ratio = (fg: number[], bg: number[]) => {
        const a = lum(fg), b = lum(bg);
        return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
      };
      const page = document.querySelector('.mf-page') as HTMLElement;
      const ayah = document.querySelector('.mf-page-text .mf-ayah') as HTMLElement;
      const marker = document.querySelector('.mf-page .mf-marker') as HTMLElement;
      const bg = parse(getComputedStyle(page).backgroundColor).slice(0, 3);
      const ink = parse(getComputedStyle(ayah).color).slice(0, 3);
      return {
        ink: getComputedStyle(ayah).color,
        markerInk: getComputedStyle(marker).color,
        ratio: ratio(ink, bg),
      };
    });

    expect(measured.ink).toBe(GOLD);
    expect(measured.ratio).toBeGreaterThanOrEqual(4.5);
    // العلامات والأرقام لم تُمس
    expect(measured.markerInk).toBe('rgb(201, 178, 119)');
  });

  test('light theme keeps its dark ink', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('rabbani-theme-v1', 'light'));
    await page.goto('/');
    await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
    await page.locator('.quran-section-grid button[data-quran-tab="mushaf"]').click();
    await page.waitForSelector('.mf-page-text .mf-ayah', {timeout: 30_000});
    const ink = await page.evaluate(() => getComputedStyle(document.querySelector('.mf-page-text .mf-ayah') as HTMLElement).color);
    expect(ink).not.toBe(GOLD);
  });
});
