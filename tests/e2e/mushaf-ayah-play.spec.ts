import {test, expect} from '@playwright/test';

const TINY_MP3 = Buffer.from('fffb9064000000000000000000000000496e666f0000000f000000010000010000'.padEnd(32 + 320, '0'), 'hex');
const RECITER_KEY = 'rabbani-quran-selected-reciter-v1';

async function openFirstAyahSheet(page: import('@playwright/test').Page, reciter: {reciterId: number; moshafId: number; reciterName: string; moshafName: string}) {
  await page.route('https://api.quran.com/api/v4/recitations/**', route => route.fulfill({
    status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'},
    body: JSON.stringify({audio_files: [{verse_key: '1:1', url: 'Alafasy/mp3/001001.mp3'}]}),
  }));
  await page.route('https://**/*.mp3', route => route.fulfill({
    status: 200, contentType: 'audio/mpeg', headers: {'access-control-allow-origin': '*'}, body: TINY_MP3,
  }));
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [RECITER_KEY, JSON.stringify(reciter)] as const);
  await page.goto('/');
  await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
  await page.locator('.quran-section-grid button[data-quran-tab="mushaf"]').click();
  await page.locator('.mf-ayah').first().click();
}

async function playFirstAyah(page: import('@playwright/test').Page) {
  const audioRequest = page.waitForRequest(req => /\/001001\.mp3$/.test(req.url()), {timeout: 15_000});
  await page.locator('.mf-sheet-actions .mf-btn', {hasText: 'تشغيل'}).first().click();
  return audioRequest;
}

test.describe('mushaf: play a single ayah from the ayah sheet', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('reciter with per-ayah audio plays', async ({page}) => {
    await openFirstAyahSheet(page, {reciterId: 123, moshafId: 1, reciterName: 'مشاري العفاسي', moshafName: 'حفص عن عاصم - مرتل'});
    const req = await playFirstAyah(page);
    expect(req.url()).toContain('001001.mp3');
    await expect(page.locator('.mini-audio-player')).toBeVisible({timeout: 15_000});
    await expect(page.locator('.mini-audio-player')).toContainText('آية');
  });

  test('reciter without per-ayah audio explains that ayah playback is unavailable', async ({page}) => {
    await openFirstAyahSheet(page, {reciterId: 1, moshafId: 1, reciterName: 'إبراهيم الأخضر', moshafName: 'حفص عن عاصم - مرتل'});
    await page.locator('.mf-sheet-actions .mf-btn', {hasText: 'تشغيل'}).first().click();
    await expect(page.locator('.toast')).toContainText('التلاوة آية بآية غير متوفرة لهذا القارئ');
    await expect(page.locator('.mini-audio-player')).toHaveCount(0);
  });
});
