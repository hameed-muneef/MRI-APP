import {test, expect, type Page} from '@playwright/test';

async function assertNoPageOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${label}: horizontal overflow (${overflow.scrollWidth} > ${overflow.innerWidth})`,
  ).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

async function assertMinTouchTargets(page: Page, selector: string, label: string) {
  const heights = await page.locator(selector).evaluateAll(els =>
    els
      .filter(el => (el as HTMLElement).offsetParent !== null)
      .map(el => ({
        text: (el.textContent ?? '').trim().slice(0, 30),
        h: el.getBoundingClientRect().height,
      })),
  );
  for (const item of heights) {
    expect(item.h, `${label} button "${item.text}" height ${item.h} < 42px`).toBeGreaterThanOrEqual(42);
  }
}


/** يفتح «خيارات إضافية» لو كانت مطوية: حقل التكرار جوّاها. */
async function openExtras(page: Page) {
  const details = page.locator('.notif-reminder-form details').first();
  await expect(details).toBeVisible();
  if (!(await details.evaluate(el => (el as HTMLDetailsElement).open))) {
    await details.locator('summary').click();
  }
}

test.describe('Upcoming Reminders, Alarms & Settings Mobile Redesign', () => {
  test.use({viewport: {width: 375, height: 812}});

  test('Home upcoming cards route cleanly, reminders CRUD + snooze syncs to Home, and all 5 settings tabs work without overflow', async ({page}) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));

    await page.goto('/');
    await expect(page.locator('.home-dashboard')).toBeVisible();
    await assertNoPageOverflow(page, 'home-initial');

    // The upcoming-reminders card is only rendered when a reminder exists.
    await page.locator('button.topbar-settings').click();
    await page.getByRole('tab', {name: /المنبهات/}).click();
    await page.locator('.notif-add-btn').click();
    await page.locator('.notif-reminder-form input[placeholder*="ورد القرآن"]').fill('تذكير لفتح البطاقة');
    await page.locator('.notif-reminder-form button[type="submit"]').click();
    await expect(page.locator('.notif-reminder-card', {hasText: 'تذكير لفتح البطاقة'})).toBeVisible();
    await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();

    // 1. Clicking Home "التذكيرات القادمة" opens Settings directly on "المنبهات والتذكيرات" tab
    await page.locator('.home-next-card-reminders').click();
    await expect(page.locator('.settings-tabs button[role="tab"][aria-selected="true"]')).toContainText('المنبهات');
    await expect(page.locator('.notif-add-btn')).toBeVisible();
    await assertMinTouchTargets(page, '.settings-tabs button, .notif-add-btn', 'alarms-tab');
    await assertNoPageOverflow(page, 'alarms-empty');

    // 2. Create a reminder manually. العنوان الفاضي مسموح ومقصود: ياخد اسم التصنيف الافتراضي
    //    (RemindersPanel: title.trim() || CATEGORY_LABELS[category] || 'منبه').
    await page.locator('.notif-add-btn').click();
    await expect(page.locator('.notif-reminder-form')).toBeVisible();
    await page.locator('.notif-reminder-form button[type="submit"]').click();
    const defaultTitledCard = page.locator('.notif-reminder-card').filter({has: page.locator('.notif-reminder-title-row strong').filter({hasText: /^تذكير شخصي$/})});
    await expect(defaultTitledCard).toBeVisible();
    await defaultTitledCard.locator('button', {hasText: 'حذف'}).click();
    await defaultTitledCard.locator('[role="alertdialog"] button', {hasText: 'تأكيد الحذف'}).click();
    await expect(defaultTitledCard).toHaveCount(0);

    await page.locator('.notif-add-btn').click();
    await expect(page.locator('.notif-reminder-form')).toBeVisible();
    await page.locator('.notif-reminder-form input[placeholder*="ورد القرآن"]').fill('صلاة الضحى');
    await openExtras(page);
    await page.locator('.notif-reminder-form select').filter({has: page.locator('option[value="daily"]')}).selectOption('daily');
    await page.locator('.notif-reminder-form button[type="submit"]').click();
    const firstCard = page.locator('.notif-reminder-card').filter({has: page.locator('.notif-reminder-title-row strong').filter({hasText: /^صلاة الضحى$/})});
    await expect(firstCard).toBeVisible();
    await assertMinTouchTargets(page, '.notif-reminder-actions button, .notif-power-switch', 'reminder-card-actions');

    // 3. Create another reminder via template & weekdays selector
    await page.locator('.notif-template', {hasText: 'أذكار المساء'}).click();
    await expect(page.locator('.notif-reminder-form input[placeholder*="ورد القرآن"]')).toHaveValue('أذكار المساء');
    await openExtras(page);
    await page.locator('.notif-reminder-form select').filter({has: page.locator('option[value="weekdays"]')}).selectOption('weekdays');
    await expect(page.locator('.notif-days-grid .notif-day').first()).toBeVisible();
    await page.locator('.notif-days-grid .notif-day', {hasText: 'الخميس'}).click();
    await page.locator('.notif-reminder-form button[type="submit"]').click();
    await expect(page.locator('.notif-reminder-card', {hasText: 'أذكار المساء'})).toBeVisible();

    // 4. Reload persistence check
    await page.reload();
    await expect(page.locator('.home-next-card-reminders')).toContainText('صلاة الضحى');
    await expect(page.locator('.home-next-card-reminders')).toContainText('أذكار المساء');

    // Navigate back to Alarms tab via Home card
    await page.locator('.home-next-card-reminders').click();
    await expect(page.locator('.notif-reminder-card', {hasText: 'صلاة الضحى'})).toBeVisible();

    // 5. Snooze "صلاة الضحى" and verify HomeDashboard shows "مؤجل مؤقتًا"
    const duhaCard = page.locator('.notif-reminder-card').filter({has: page.locator('.notif-reminder-title-row strong').filter({hasText: /^صلاة الضحى$/})});
    await duhaCard.locator('button', {hasText: 'تأجيل 10 د'}).click();
    await expect(duhaCard.locator('.notif-reminder-due')).toContainText('مؤجل مؤقتًا');

    await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
    await expect(page.locator('.home-next-card-reminders')).toContainText('مؤجل مؤقتًا');

    // 6. Toggle pause, duplicate, and inline delete confirm
    await page.locator('.home-next-card-reminders').click();
    await duhaCard.locator('[role="switch"]').click();
    await expect(duhaCard).toHaveClass(/paused/);
    await expect(duhaCard.locator('[role="switch"]')).toHaveAttribute('aria-checked', 'false');

    await duhaCard.locator('button', {hasText: 'نسخ'}).click();
    await expect(page.locator('.notif-reminder-card', {hasText: 'صلاة الضحى (نسخة)'})).toBeVisible();

    // Inline delete confirmation sits inside card itself
    await duhaCard.locator('button', {hasText: 'حذف'}).click();
    await expect(duhaCard.locator('[role="alertdialog"]')).toBeVisible();
    await duhaCard.locator('[role="alertdialog"] button', {hasText: 'تأكيد الحذف'}).click();
    await expect(page.locator('.notif-reminder-card').filter({has: page.locator('.notif-reminder-title-row strong').filter({hasText: /^صلاة الضحى$/})})).toHaveCount(0);

    // 7. Sub-tab: Scheduled task notifications
    await page.locator('.notif-subtabs button', {hasText: 'تذكيرات المهام المجدولة'}).click();
    await expect(page.locator('.notif-task-panel')).toBeVisible();
    await assertNoPageOverflow(page, 'alarms-tasks-subtab');

    // 8. Tab 3: الأذان والصلوات — unified muezzin + collapsible per-prayer customization
    await page.locator('.settings-tabs button[role="tab"]', {hasText: 'الأذان'}).click();
    const adhanSettings = page.locator('details.pgp-adhan-collapse');
    if ((await adhanSettings.count()) > 0 && (await adhanSettings.getAttribute('open')) === null) {
      await adhanSettings.locator('> summary').click();
    }
    await expect(page.locator('#unified-muezzin-select')).toBeVisible();
    await page.locator('.notif-prayer-panel details.notif-extras > summary').click();
    await expect(page.locator('.notif-prayer-card').first()).toBeVisible();
    const fajrCard = page.locator('.notif-prayer-card').first();
    await fajrCard.locator('.notif-prayer-expand').click();
    await expect(fajrCard.locator('#prayer-0-before')).toBeVisible();
    await fajrCard.locator('#prayer-0-before').fill('15');
    await fajrCard.locator('button', {hasText: 'حفظ إعدادات الفجر'}).click();
    await expect(fajrCard.locator('.notif-prayer-summary')).toContainText('قبل 15 د');
    await assertNoPageOverflow(page, 'adhan-tab');

    // 9. Tab 4: الهدوء والإشعارات — Quiet hours + Save
    await page.locator('.settings-tabs button[role="tab"]', {hasText: 'الهدوء'}).click();
    await expect(page.locator('.notif-general-panel')).toBeVisible();
    await page.locator('.notif-general-panel label', {hasText: 'ساعات الهدوء'}).click();
    await page.locator('.notif-general-panel button', {hasText: 'حفظ التغييرات'}).click();
    await expect(page.locator('.notif-general-panel button', {hasText: 'تم الحفظ'})).toBeVisible();
    await assertNoPageOverflow(page, 'quiet-tab');

    // 10. Tab 1: المظهر والبيانات — Dark mode + 320px narrow mobile stress check
    await page.locator('.settings-tabs button[role="tab"]', {hasText: 'عام'}).click();
    await expect(page.locator('.appearance-seg')).toBeVisible();
    await expect(page.locator('.settings-tabs button[role="tab"]')).toHaveCount(5);
    await page.locator('.appearance-seg button', {hasText: 'ليلي'}).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.setViewportSize({width: 320, height: 740});
    await assertNoPageOverflow(page, 'settings-general-dark-320');

    await page.locator('.settings-tabs button[role="tab"]', {hasText: 'المنبهات والتذكيرات'}).click();
    await assertNoPageOverflow(page, 'settings-alarms-dark-320');

    await page.locator('.mobile-nav button', {hasText: 'الرئيسية'}).click();
    await assertNoPageOverflow(page, 'home-dark-320');

    // Click Home prayer card -> lands on Adhan tab
    await page.locator('.home-next-card-prayer').click();
    await expect(page.locator('.settings-tabs button[role="tab"][aria-selected="true"]')).toContainText('الأذان');
    await assertNoPageOverflow(page, 'settings-adhan-dark-320');

    expect(errors, `Runtime errors detected:\n${errors.join('\n')}`).toEqual([]);
  });

  test('a task scheduled past tomorrow lives in قادمة, with Arabic date and time', async ({page}) => {
    await page.addInitScript(() => {
      localStorage.setItem('clean_slate_v3_done', 'true');
      if (!localStorage.getItem('rabbani-v1')) {
        localStorage.setItem('rabbani-v1', JSON.stringify({tasks: [{id: 'far-1', title: 'مهمة بعد خمسة أيام', period: 'daily', done: false, optional: true}]}));
      }
    });
    await page.goto('/');
    await page.locator('.home-today-list').click();
    const card = page.locator('.today-task-card').filter({hasText: 'مهمة بعد خمسة أيام'});
    await expect(card).toBeVisible();
    const far = await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() + 5);
      return new Intl.DateTimeFormat('en-CA').format(d);
    });
    await card.locator('.today-task-menu-btn').first().click();
    await card.getByRole('button', {name: /^(جدولة|تعديل الموعد|إعادة جدولة)/}).first().click();
    await card.locator('input[type="date"]').first().fill(far);
    await card.getByRole('button', {name: 'تأكيد الجدولة'}).click();

    // مهمة بعد خمسة أيام لا تظهر في اليوم ولا في المتأخرة
    await expect(page.locator('.today-task-card').filter({hasText: 'مهمة بعد خمسة أيام'})).toHaveCount(0);
    // المهام المجدولة بعد غدٍ لها مدخل «قادمة» في السويتشر
    await page.getByRole('tab', {name: /قادمة/}).first().click();
    await expect(page.locator('.today-task-card').filter({hasText: 'مهمة بعد خمسة أيام'})).toHaveCount(1);

    // التاريخ والوقت بالعربي، بأرقام لاتينية وبلا AM/PM
    const farCard = page.locator('.today-task-card').filter({hasText: 'مهمة بعد خمسة أيام'}).first();
    await farCard.locator('.today-task-menu-btn').first().click();
    const meta = await farCard.locator('.today-task-meta-item.is-confirmed').first().innerText();
    expect(meta).not.toMatch(/[٠-٩]/);
    expect(meta).not.toMatch(/AM|PM/);
    expect(meta).toMatch(/[0-9]/);
  });

  test('a missed task restarts its reschedule draft from now', async ({page}) => {
    await page.clock.install({time: new Date('2026-12-03T10:00:00+02:00')});
    await page.addInitScript(() => {
      localStorage.setItem('clean_slate_v3_done', 'true');
      if (!localStorage.getItem('rabbani-v1')) {
        localStorage.setItem('rabbani-v1', JSON.stringify({
          tasks: [{id: 'late-1', title: 'مهمة فات موعدها', period: 'weekly', done: false, optional: true}],
          taskSchedules: {
            'late-1': {
              title: 'مهمة فات موعدها',
              sourceLabel: 'أسبوعي مع الله',
              initialDate: '2026-12-02',
              initialTime: '09:00',
              confirmedDate: '2026-12-02',
              confirmedTime: '09:00',
              notifyEnabled: true,
            },
          },
        }));
      }
    });
    await page.goto('/');
    await page.locator('.home-today-list').click();
    await page.getByRole('tab', {name: /متأخرة/}).first().click();
    const late = page.locator('.today-task-card').filter({hasText: 'مهمة فات موعدها'}).first();
    await late.locator('.today-task-menu-btn').first().click();
    await late.getByRole('button', {name: /^(جدولة|تعديل الموعد|إعادة جدولة)/}).first().click();
    await expect(late.locator('input[type="date"]')).toHaveValue('2026-12-03');
    // الساعة المتوقعة تُحسب من الساعة المثبّتة في المتصفح، لا رقمًا ثابتًا يعتمد على توقيت الرانر
    const expectedHour = await page.evaluate(() => String(new Date().getHours()).padStart(2, '0'));
    await expect(late.locator('.task-time-selects select').nth(0)).toHaveValue(expectedHour);
  });
});
