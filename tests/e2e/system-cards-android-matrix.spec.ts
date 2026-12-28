import {expect, test, type Page} from '@playwright/test';

type AndroidProfile = {
  id: string;
  apiLevel: string;
  viewport: {width: number; height: number};
  userAgent: string;
  dark?: boolean;
  edgeToEdgeInsets?: {top: number; bottom: number};
};

const ANDROID_PROFILES: AndroidProfile[] = [
  {
    id: 'android-8-9-compact',
    apiLevel: 'Android 9 (API 28)',
    viewport: {width: 320, height: 640},
    userAgent:
      'Mozilla/5.0 (Linux; Android 9; SM-G950F Build/PPR1.180610.011; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Mobile Safari/537.36',
  },
  {
    id: 'android-11-12-standard',
    apiLevel: 'Android 12 (API 31)',
    viewport: {width: 360, height: 780},
    userAgent:
      'Mozilla/5.0 (Linux; Android 12; Pixel 4a Build/SP2A.220505.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/114.0.5735.196 Mobile Safari/537.36',
  },
  {
    id: 'android-13-pixel',
    apiLevel: 'Android 13 (API 33)',
    viewport: {width: 393, height: 851},
    userAgent:
      'Mozilla/5.0 (Linux; Android 13; Pixel 5 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.122 Mobile Safari/537.36',
  },
  {
    id: 'android-15-16-edge-dark',
    apiLevel: 'Android 15/16 Edge-to-Edge (API 35-36)',
    viewport: {width: 412, height: 915},
    userAgent:
      'Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro Build/BP2A.250605.031; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.63 Mobile Safari/537.36',
    dark: true,
    edgeToEdgeInsets: {top: 28, bottom: 24},
  },
];

// Minimal valid WAV header + 16 samples so audio import & HTMLAudioElement accept it cleanly
const TINY_WAV = Buffer.from(
  '52494646' + // RIFF
    '3c000000' + // chunk size
    '57415645' + // WAVE
    '666d7420' + // fmt
    '10000000' + // subchunk1 size (16)
    '0100' + // PCM
    '0100' + // mono
    '44ac0000' + // 44100 Hz
    '88580100' + // byte rate
    '0200' + // block align
    '1000' + // 16 bits/sample
    '64617461' + // data
    '18000000' + // subchunk2 size
    '00'.repeat(24),
  'hex',
);

async function assertNoOverflow(page: Page, label: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(m.scrollWidth, `${label} overflow (${m.scrollWidth} > ${m.innerWidth})`).toBeLessThanOrEqual(
    m.innerWidth + 1,
  );
}

async function applyAndroidEnvironment(page: Page, profile: AndroidProfile) {
  if (profile.dark) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('rabbani-theme-v1', 'dark');
      } catch {
        // ignore
      }
    });
  }
  if (profile.edgeToEdgeInsets) {
    const {top, bottom} = profile.edgeToEdgeInsets;
    await page.addInitScript(
      ({t, b}) => {
        const applyInsets = () => {
          document.documentElement.style.setProperty('--safe-area-inset-top', `${t}px`);
          document.documentElement.style.setProperty('--safe-area-inset-bottom', `${b}px`);
          document.documentElement.style.setProperty('--safe-area-inset-left', '0px');
          document.documentElement.style.setProperty('--safe-area-inset-right', '0px');
        };
        if (document.documentElement) applyInsets();
        document.addEventListener('DOMContentLoaded', applyInsets);
      },
      {t: top, b: bottom},
    );
  }
  // The default state no longer seeds wirds, and the accountability tab this walkthrough visits
  // renders its grid only when a wird exists. Guarded so a reload keeps what the spec wrote.
  await page.addInitScript(() => {
    try {
      // Mark the device as already migrated so the one-time seed-cleanup sweep does not wipe the fixture.
      localStorage.setItem('seed_cleanup_v1_done', 'true');
      localStorage.setItem('seed_cleanup_tracks_v2_done', 'true');
      localStorage.setItem('clean_slate_v3_done', 'true');
      const raw = localStorage.getItem('rabbani-v1');
      const st = raw ? JSON.parse(raw) : {};
      if (Array.isArray(st.wirds) && st.wirds.length > 0) return;
      const now = new Date();
      const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      st.wirds = [{id: 'wird-test', title: 'ورد اختباري', target: 100, count: 0, period: 'daily', periodKey: key}];
      localStorage.setItem('rabbani-v1', JSON.stringify(st));
    } catch {
      // ignore
    }
  });
}

for (const profile of ANDROID_PROFILES) {
  test.describe(`Android Matrix — ${profile.apiLevel} (${profile.viewport.width}x${profile.viewport.height})`, () => {
    test.use({
      viewport: profile.viewport,
      userAgent: profile.userAgent,
      hasTouch: true,
      isMobile: true,
    });

    test('all cards, buttons, Quran sections, settings sound import, Haramain & edge-to-edge layout work cleanly', async ({
      page,
      context,
    }) => {
      test.setTimeout(120_000);
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({latitude: 21.4225, longitude: 39.8262}); // Makkah
      await applyAndroidEnvironment(page, profile);

      const errors: string[] = [];
      page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
      page.on('console', msg => {
        if (msg.type() === 'error') {
          const text = msg.text();
          if (!text.includes('favicon') && !text.includes('ERR_NAME_NOT_RESOLVED')) {
            errors.push(`console.error: ${text.slice(0, 260)}`);
          }
        }
      });

      await page.goto('/');
      await expect(page.locator('.home-dashboard')).toBeVisible();
      if (profile.dark) {
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      }
      await assertNoOverflow(page, `${profile.id}:home`);

      // These browser viewport profiles cannot verify Android's native system-bar insets.

      // 1. Home hero & quick feature cards
      await page.locator('.hero .hero-btn').click();
      await expect(page.locator('.crumb strong')).toContainText('حياتي مع الله');
      await assertNoOverflow(page, `${profile.id}:hero-day`);

      // Navigate back via mobile-nav -> Home -> test reminder & prayer dashboard cards
      await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
      await expect(page.locator('.home-next-card-prayer')).toBeVisible();
      await page.locator('.home-next-card-prayer').click();
      await expect(page.locator('.settings-tabs button[role="tab"][aria-selected="true"]')).toContainText('الأذان');
      await assertNoOverflow(page, `${profile.id}:settings-adhan`);

      await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
      // The «التذكيرات القادمة» card only renders while a reminder is upcoming, so open the same
      // tab from the header settings button.
      await page.locator('button.topbar-settings').click();
      await page.locator('.settings-tabs button[role="tab"]', {hasText: 'المنبهات'}).click();
      await expect(page.locator('.settings-tabs button[role="tab"][aria-selected="true"]')).toContainText('المنبهات');

      // 2. Settings tabs (عام + الهدوء + الصوت) and SoundPanel categories + custom audio import
      await page.locator('.settings-tabs button[role="tab"]', {hasText: 'الهدوء'}).click();
      await expect(page.locator('.notif-general-panel')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:settings-quiet`);

      await page.locator('.settings-tabs button[role="tab"]', {hasText: 'عام'}).click();
      await expect(page.locator('.settings-version-bar')).toContainText('1.0.11');
      await assertNoOverflow(page, `${profile.id}:settings-general`);

      await page.locator('.settings-tabs button[role="tab"]', {hasText: 'الصوت'}).click();
      await expect(page.locator('.notif-sound-filters')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:settings-sound`);

      // Test SoundPanel category filters & custom audio import
      await page.locator('.notif-sound-filters button', {hasText: 'أذان'}).click();
      await page.locator('.notif-sound-filters button', {hasText: 'تكبيرات'}).click();
      await page.locator('.notif-sound-filters button', {hasText: 'نغمات عامة'}).click();
      await page.locator('.notif-sound-filters button', {hasText: 'الكل'}).click();

      await page.locator('select[aria-label="تصنيف الصوت المستورد"]').selectOption('adhan');
      await page.locator('.notif-upload input[type="file"]').setInputFiles({
        name: 'custom-test-adhan.wav',
        mimeType: 'audio/wav',
        buffer: TINY_WAV,
      });
      await expect(page.locator('.notif-sound-list')).toContainText('custom-test-adhan', {timeout: 10_000});
      await page.locator('select[aria-label="تصنيف custom-test-adhan"]').selectOption('takbeer');
      await expect(page.locator('.notif-sound-filters button', {hasText: 'تكبيرات (2)'})).toBeVisible();
      await page.locator('button[aria-label="حذف custom-test-adhan"]').click();

      // 3. Quran & Sunnah all 12 tabs + interactive cards
      await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
      await expect(page.locator('.quran-section-grid')).toBeVisible();

      for (const tab of [
        'mushaf',
        'tafsir',
        'translations',
        'reciters',
        'legacy',
        'bukhari',
        'muslim',
        'sunnah',
        'routine',
        'azkar',
      ]) {
        await page.locator(`.quran-section-grid button[data-quran-tab="${tab}"]`).click();
        await assertNoOverflow(page, `${profile.id}:quran-${tab}`);
      }

      // Exercise Azkar counter & language buttons (dedicated Adhkar library view)
      await expect(page.locator('.azkar-page')).toBeVisible({timeout: 10_000});
      await page.locator('.azk-lang-group button', {hasText: 'EN'}).click();
      await page.locator('.azk-lang-group button', {hasText: 'العربية'}).click();
      await page.locator('.azk-cat-main').first().click();
      const firstBump = page.locator('.azk-tap-counter').first();
      await expect(firstBump).toBeVisible();
      const tally = firstBump.locator('.azk-tap-tally');
      const tallyBefore = await tally.innerText();
      await firstBump.click();
      await expect.poll(() => tally.innerText()).not.toBe(tallyBefore);
      // Return to the Quran & Sunnah hub before opening the next section.
      await page.locator('.quran-back-hub-btn').click();
      await expect(page.locator('.quran-section-grid')).toBeVisible();

      // Exercise Reciters accordion & filter
      await page.locator('.quran-section-grid button[data-quran-tab="reciters"]').click();
      await page.locator('.reciters-tabs button', {hasText: 'الأشهر'}).click();
      await page.locator('.reciter-toggle').first().click();
      await expect(page.locator('.reciter-actions').first()).toBeVisible();

      // Exercise Hifz Workspace & Bil-Quran plans
      await page.locator('.quran-section-grid button[data-quran-tab="hifz"]').click();
      await expect(page.locator('.hf-entry')).toBeVisible({timeout: 15_000});
      await assertNoOverflow(page, `${profile.id}:hifz-entry`);
      await page.locator('.hf-plans-row').click();
      await expect(page.locator('.hf-plans-wrap')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:hifz-plans`);
      const hifzBack = page.locator('.hf-entry-head button[aria-label="رجوع"]');
      await expect(hifzBack).toBeVisible();
      await hifzBack.click({timeout: 5_000});
      await expect(page.locator('.hf-plans-wrap')).toHaveCount(0);
      await hifzBack.click({timeout: 5_000});
      await expect(page.locator('.hf-entry')).toHaveCount(0);

      // 4. Qibla & Mosques
      await page.locator('.mobile-nav button', {hasText: 'القبلة'}).click({timeout: 5_000});
      await expect(page.locator('.qibla-page')).toBeVisible({timeout: 10_000});
      await assertNoOverflow(page, `${profile.id}:qibla`);

      await page.locator('.mobile-nav button', {hasText: 'المساجد'}).click();
      await expect(page.locator('.mosques-page')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:mosques`);

      // 5. Haramain Live — scroll check ensures buttons/attribution clear mobile bottom nav
      await page.locator('.mobile-nav button', {hasText: 'الحرمين'}).click();
      await expect(page.locator('.haramain')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:haramain`);
      await page.evaluate(() => {
        const content = document.querySelector('main[data-section="haramain"] .content') as HTMLElement | null;
        if (content) content.scrollTop = content.scrollHeight;
      });
      const haramainBottomClear = await page.evaluate(() => {
        const nav = document.querySelector('.mobile-nav')?.getBoundingClientRect();
        const attr = document.querySelector('.haramain-attribution')?.getBoundingClientRect();
        return {navTop: nav?.top ?? 9999, attrBottom: attr?.bottom ?? 0};
      });
      expect(haramainBottomClear.attrBottom).toBeLessThanOrEqual(haramainBottomClear.navTop + 4);

      // 6. Accountability (Reflect & Wird) + Tasks + Goals + Bell Notification Center
      await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
      await page.getByRole('button', {name: /حاسب نفسك/}).first().click();
      await expect(page.locator('.crumb strong')).toContainText('حاسب نفسك');
      await page.getByRole('tab', {name: 'زكِّ نفسك'}).click();
      await expect(page.locator('.wird-grid')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:wird`);

      await page.locator('.notif-bell').click();
      await expect(page.locator('.notif-panel')).toBeVisible();
      await assertNoOverflow(page, `${profile.id}:notif-center`);
      await page.keyboard.press('Escape');

      expect(errors, `${profile.id} runtime errors:\n${errors.join('\n')}`).toEqual([]);
    });
  });
}
