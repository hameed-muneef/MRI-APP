import type {Page} from '@playwright/test';

/**
 * Section labels as the desktop sidebar spells them. The bottom bar carries only the five
 * primary sections (src/navigation/sections.ts, `mobile: true`), and «حياتي مع الله» /
 * «حاسب نفسك» are reached from the home page on a phone, so a spec that clicks them in
 * `.mobile-nav` waits forever on either project.
 */
const SIDEBAR_LABEL: Record<string, string> = {
  'حياتي': 'حياتي مع الله',
  'حاسب نفسك': 'حاسب نفسك',
  'المحاسبة': 'حاسب نفسك',
  'القرآن': 'القرآن والسنة',
  'الحرمين': 'من الحرمين الشريفين',
  'القبلة': 'اتجاه القبلة',
  'المساجد': 'المساجد القريبة',
};

const HOME_ENTRY: Record<string, RegExp> = {
  'حياتي': /يومي مع الله/,
  'حياتي مع الله': /يومي مع الله/,
  'حاسب نفسك': /^حاسب نفسك/,
  'المحاسبة': /^حاسب نفسك/,
};

const visible = async (locator: import('@playwright/test').Locator) =>
  (await locator.count()) > 0 && (await locator.first().isVisible());

/** Open a section however this viewport exposes it: sidebar, bottom bar, or home page. */
export async function openSection(page: Page, name: string): Promise<void> {
  const side = page.locator('.sidebar nav button', {hasText: SIDEBAR_LABEL[name] ?? name});
  if (await visible(side)) {
    await side.first().click();
    return;
  }

  const bar = page.locator('.mobile-nav button', {hasText: name});
  if (await visible(bar)) {
    await bar.first().scrollIntoViewIfNeeded();
    await bar.first().click();
    return;
  }

  const home = page.locator('.mobile-nav button', {hasText: 'الرئيسية'});
  if (await visible(home)) await home.first().click();
  else await page.locator('.sidebar nav button', {hasText: 'الرئيسية'}).first().click();

  const entry = page.getByRole('button', {name: HOME_ENTRY[name] ?? new RegExp(name)}).first();
  await entry.scrollIntoViewIfNeeded();
  await entry.click();
}
