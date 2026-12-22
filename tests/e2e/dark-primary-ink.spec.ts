import { expect, test } from '@playwright/test';

/** نسبة تباين WCAG بين لوني rgb() — نفس الدالة المستخدمة في reciters.spec.ts. */
function contrastRatio(fg: string, bg: string): number {
  const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const lum = (rgb: number[]) => {
    const f = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const l1 = lum(parse(fg));
  const l2 = lum(parse(bg));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * حبر الزر الأساسي في الوضع الداكن: عاجي #F3EFE4 على أخضر الهوية #2A725E.
 * القياس على الشاشة الحقيقية 4.98:1 (وفوقه 6.30 في التحويم)، فالثابت هنا ليس تجميلًا:
 * لو غمّق أحدٌ الأخضر مستقبلًا بلا قياس، يسقط هذا الاختبار قبل أن يصل main.
 */
const CREAM = 'rgb(243, 239, 228)';
const BRAND_GREEN = 'rgb(42, 114, 94)';
const BRAND_GREEN_HOVER = 'rgb(35, 97, 82)';

test.describe('dark primary button ink', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('dark primary button keeps cream ink on the brand green at AA, in normal and hover', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('rabbani-theme-v1', 'dark'));
    await page.goto('/');

    await page.getByRole('button', { name: 'الإعدادات', exact: true }).first().click();
    const button = page.locator('button.primary', { hasText: 'عرض الباقات' }).first();
    await button.waitFor({ timeout: 30_000 });

    const read = () => button.evaluate(el => {
      const cs = getComputedStyle(el);
      return { ink: cs.color, bg: cs.backgroundColor, opacity: cs.opacity };
    });

    const normal = await read();
    expect(normal.ink).toBe(CREAM);
    expect(normal.bg).toBe(BRAND_GREEN);
    expect(contrastRatio(normal.ink, normal.bg)).toBeGreaterThanOrEqual(4.5);

    // التحويم موجود على المؤشر الدقيق فقط؛ على اللمس يبقى الزر على زوجه العادي.
    await button.hover();
    await page.waitForTimeout(350); // transition: background-color .16s
    const hover = await read();
    const hoverable = await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
    if (hoverable) {
      expect(hover.ink).toBe(CREAM);
      expect(hover.bg).toBe(BRAND_GREEN_HOVER);
    }
    expect(contrastRatio(hover.ink, hover.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
