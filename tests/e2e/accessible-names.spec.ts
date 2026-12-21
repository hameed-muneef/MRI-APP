import {expect, test, type Page} from '@playwright/test';

// كل عنصر إدخال له اسم يقرؤه قارئ الشاشة (تقرير 2026-12-04، البند 19).
// لا نستخدم مكتبة خارجية: نفحص الاسم المحسوب من aria-label / aria-labelledby / label / title / placeholder.
async function unnamedControls(page: Page) {
  return page.evaluate(() => {
    const name = (el: Element) => {
      const aria = (el.getAttribute('aria-label') || '').trim();
      if (aria) return aria;
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim();
        if (text) return text;
      }
      const id = el.id;
      if (id) {
        const lab = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (lab?.textContent?.trim()) return lab.textContent.trim();
      }
      const wrap = el.closest('label');
      if (wrap?.textContent?.trim()) return wrap.textContent.trim();
      const title = (el.getAttribute('title') || '').trim();
      if (title) return title;
      return (el.getAttribute('placeholder') || '').trim();
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea')) {
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (rect.width === 0 || rect.height === 0 || cs.visibility === 'hidden') continue;
      if (!name(el)) out.push(el.tagName.toLowerCase() + (el.getAttribute('type') ? `[${el.getAttribute('type')}]` : '') + ' ' + (el.className || ''));
    }
    return out;
  });
}

async function visit(page: Page, steps: () => Promise<void>) {
  await steps();
  await page.waitForTimeout(900);
  expect(await unnamedControls(page)).toEqual([]);
}

test.describe('أسماء عناصر الإدخال', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('كل حقول الإدخال والقوائم لها اسم مقروء في الشاشات الرئيسية', async ({page}) => {
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);

    await visit(page, async () => {});
    await visit(page, async () => {
      await page.locator('.mobile-nav button').filter({hasText: 'الرئيسية'}).first().click();
      await page.getByRole('button', {name: /يومي مع الله/}).first().click();
    });
    await visit(page, async () => {
      await page.locator('.mobile-nav button').filter({hasText: 'الرئيسية'}).first().click();
      await page.getByRole('button', {name: /حاسب نفسك/}).first().click();
    });
    await visit(page, async () => { await page.locator('.topbar-settings').first().click(); });
    await visit(page, async () => {
      await page.locator('.mobile-nav button').filter({hasText: 'القرآن'}).first().click();
      await page.waitForTimeout(800);
      await page.locator('[data-quran-tab="hifz"]').click();
      await page.waitForTimeout(1500);
    });
  });
});
