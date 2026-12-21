import {expect, test, type Page} from '@playwright/test';

// نمط منبه: مفتاح لكل تذكير، يُحفظ ويُعرض، والافتراضي مغلق. (متصفح، لا هاتف.)
const REMINDERS_KEY = 'rabbani-notif-reminders-v1';

async function openReminders(page: Page) {
  await page.getByRole('button', {name: 'الإعدادات', exact: true}).first().click();
  await page.getByRole('tab', {name: /المنبهات/}).first().click();
  await page.locator('.notif-add-btn').waitFor({timeout: 10000});
}

// التوست بيظهر فوق النموذج ويحجب النقر على المفتاح؛ نستنى يختفي قبل أي تفاعل جديد.
// بدون catch: لو التوست ما اختفاش، الاختبار لازم يفشل مش يعدّي صامت.
async function waitForToastGone(page: Page) {
  await page.locator('.toast').waitFor({state: 'hidden', timeout: 15000});
}

async function stored(page: Page): Promise<Array<{title?: string; alarm_mode?: boolean}>> {
  return page.evaluate(key => JSON.parse(window.localStorage.getItem(key) || '[]'), REMINDERS_KEY);
}

test.describe('نمط منبه للتذكيرات', () => {
  test.use({viewport: {width: 390, height: 844}});
  // هذا المسار طويل بطبيعته (نموذجان + حفظ + إعادة تحميل + تعديل + حفظ)، ويقترب من
  // حد Playwright الافتراضي 30 ثانية على runner محمّل. رفعنا السقف بدل تقصير الخطوات،
  // وفضلت كل خطوة تنتظر شرطًا حقيقيًا (لا انتظار ثابت طويل).
  test.describe.configure({timeout: 90_000});

  test('off by default, saved when on, shown on the row, and switchable off again', async ({page}) => {
    await page.goto('/');
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openReminders(page);

    await page.locator('.notif-add-btn').click();
    await page.getByLabel('العنوان').fill('تذكير عادي');
    const box = page.getByLabel(/نمط منبه/);
    await expect(box).not.toBeChecked();
    await page.getByLabel('الوقت').fill('09:10');
    await page.getByRole('button', {name: /إضافة المنبه/}).first().click();
    await page.waitForTimeout(350);

    await page.locator('.notif-add-btn').click();
    await waitForToastGone(page);
    await page.getByLabel('العنوان').fill('تذكير بنمط منبه');
    // «نمط منبه» جوه قسم «خيارات إضافية» المطوي، فلازم نفتحه الأول.
    await page.locator('.notif-extras summary').click();
    await page.locator('.notif-alarm-mode').click();
    await expect(page.getByLabel(/نمط منبه/)).toBeChecked();
    await page.getByLabel('الوقت').fill('09:20');
    await page.getByRole('button', {name: /إضافة المنبه/}).first().click();
    await page.waitForTimeout(350);

    const rows = await stored(page);
    expect(rows.find(r => r.title === 'تذكير عادي')?.alarm_mode).toBeFalsy();
    expect(rows.find(r => r.title === 'تذكير بنمط منبه')?.alarm_mode).toBe(true);
    await expect(page.locator('.notif-reminder-card').filter({hasText: 'تذكير بنمط منبه'})).toContainText('نمط منبه');
    await expect(page.locator('.notif-reminder-card').filter({hasText: 'تذكير عادي'})).not.toContainText('نمط منبه');

    // بعد إعادة التحميل يبقى المفتاح محفوظًا (تُطبَّع القائمة عند القراءة)
    await page.reload();
    await page.locator('.home-dashboard').waitFor();
    await page.waitForTimeout(900);
    await openReminders(page);
    await page.locator('.notif-reminder-card').filter({hasText: 'تذكير بنمط منبه'}).locator('button[aria-label^="تعديل"]').click();
    await expect(page.getByLabel(/نمط منبه/)).toBeChecked();
    await page.locator('.notif-alarm-mode').click();
    await expect(page.getByLabel(/نمط منبه/)).not.toBeChecked();
    await page.getByRole('button', {name: /حفظ/}).first().click();
    await page.waitForTimeout(350);
    expect((await stored(page)).find(r => r.title === 'تذكير بنمط منبه')?.alarm_mode).toBeFalsy();
  });
});
