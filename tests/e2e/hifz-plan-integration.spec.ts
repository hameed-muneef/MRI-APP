import {expect, test, type Page} from '@playwright/test';

// خطة الحفظ الموحّدة: التفعيل ← إتمام مقرر اليوم مرة واحدة ← التقدم يُحفظ بعد إعادة التحميل ← بطاقة الخطط تطابق المصحف.
const PLAN_KEY = 'rabbani-bilquran-plan-v1';
const planState = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), PLAN_KEY);

async function openHifz(page: Page) {
  await page.goto('/');
  await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
  await page.locator('.quran-section-grid button[data-quran-tab="hifz"]').click();
  await expect(page.locator('.hf-entry')).toBeVisible({timeout: 15_000});
}

// شرح الخطوات (hf-tip) بقى بيغطي منتصف الشاشة على الهواتف القصيرة، فالضغط على
// الـ scrim من نصّه مش مضمون. الإغلاق الموثوق: زر «فهمت»، أو النقر أعلى الشرح.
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

test.describe('hifz plan integration', () => {
  test.use({viewport: {width: 360, height: 780}});

  test('daily completion advances once, persists on reload, and the plans card matches', async ({page}) => {
    await openHifz(page);
    await page.locator('.hf-plans-row').click();
    await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).first().click();
    await page.locator('.hf-plan-preview-actions .hf-ok').click();
    await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
    const before = await planState(page);
    expect(before.currentIndex).toBe(0);
    expect(before.completedIndices).toEqual([]);

    await finishDay(page);
    await expect(page.locator('.hf-entry-body .hf-big').first()).toBeVisible();
    const after = await planState(page);
    expect(after.planId).toBe(before.planId);
    expect(after.completedIndices).toEqual([0]);
    expect(after.currentIndex).toBe(1);

    // الإتمام الحقيقي يسجّل يومًا واحدًا فقط في سجل الإنجاز (بلا تكرار)
    const achievement = await page.evaluate(() => (JSON.parse(localStorage.getItem('rabbani-v1') || '{}').achievementLog || []).filter((e: {kind: string}) => e.kind === 'bilquran_step'));
    expect(achievement).toHaveLength(1);
    expect(achievement[0].refId).toBe(`${before.planId}#0`);

    // المصحف يعرض الخطة نفسها بعد إعادة التحميل، وبدون تقدّم مضاعف
    await page.reload();
    const reloaded = await planState(page);
    expect(reloaded.completedIndices).toEqual([0]);
    expect(reloaded.currentIndex).toBe(1);
    await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
    await page.locator('.quran-section-grid button[data-quran-tab="hifz"]').click();
    // بطاقة الخطة بقت جوّه «خططي» في شاشة المصحف، مش على صفحة القرآن
    await page.locator('.hf-plans-row').click();
    const card = page.locator('.quran-plans-card');
    await expect(card).toContainText('اليوم 2');
    await expect(card).toContainText('1 مكتمل');

    // فتح مقرر اليوم من البطاقة يبدأ المقرر رقم 2 في المصحف ولا يغيّر التقدم قبل الإتمام
    await card.locator('button', {hasText: 'ابدأ مقرر اليوم'}).click();
    await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
    const reopened = await planState(page);
    expect(reopened.currentIndex).toBe(1);
    expect(reopened.completedIndices).toEqual([0]);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`small short phone 320x568 ${theme}: tip legend fits, 'فهمت' visible without inner scroll, scrim centre clickable, corner closes`, async ({page}) => {
      await page.setViewportSize({width: 320, height: 568});
      await openHifz(page);
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      await page.locator('.hf-plans-row').click();
      await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).first().click();
      await page.locator('.hf-plan-preview-actions .hf-ok').click();
      await expect(page.locator('.hf-tip')).toBeVisible({timeout: 15_000});
      await expect(page.locator('.hf-legend li')).toHaveCount(4);
      const m = await page.evaluate(() => {
        const t = document.querySelector('.hf-tip') as HTMLElement;
        const b = document.querySelector('.hf-tip-ok') as HTMLElement;
        const br = b.getBoundingClientRect();
        const tr = t.getBoundingClientRect();
        // الشرح بيغطي منتصف الشاشة، فالـ scrim المتاح هو المساحة فوقه.
        const el = document.elementFromPoint(160, Math.max(2, Math.round(tr.top) - 6));
        return {inner: t.scrollHeight > t.clientHeight, inView: br.top >= 0 && br.bottom <= window.innerHeight, above: el?.className ?? '', sw: document.documentElement.scrollWidth, iw: window.innerWidth};
      });
      expect(m.inner).toBe(false);
      expect(m.inView).toBe(true);
      expect(m.above).toContain('hf-scrim');
      expect(m.sw).toBeLessThanOrEqual(m.iw + 1);
      await page.locator('.hf-scrim').click({position: {x: 8, y: 8}});
      await expect(page.locator('.hf-tip')).toHaveCount(0);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`small short phone 320x568 ${theme}: no overflow, sheet scrolls to play and close`, async ({page}) => {
      await page.setViewportSize({width: 320, height: 568});
      await openHifz(page);
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      await page.locator('.hf-plans-row').click();
      await page.locator('.hf-plan-card button', {hasText: 'معاينة الجدول'}).first().click();
      await page.locator('.hf-plan-preview-actions .hf-ok').click();
      await expect(page.locator('.hf-reading')).toBeVisible({timeout: 15_000});
      await dismissTip(page);
      await page.locator('.hf-top-actions button[aria-label="إعدادات التشغيل"]').click();
      const sheet = page.locator('.hf-sheet');
      await expect(sheet).toBeVisible();
      const m = await page.evaluate(() => {
        const s = document.querySelector('.hf-sheet') as HTMLElement;
        const r = s.getBoundingClientRect();
        return {top: r.top, bottom: r.bottom, vh: window.innerHeight, scrollable: s.scrollHeight > s.clientHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth};
      });
      expect(m.top).toBeGreaterThanOrEqual(0);
      expect(m.bottom).toBeLessThanOrEqual(m.vh + 1);
      expect(m.sw).toBeLessThanOrEqual(m.iw + 1);
      // زر التشغيل يصل إليه التمرير داخل الورقة، وزر الإغلاق ظاهر
      const play = sheet.locator('.hf-ok');
      await play.scrollIntoViewIfNeeded();
      const pb = await play.boundingBox();
      expect(pb && pb.y >= 0 && pb.y + pb.height <= 568).toBeTruthy();
      await expect(sheet.locator('.hf-sheet-x')).toBeVisible();
      await page.screenshot({path: `/tmp/shots/small-${theme}-sheet.png`});
      await sheet.locator('.hf-sheet-x').click();
      await expect(sheet).toBeHidden();
      await page.screenshot({path: `/tmp/shots/small-${theme}-reading.png`});
    });
  }
});
