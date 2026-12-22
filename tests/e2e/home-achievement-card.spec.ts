import {expect, test} from '@playwright/test';

/**
 * The achievement entry on the home screen keeps its icon beside the title and subtitle, vertically centred in the card, like the
 * other home cards. Checked by geometry with tolerances (no exact heights), at phone widths, in both themes.
 */
for (const selector of ['.home-achievement-entry', '.home-coach-entry'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    for (const width of [360, 390, 412]) {
      // .home-coach-entry was removed from Home on the user's request (suggestion UI removed): skipped, not deleted.
      const t = selector === '.home-coach-entry' ? test.skip : test;
      t(`${selector} progress badge is centred on one row, no overflow (${width}px, ${theme})`, async ({page}) => {
        await page.setViewportSize({width, height: 800});
        await page.addInitScript((t) => { try { localStorage.setItem('rabbani-theme-v1', t); } catch { /* ignore */ } }, theme);
        // The progress badge only renders when today has items (hasTodayItems), so seed one task
        // for today; without it the card collapses to its quiet «الإنجاز» label and there is no
        // ring to measure.
        await page.addInitScript(() => {
          const raw = localStorage.getItem('rabbani-v1');
          const st = raw ? JSON.parse(raw) : {};
          const d = new Date();
          const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          st.tasks = [{id: 't1', title: 'مهمة اليوم', period: 'daily', done: false, optional: false, scheduledDate: day}];
          localStorage.setItem('rabbani-v1', JSON.stringify(st));
        });
        await page.goto('/');
        const card = page.locator(selector);
        await card.waitFor({state: 'visible', timeout: 30_000});
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const g = await page.evaluate((sel) => {
          const rect = (e: Element) => { const b = e.getBoundingClientRect(); return {x: b.x, y: b.y, w: b.width, h: b.height}; };
          const card = document.querySelector(sel) as HTMLElement;
          const icon = card.querySelector('.hua-mini-ring')!;
          const small = card.querySelector('.hua-progress-label')!;
          return {card: rect(card), icon: rect(icon), small: rect(small), scrollW: card.scrollWidth, clientW: card.clientWidth, vw: window.innerWidth, docW: document.documentElement.scrollWidth};
        }, selector);
        const mid = (r: {y: number; h: number}) => r.y + r.h / 2;
        // Progress ring and label share one row in the redesigned badge.
        expect(Math.abs(mid(g.icon) - mid(g.small)), 'ring centre vs label centre').toBeLessThanOrEqual(3);
        expect(Math.abs(mid(g.card) - mid(g.icon)), 'icon centre vs card centre').toBeLessThanOrEqual(3);
        expect(Math.abs(mid(g.card) - mid(g.small)), 'label centre vs card centre').toBeLessThanOrEqual(3);
        expect(g.icon.x).toBeGreaterThan(g.small.x);
        // nothing overflows the card or the page
        expect(g.scrollW).toBeLessThanOrEqual(g.clientW + 1);
        expect(g.docW).toBeLessThanOrEqual(g.vw + 1);
        expect(g.small.x).toBeGreaterThanOrEqual(g.card.x);
        expect(g.small.x + g.small.w).toBeLessThanOrEqual(g.card.x + g.card.w + 1);
      });
    }
  }
}
