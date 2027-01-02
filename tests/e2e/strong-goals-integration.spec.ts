import {expect, test, type Page} from '@playwright/test';

// رحلة متكاملة للمؤمن القوي: هدف + خطوات بكل الوتيرات + تذكيرات + تعديل/حذف + تكامل مع الرئيسية والأجندة والإنجاز والمدرّب.
const readState = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('rabbani-v1') || '{}'));

async function openGoals(page: Page) {
  await page.locator('.home-pathways-grid button[data-pathway="goals"]').click();
  await expect(page.locator('.strong-goals')).toBeVisible();
  await expect(page.locator('.goal-list-heading')).toBeVisible();
}

async function goHome(page: Page) {
  await page.locator('.mobile-nav button[data-section="home"]').click();
  await expect(page.locator('.home-dashboard')).toBeVisible();
}

async function addStep(page: Page, title: string, period: string, options: {customDate?: string; alert?: boolean} = {}) {
  const form = page.locator('.goal-add-step').first();
  await form.locator('input[placeholder="خطوة عملية لهذا الهدف"]').fill(title);
  await form.locator('select').selectOption(period);
  if (period === 'custom' && options.customDate) await form.locator('input[type=date]').fill(options.customDate);
  if (options.alert) await form.locator('.task-alert-toggle-btn').click();
  await form.locator('button[type="submit"]').click();
  await expect(page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: title})).toHaveCount(1);
}

async function stepCheckbox(page: Page, title: string) {
  return page.getByRole('checkbox', {name: `إنجاز ${title}`, exact: true});
}

test.describe('المؤمن القوي — تكامل شامل', () => {
  test.use({viewport: {width: 390, height: 844}});

  test('goal lifecycle with every step period, alerts and downstream views', async ({page}) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openGoals(page);

    const today = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const plusDays = (n: number) => page.evaluate(offset => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }, n);
    const targetDate = await plusDays(30);
    const customDate = await plusDays(2);
    const movedCustomDate = await plusDays(3);

    // 1) إنشاء الهدف
    await page.locator('.goal-empty-cta').click();
    await page.locator('input[placeholder*="قراءة كتاب نافع"]').fill('هدف شامل');
    await page.locator('textarea[placeholder*="تعلّم ما ينفعني"]').fill('نية شاملة');
    await page.locator('.goal-create-form input[type=date]').fill(targetDate);
    await page.getByRole('button', {name: 'إضافة الهدف'}).click();
    await expect(page.locator('.goal-plan-body')).toBeVisible();
    await expect(page.locator('.goal-period-empty-summary')).toBeVisible();

    // 2) إضافة خطوة لكل وتيرة، مع تنبيه للخطوة المخصصة
    await addStep(page, 'خطوة يومية', 'daily');
    await addStep(page, 'خطوة أسبوعية', 'weekly');
    await addStep(page, 'خطوة شهرية', 'monthly');
    await addStep(page, 'خطوة سنوية', 'yearly');
    await addStep(page, 'خطوة مخصصة', 'custom', {customDate, alert: true});

    let st = await readState(page);
    expect(st.goals).toHaveLength(1);
    const goal = st.goals[0];
    const stepByTitle = (state: typeof st, title: string) => state.goals[0].steps.find((s: {title: string}) => s.title === title);
    const customStep = stepByTitle(st, 'خطوة مخصصة');
    const customAlertKey = `goal:${goal.id}:${customStep.id}`;
    expect(st.taskSchedules?.[customAlertKey]).toMatchObject({
      title: 'خطوة مخصصة',
      sourceLabel: 'المؤمن القوي',
      initialDate: customDate,
      confirmedDate: customDate,
      notifyEnabled: true,
    });

    // 3) إنجاز الخطوات من تبويبات الفترات مع تزامن خانات الخطة
    for (const [period, title, card] of [
      ['daily', 'خطوة يومية', 'خطوات اليوم'],
      ['weekly', 'خطوة أسبوعية', 'خطوات الأسبوع'],
      ['monthly', 'خطوة شهرية', 'خطوات الشهر'],
      ['yearly', 'خطوة سنوية', 'خطوات السنة'],
      ['custom', 'خطوة مخصصة', 'خطوات بتاريخ مخصص'],
    ] as const) {
      const tab = page.locator(`.goal-period-tab[data-period="${period}"]`);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator(`.goal-period-card-${period}`)).toBeVisible();
      const cardBox = page.getByRole('checkbox', {name: `إنجاز ${title} ضمن ${card}`, exact: true});
      await cardBox.check();
      await expect(await stepCheckbox(page, title)).toBeChecked();
    }
    await expect(page.locator('.goal-history-list')).toContainText('هدف شامل');
    await page.getByRole('button', {name: 'كل السجل'}).click();
    for (const title of ['خطوة يومية', 'خطوة أسبوعية', 'خطوة شهرية', 'خطوة سنوية', 'خطوة مخصصة']) {
      await expect(page.locator('.goal-history-list')).toContainText(title);
    }
    st = await readState(page);
    expect(Object.keys(stepByTitle(st, 'خطوة يومية').done)).toEqual([today]);
    expect(Object.keys(stepByTitle(st, 'خطوة أسبوعية').done)).toHaveLength(1);
    expect(Object.keys(stepByTitle(st, 'خطوة شهرية').done)).toEqual([today.slice(0, 7)]);
    expect(Object.keys(stepByTitle(st, 'خطوة سنوية').done)).toEqual([today.slice(0, 4)]);
    expect(Object.keys(stepByTitle(st, 'خطوة مخصصة').done)).toEqual([today]);

    // 4) فك الإنجاز وإعادته: المخصصة لمرة واحدة تُمسح ثم تعود بتاريخ اليوم
    const dailyPlan = await stepCheckbox(page, 'خطوة يومية');
    await dailyPlan.uncheck();
    await expect(dailyPlan).not.toBeChecked();
    await dailyPlan.check();
    const customPlan = await stepCheckbox(page, 'خطوة مخصصة');
    await customPlan.uncheck();
    await expect(customPlan).not.toBeChecked();
    await customPlan.check();
    st = await readState(page);
    expect(Object.keys(stepByTitle(st, 'خطوة مخصصة').done)).toEqual([today]);

    // 5) تعديل عنوان الخطوة الأسبوعية مع الحفاظ على إنجازها
    const weeklyWrap = page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: 'خطوة أسبوعية'});
    await weeklyWrap.getByRole('button', {name: 'تعديل خطوة خطوة أسبوعية', exact: true}).click();
    const weeklyForm = weeklyWrap.locator('.goal-step-edit');
    await weeklyForm.locator('input[aria-label="اسم الخطوة"]').fill('خطوة أسبوعية معدلة');
    await weeklyForm.locator('button').first().click();
    await expect(page.locator('.goal-plan-body')).toContainText('خطوة أسبوعية معدلة');
    await page.locator('.goal-period-tab[data-period="weekly"]').click();
    await expect(page.locator('.goal-period-card-weekly')).toContainText('خطوة أسبوعية معدلة');
    await expect(await stepCheckbox(page, 'خطوة أسبوعية معدلة')).toBeChecked();

    // 6) تعديل موعد الخطوة المخصصة يحافظ على إنجازها ويحرك موعد تنبيهها
    const customWrap = page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: 'خطوة مخصصة'});
    await customWrap.getByRole('button', {name: 'تعديل خطوة خطوة مخصصة', exact: true}).click();
    const customForm = customWrap.locator('.goal-step-edit');
    await customForm.locator('input[type=date]').fill(movedCustomDate);
    await customForm.locator('button').first().click();
    await expect(customWrap).toContainText('خطوة مخصصة');
    st = await readState(page);
    const updatedCustom = stepByTitle(st, 'خطوة مخصصة');
    expect(updatedCustom.customDate).toBe(movedCustomDate);
    expect(Object.keys(updatedCustom.done)).toEqual([today]);
    expect(st.taskSchedules?.[`goal:${goal.id}:${updatedCustom.id}`]).toMatchObject({initialDate: movedCustomDate, confirmedDate: movedCustomDate});

    // 7) تنبيه مضمّن لخطوة سنوية: إضافة ثم إيقاف
    const yearlyWrap = page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: 'خطوة سنوية'});
    await yearlyWrap.locator('.task-alert-chip-btn').click();
    await yearlyWrap.locator('.task-alert-save-btn').click();
    st = await readState(page);
    const yearlyStep = stepByTitle(st, 'خطوة سنوية');
    const yearlyAlertKey = `goal:${goal.id}:${yearlyStep.id}`;
    expect(st.taskSchedules?.[yearlyAlertKey]).toMatchObject({title: 'خطوة سنوية', sourceLabel: 'المؤمن القوي', notifyEnabled: true});
    await yearlyWrap.locator('.task-alert-chip-btn').click();
    await yearlyWrap.locator('.task-alert-mute-btn').click();
    st = await readState(page);
    expect(st.taskSchedules?.[yearlyAlertKey]?.notifyEnabled).toBe(false);

    // 8) تعديل الهدف والتحقق من بقائه بعد إعادة التحميل
    await page.getByRole('button', {name: 'تعديل الهدف', exact: true}).click();
    const editForm = page.locator('.goal-edit-form');
    await editForm.locator('input').first().fill('هدف شامل معدل');
    await editForm.getByRole('button', {name: 'حفظ التعديل'}).click();
    await expect(page.locator('.goal-plan-head h3')).toContainText('هدف شامل معدل');

    await page.reload();
    await page.locator('.home-dashboard').waitFor();
    await openGoals(page);
    await expect(page.locator('.goal-plan-head h3')).toContainText('هدف شامل معدل');
    for (const [period, text] of [
      ['daily', 'خطوة يومية'],
      ['weekly', 'خطوة أسبوعية معدلة'],
      ['monthly', 'خطوة شهرية'],
      ['yearly', 'خطوة سنوية'],
      ['custom', 'خطوة مخصصة'],
    ] as const) {
      await page.locator(`.goal-period-tab[data-period="${period}"]`).click();
      await expect(page.locator(`.goal-period-card-${period}`)).toContainText(text);
    }
    await page.locator('.goal-expand-btn').click();
    await expect(await stepCheckbox(page, 'خطوة سنوية')).toBeChecked();
    await expect(await stepCheckbox(page, 'خطوة مخصصة')).toBeChecked();
    await page.getByRole('button', {name: 'كل السجل'}).click();
    await expect(page.locator('.goal-history-list')).toContainText('خطوة أسبوعية معدلة');

    // 9) التكامل: الرئيسية ثم الأجندة
    await goHome(page);
    await expect(page.locator('.home-today-entry')).toBeVisible();
    await page.locator('.hsc-title-btn').click();
    await expect(page.locator('.today-tasks-view')).toBeVisible();
    await expect(page.locator('.today-tasks-view')).toContainText('خطوة يومية');
    await expect(page.locator('.today-tasks-view')).toContainText('خطوة مخصصة');
    await page.locator('.today-tasks-view [role="tab"]', {hasText: 'أسبوعي'}).click();
    await expect(page.locator('.today-tasks-view')).toContainText('خطوة أسبوعية معدلة');

    // 10) المدرّب الذكي
    await goHome(page);
    await page.locator('.home-pathways-grid button[data-pathway="coach"]').click();
    await expect(page.locator('.coach-page')).toBeVisible();

    // 11) الإنجاز: ظهور إنجازات الخطوات في سجل النشاط
    await goHome(page);
    const achEntry = page.locator('.home-achievement-entry');
    if (await achEntry.count()) {
      await achEntry.click();
      await expect(page.locator('.ach-page')).toBeVisible();
      const disclosure = page.locator('.ach-feed-disclosure');
      if (await disclosure.count()) {
        if (!(await disclosure.getAttribute('open'))) await disclosure.locator('summary').click();
        await expect(page.locator('.ach-feed-list')).toContainText('أنجزت خطوة: خطوة يومية');
        await expect(page.locator('.ach-feed-list')).toContainText('أنجزت خطوة: خطوة سنوية');
      }
    }

    // 12) حذف خطوة ثم حذف الهدف مع تنظيف التذكيرات
    await goHome(page);
    await openGoals(page);
    await page.locator('.goal-expand-btn').click();
    const customWrapAgain = page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: 'خطوة مخصصة'});
    await customWrapAgain.getByRole('button', {name: 'حذف خطوة خطوة مخصصة', exact: true}).click();
    await expect(page.locator('.goal-plan-body .goal-step-wrap').filter({hasText: 'خطوة مخصصة'})).toHaveCount(0);
    st = await readState(page);
    expect(st.taskSchedules?.[`goal:${goal.id}:${updatedCustom.id}`]).toBeUndefined();

    await page.getByRole('button', {name: 'حذف هدف هدف شامل معدل', exact: true}).click();
    await page.getByRole('button', {name: 'تأكيد الحذف', exact: true}).click();
    await expect(page.locator('.goal-empty')).toBeVisible();
    st = await readState(page);
    expect(st.goals).toEqual([]);
    expect(Object.keys(st.taskSchedules || {}).filter(k => k.startsWith(`goal:${goal.id}:`))).toEqual([]);

    await page.reload();
    await page.locator('.home-dashboard').waitFor();
    await openGoals(page);
    await expect(page.locator('.goal-empty')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
