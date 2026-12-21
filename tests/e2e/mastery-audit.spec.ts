import {test,expect} from '@playwright/test';
import {shot} from './shot';
async function enter(page:import('@playwright/test').Page,tab='hifz'){
 await page.goto('/');await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();const ui=page.locator('.qm-workspace').first();
 if(tab==='revision')await ui.getByRole('button',{name:'مراجعة واسترجاع',exact:true}).click();
 return ui;
}
test('progressive visible recall records self assessment without spaced evidence',async({page},info)=>{
 const ui=await enter(page,'revision');await ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true}).click();
 await ui.getByRole('button',{name:'إخفاء تدريجي',exact:true}).click();await expect(ui.locator('.quran-verse-hidden')).toHaveCount(0);
 await expect(ui).toContainText('مساعدة في هذه المحاولة، وليس دليل استرجاع مستقلًا');await page.screenshot({path:shot(`audit-progressive-${info.project.name}.png`)});
 await ui.getByRole('button',{name:'أنهيت محاولة الاسترجاع، انتقل للتقييم',exact:true}).click();await ui.getByRole('button',{name:'متقن',exact:true}).click();
 const root=await page.evaluate(()=>JSON.parse(localStorage.getItem('rabbani-mastery-v1')!));expect(root.assessments).toHaveLength(1);expect(root.projections[0].evidence).toEqual([]);expect(root.schedules[0].intervalIndex).toBe(0);
});
test('corrupt learning data stays recoverable and cannot be overwritten by a fresh session',async({page})=>{
 const ui=await enter(page);await page.evaluate(()=>localStorage.setItem('rabbani-mastery-v1','broken-private-learning'));await page.reload();
 await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
 await expect(ui.getByRole('alert')).toContainText('غير قابلة للقراءة');await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();await expect(ui.locator('h2')).toHaveText('ابدأ حفظك خطوة بخطوة');
 expect(await page.evaluate(()=>localStorage.getItem('rabbani-mastery-v1'))).toBe('broken-private-learning');
 expect(await page.evaluate(()=>localStorage.getItem('rabbani-mastery-v1:quarantine'))).toBe('broken-private-learning');
});
test('a second window change is not overwritten and error is visible',async({page},info)=>{
 const ui=await enter(page);await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();
 await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('rabbani-mastery-v1')!);r.updatedAt='2026-11-24T12:00:00Z';localStorage.setItem('rabbani-mastery-v1',JSON.stringify(r));});
 await ui.getByRole('button',{name:'التالي: افهم',exact:true}).click();await expect(ui.locator('h2')).toHaveText('استمع');await expect(ui.getByRole('alert')).toContainText('نافذة أخرى');
 await ui.getByRole('alert').scrollIntoViewIfNeeded();await page.screenshot({path:shot(`audit-storage-${info.project.name}.png`)});
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('rabbani-mastery-v1')!).sessions[0].stage)).toBe('listen');
});
test('resuming an assessment requires a fresh recall, not reused prior-day completion',async({page})=>{
 const ui=await enter(page,'revision');await ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true}).click();
 await ui.getByRole('button',{name:'أنهيت محاولة الاسترجاع، انتقل للتقييم',exact:true}).click();
 await ui.getByRole('button',{name:'رجوع وحفظ الموضع',exact:true}).click();await ui.getByRole('button',{name:/استئناف/}).first().click();
 await expect(ui.locator('h2')).toHaveText('سمّع من ذاكرتك');const r=await page.evaluate(()=>JSON.parse(localStorage.getItem('rabbani-mastery-v1')!));expect(r.recallAttempts.at(-1).completedAt).toBeUndefined();
});
test('no storage persistence API gives a clear unsupported state',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'storage',{value:undefined,configurable:true}));const ui=await enter(page);
 await ui.locator('.qm-offline summary').click();await ui.getByRole('button',{name:'طلب الاحتفاظ بالتخزين من المتصفح',exact:true}).click();await expect(ui).toContainText('الاحتفاظ الدائم غير متاح في هذا المتصفح');
});
