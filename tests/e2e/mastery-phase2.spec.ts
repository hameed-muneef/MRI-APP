import {expect,test} from '@playwright/test';
import {shot} from './shot';
for(const width of [360,1280]){
 test(`Phase 2 complete local session and mask controls at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();
  await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
  const ui=page.getByRole('region',{name:/الحفظ والإتقان/});await expect(ui).toBeVisible();
  const contrast=await page.getByRole('button',{name:'ابدأ الحفظ',exact:true}).first().evaluate(el=>{const style=getComputedStyle(el);const lum=(text:string)=>{const c=(text.match(/[\d.]+/g)??[]).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*c[0]+.7152*c[1]+.0722*c[2];};const a=lum(style.color),b=lum(style.backgroundColor);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();
  await expect(ui.locator('h2')).toHaveText('استمع');
  await ui.getByRole('button',{name:'التالي: افهم',exact:true}).click();
  await expect(ui).toContainText('اقرأ الآيات وافتح فهم الآية عند الحاجة.');
  await ui.getByRole('button',{name:'التالي: اقرأ وكرّر',exact:true}).click();
  for(const label of ['إخفاء الكل','إخفاء فردي','إخفاء تدريجي','اختبار استرجاع كامل']){
   await ui.getByRole('button',{name:label,exact:true}).click();
   await ui.getByRole('button',{name:'إظهار الكل فورًا',exact:true}).click();
   await expect(ui.getByRole('status').filter({hasText:'المخفي:'})).toHaveText('المخفي: لا توجد آيات مخفية');
  }
  await ui.getByRole('button',{name:'التالي: اربط',exact:true}).click();
  await expect(ui).toContainText('تُربط كل آية بما قبلها من أول المقطع.');
  await ui.getByRole('button',{name:'رجوع وحفظ الموضع',exact:true}).click();
  await page.reload();
  await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
  await ui.getByRole('button',{name:/استئناف/}).first().click();await expect(ui.locator('h2')).toHaveText('اربط');
  await ui.getByRole('button',{name:'التالي: سمّع',exact:true}).click();
  await ui.getByRole('button',{name:'اختبار استرجاع كامل',exact:true}).click();
  await expect(ui.getByRole('status').filter({hasText:'المخفي:'})).toHaveText('المخفي: ١، ٢، ٣');await expect(ui.locator('.qm-w.is-hidden').first()).toBeVisible();
  await ui.screenshot({path:shot(`mastery-recite-${width}.png`)});
  await expect(page.locator('.mobile-nav')).toBeHidden();
  await ui.locator('.qm-verse-actions').first().scrollIntoViewIfNeeded();
  await page.screenshot({path:shot(`mastery-viewport-verses-${width}.png`)});
  await ui.locator('.qm-footer').scrollIntoViewIfNeeded();
  await page.screenshot({path:shot(`mastery-viewport-footer-${width}.png`)});
  expect(await ui.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await ui.getByRole('button',{name:'أنهيت محاولة الاسترجاع، انتقل للتقييم',exact:true}).click();
  await expect(ui.locator('h2')).toHaveText('قيّم');
  await ui.screenshot({path:shot(`mastery-assess-${width}.png`)});
  await ui.getByRole('button',{name:'متقن',exact:true}).click();
  await expect(ui).toContainText('الحالة: قيد الحفظ');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('rabbani-mastery-v1')!));
  expect(saved.assessments).toHaveLength(1);expect(saved.projections[0].state).toBe('in_progress');
  expect(saved.recallAttempts.find((a:{id:string})=>a.id===saved.assessments[0].attemptId).completedAt).toBeTruthy();
  await ui.screenshot({path:shot(`mastery-summary-${width}.png`)});
  expect(errors).toEqual([]);
 });
}
test('revision starts at recall, individual reveal works in full test',async({page})=>{
 await page.setViewportSize({width:360,height:900});await page.goto('/');
 await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
 const ui=page.getByRole('region',{name:/الحفظ والإتقان/});await ui.getByRole('button',{name:'مراجعة واسترجاع',exact:true}).click();await ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true}).click();
 await expect(ui.locator('h2')).toHaveText('سمّع من ذاكرتك');
 await ui.getByRole('button',{name:'اختبار استرجاع كامل',exact:true}).click();
 await ui.getByRole('button',{name:'إظهار الآية 1',exact:true}).first().click();
 await expect(ui.getByRole('status').filter({hasText:'المخفي:'})).toHaveText('المخفي: ٢، ٣');
 await ui.getByRole('button',{name:'إظهار الكل فورًا',exact:true}).click();await expect(ui.getByRole('status').filter({hasText:'المخفي:'})).toHaveText('المخفي: لا توجد آيات مخفية');
});
test('recording explicit private save, playback list and delete',async({page})=>{
 await page.addInitScript(()=>{
  const stop=()=>{};
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[{stop}]})},configurable:true});
  class RecorderMock{mimeType='audio/webm';ondataavailable:((e:{data:Blob})=>void)|null=null;onstop:(()=>void)|null=null;start(){}stop(){this.ondataavailable?.({data:new Blob(['local-audio'])});this.onstop?.();}}
  Object.defineProperty(window,'MediaRecorder',{value:RecorderMock,configurable:true});
 });
 await page.setViewportSize({width:360,height:900});await page.goto('/');await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
 const ui=page.getByRole('region',{name:/الحفظ والإتقان/});await ui.getByRole('button',{name:'مراجعة واسترجاع',exact:true}).click();await ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true}).click();
 await ui.getByRole('button',{name:'ابدأ التسجيل بإذني',exact:true}).click();await expect(ui).toContainText('جارٍ التسجيل محليًا');
 await ui.getByRole('button',{name:'إيقاف التسجيل',exact:true}).click();await expect(ui.locator('audio')).toHaveCount(1);
 await ui.getByRole('button',{name:'حفظ على الجهاز',exact:true}).click();await expect(ui.locator('audio')).toHaveCount(0);
 await ui.getByRole('button',{name:'أنهيت محاولة الاسترجاع، انتقل للتقييم',exact:true}).click();await ui.getByRole('button',{name:'جيد',exact:true}).click();await expect(page.getByRole('dialog',{name:'تمت الجلسة'})).toBeVisible();await page.getByRole('dialog',{name:'تمت الجلسة'}).getByRole('button',{name:'تم بحمد الله',exact:true}).click();await expect(page.getByRole('dialog',{name:'تمت الجلسة'})).toHaveCount(0);
 await expect(ui).toContainText('تسجيلاتي الخاصة على الجهاز');await ui.getByRole('button',{name:'استماع',exact:true}).click();await expect(ui.locator('audio')).toHaveCount(1);
 await ui.getByRole('button',{name:'حذف التسجيل المحفوظ',exact:true}).click();await expect(ui).not.toContainText('تسجيلاتي الخاصة على الجهاز');
});
