import {expect, test, type Page} from '@playwright/test';

// زر الرجوع في الهاتف (يُحاكى برجوع المتصفح عبر popstate، وهو المسار نفسه الذي يستعمله مستمع زر أندرويد في المنطق المشترك):
// يجب أن يعيد إلى الشاشة التي جاء منها المستخدم فعلًا، وليس إلى المصحف دائمًا.
const back = async (page: Page) => { await page.goBack(); await page.waitForTimeout(250); };
const tab = (page: Page, id: string) => page.locator(`.quran-section-grid button[data-quran-tab="${id}"]`);

test.describe('hifz hardware back navigation', () => {
  test.use({viewport: {width: 360, height: 780}});

  test('back inside the hifz mushaf closes the top layer first, then leaves to the screen it came from', async ({page}) => {
    await page.goto('/');
    await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
    await tab(page, 'tafsir').click();
    await tab(page, 'hifz').click();
    await expect(page.locator('.hf-entry')).toBeVisible({timeout: 15_000});

    // المصحف المفصّل → الرجوع يغلق المصحف ويعود إلى شاشة الدخول للحفظ
    await page.locator('.hf-plans-row').click();
    await page.locator('[data-hifz-detailed]').click();
    const workspace = page.locator('.qm-workspace');
    await expect(workspace).toBeVisible({timeout: 15_000});
    await back(page);
    await expect(workspace).toHaveCount(0);
    await expect(page.locator('.hf-entry')).toBeVisible();

    // جلسة داخل المصحف: الرجوع يغلق طبقة المصحف كاملة ويعود إلى شاشة الدخول للحفظ
    await page.locator('.hf-plans-row').click();
    await page.locator('[data-hifz-detailed]').click();
    await expect(workspace).toBeVisible({timeout: 15_000});
    await workspace.getByRole('navigation', {name: 'مسار الحفظ والمراجعة'}).getByRole('button', {name: 'حفظ جديد', exact: true}).click();
    await workspace.getByRole('button', {name: 'ابدأ الحفظ', exact: true}).click();
    await expect(workspace.locator('.qm-steps')).toBeVisible({timeout: 15_000});
    await back(page);
    await expect(workspace).toHaveCount(0);
    await expect(page.locator('.hf-entry')).toBeVisible();
    // من شاشة الدخول: يعود إلى القسم السابق (التفسير) وليس إلى المصحف
    await back(page);
    await expect(page.locator('.hf-entry')).toHaveCount(0);
    await expect(tab(page, 'tafsir')).toHaveAttribute('aria-current', 'page');
    await back(page);
    await expect(page.locator('.quran-section-grid')).toBeVisible();
    await back(page);
    await expect(page.locator('.quran-section-grid')).toHaveCount(0);
  });

  test('Quran page then hifz: back goes to the Quran page, then to the home screen', async ({page}) => {
    await page.goto('/');
    await page.locator('.mobile-nav button', {hasText: 'القرآن'}).click();
    await tab(page, 'mushaf').click();
    await expect(tab(page, 'mushaf')).toHaveAttribute('aria-current', 'page');
    await tab(page, 'hifz').click();
    await expect(page.locator('.hf-entry')).toBeVisible({timeout: 15_000});
    await back(page);
    await expect(page.locator('.hf-entry')).toHaveCount(0);
    await expect(tab(page, 'mushaf')).toHaveAttribute('aria-current', 'page');
    await back(page);
    await expect(page.locator('.quran-section-grid')).toBeVisible();
    await back(page);
    await expect(page.locator('.quran-section-grid')).toHaveCount(0);
    await expect(page.locator('.mobile-nav button', {hasText: 'الرئيسية'})).toHaveAttribute('aria-current', 'page');
  });

  test('opened from a task (tasks -> hifz): back returns to the tasks screen, not the Quran page', async ({page}) => {
    await page.goto('/');
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const k = Object.keys(localStorage).find(x => /rabbani-v1$/.test(x))!;
      const st = JSON.parse(localStorage.getItem(k)!);
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      st.tasks = [...(st.tasks || []), {id: 't-hifz', title: 'تسميع الإخلاص', period: 'daily', done: false, optional: false, scheduledDate: day, hifz: {passageId: 'p1', sessionId: 's1', surah: 112, from: 1, to: 4}}];
      localStorage.setItem(k, JSON.stringify(st));
    });
    await page.reload();
    await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
    await page.waitForTimeout(700);
    await page.getByRole('button', {name: 'أجندة اليوم'}).first().click();
    await expect(page.locator('h1.agenda-header-line')).toBeVisible();
    await page.locator('.today-task-card').filter({hasText: 'تسميع الإخلاص'}).locator('.today-task-menu-btn').first().click();
    await page.locator('button', {hasText: 'ابدأ التسميع'}).first().click();
    await expect(page.locator('.hf-screen').first()).toBeVisible({timeout: 15_000});
    // أول رجوع يغلق جلسة التسميع المفتوحة (تُحفظ كمتوقفة)، والثاني يغادر مصحف الحفظ إلى المهام.
    // الانتظار هنا إلزامي: الفحص الفوري كان يتخطى الرجوع الأول إن لم تكن طبقة القراءة قد ظهرت بعد.
    await expect(page.locator('.hf-reading')).toBeVisible();
    // كل رجوع يغلق أعلى طبقة (نافذة الإعدادات والتلميح أولًا ثم الجلسة) حتى تظهر شاشة الدخول، دون مغادرة مصحف الحفظ.
    for (let i = 0; i < 4 && !(await page.locator('.hf-entry').count()); i++) {
      await expect(page.locator('.hf-screen').first()).toBeVisible();
      await back(page);
    }
    await expect(page.locator('.hf-entry')).toBeVisible();
    await expect(page.getByText('الأجندة')).toHaveCount(0);
    await back(page);
    await expect(page.locator('.hf-screen')).toHaveCount(0);
    await expect(page.locator('h1.agenda-header-line')).toBeVisible();
    await expect(page.locator('.quran-section-grid')).toHaveCount(0);
  });
});
