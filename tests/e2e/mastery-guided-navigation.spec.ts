import {test,expect} from '@playwright/test';
import {shot} from './shot';
for(const theme of ['light','dark'])for(const width of [320,390,1280])test(`unified mastery navigation and palette ${theme} ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.addInitScript(t=>localStorage.setItem('rabbani-theme-v1',t),theme);
 await page.goto('/');
 await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();
 const nav=page.getByRole('navigation',{name:'أقسام القرآن والسنة'});
 await expect(nav.locator('button')).toHaveCount(11);
 await expect(nav.getByRole('button',{name:'مصحف الحفظ والإتقان'})).toHaveCount(1);
 await expect(nav.locator('[data-quran-tab="revision"]')).toHaveCount(0);
 await nav.locator('[data-quran-tab="hifz"]').click();
 await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
 const ui=page.getByRole('region',{name:'مصحف الحفظ والإتقان',exact:true});
 const ses=page.getByRole('region',{name:'جلسة الحفظ والإتقان',exact:true});
 await expect(ui).toBeVisible();
 await expect(nav.locator('[aria-current="page"]')).toHaveText(/مصحف الحفظ والإتقان/);
 await page.mouse.move(0,0);
 await expect.poll(async()=>nav.locator('button:not(.active)').evaluateAll(els=>new Set(els.map(el=>getComputedStyle(el).backgroundColor)).size)).toBe(1);
 await page.keyboard.press("Tab");
 await nav.locator('[data-quran-tab="hifz"]').focus();
 expect(await nav.locator('[data-quran-tab="hifz"]').evaluate(e=>getComputedStyle(e).outlineStyle)).toBe('solid');
 await nav.screenshot({path:shot(`quran-menu-${theme}-${width}.png`)});
 const paths=ui.getByRole('navigation',{name:'مسار الحفظ والمراجعة'});
 await paths.getByRole('button',{name:'مراجعة واسترجاع',exact:true}).click();
 await expect(ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true})).toBeVisible();
 await paths.getByRole('button',{name:'حفظ جديد',exact:true}).click();
 await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();
 await expect(ses.locator('h2')).toHaveText('استمع');
 await ses.getByRole('button',{name:'رجوع وحفظ الموضع',exact:true}).click();
 const snapshot=await page.evaluate(()=>localStorage.getItem('rabbani-mastery-v1'));
 await paths.getByRole('button',{name:'مراجعة واسترجاع',exact:true}).click();
 await ui.getByRole('button',{name:'ابدأ الاسترجاع',exact:true}).click();
 await expect(ses.locator('h2')).toHaveText('سمّع من ذاكرتك');
 await ses.getByRole('button',{name:'رجوع وحفظ الموضع',exact:true}).click();
 await paths.getByRole('button',{name:'حفظ جديد',exact:true}).click();
 await expect(ui.getByRole('button',{name:/استئناف/})).toHaveCount(1);
 expect(JSON.parse(snapshot!).sessions).toHaveLength(1);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('rabbani-mastery-v1')!).sessions.length)).toBe(2);
 await ui.locator('h2').scrollIntoViewIfNeeded();
 await page.screenshot({path:shot(`mastery-unified-${theme}-${width}.png`)});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const contrastFailures=await nav.locator('button').evaluateAll(els=>{
  const lum=(s:string)=>{const c=(s.match(/[\d.]+/g)??[]).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
  return els.flatMap(el=>{const fg=getComputedStyle(el.querySelector('strong')!).color,bg=getComputedStyle(el).backgroundColor;const a=lum(fg),b=lum(bg),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return r<4.5?[el.textContent+':'+r]:[]});
 });expect(contrastFailures).toEqual([]);
});

for(const theme of ['light','dark'])for(const width of [320,390,1280])test(`guided entry and safe exit ${theme} ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.addInitScript(t=>localStorage.setItem('rabbani-theme-v1',t),theme);await page.goto('/');
 await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();const ui=page.getByRole('region',{name:/الحفظ والإتقان/});
 await expect(ui.locator('h2')).toHaveText('ابدأ حفظك خطوة بخطوة');
 await expect(ui.getByRole('button',{name:'ابدأ الحفظ',exact:true})).toBeVisible();
 await expect(ui.getByRole('heading',{name:'تقدم مبني على التقييم الذاتي'})).toBeHidden();
 await expect(ui.locator('.qm-offline')).not.toHaveAttribute('open','');
 await ui.screenshot({path:shot(`guided-start-${theme}-${width}.png`)});
 await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();
 await expect(ui.locator('.qm-guidance')).toContainText('الآيات أمامك كاملة');
 // أزرار الخطوة تجلس في نهاية بطاقة الإرشاد (position: static)، فالمطلوب أنها تكون قابلة للوصول
 // والظهور بعد التمرير، لا أن تبقى داخل الشاشة الأولى دون تمرير.
 const next=ui.getByRole('button',{name:'التالي: افهم',exact:true});
 await next.scrollIntoViewIfNeeded();
 await expect(next).toBeInViewport();
 await expect(page.locator('.quran-section-grid')).toBeHidden();
 await expect(ui.getByLabel('القارئ',{exact:true})).toBeVisible();
 await ui.locator('h2').scrollIntoViewIfNeeded();await page.screenshot({path:shot(`guided-session-${theme}-${width}.png`)});
 await ui.getByRole('button',{name:'التالي: افهم',exact:true}).click();await expect(ui.locator('.qm-guidance')).toContainText('اقرأ الآيات');
 await ui.getByRole('button',{name:'التالي: اقرأ وكرّر',exact:true}).click();
 await ui.getByRole('button',{name:'اختبار استرجاع كامل',exact:true}).click();await expect(ui.getByRole('status').filter({hasText:'المخفي: ١، ٢، ٣'})).toBeVisible();
 await expect(ui.locator('.qm-w.is-hidden').first()).toBeVisible();
 expect(await ui.locator('.qm-w.is-hidden .qm-w-text').first().evaluate(e=>getComputedStyle(e).webkitTextFillColor)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
 await ui.getByRole('button',{name:'رجوع وحفظ الموضع',exact:true}).click();await expect(page.locator('.quran-section-grid')).toBeVisible();
 await page.reload();await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();
 await ui.getByRole('button',{name:/استئناف/}).click();await expect(ui.locator('h2')).toHaveText('اقرأ وكرّر');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

for(const theme of ['light','dark'])test(`one understanding source and simple settings ${theme}`,async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.addInitScript(t=>localStorage.setItem('rabbani-theme-v1',t),theme);await page.goto('/');
 await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).first().click();await page.locator('[data-quran-tab="hifz"]').click();await page.locator('.hf-plans-row').click();await page.locator('[data-hifz-detailed]').click();const ui=page.getByRole('region',{name:/الحفظ والإتقان/});await ui.getByRole('button',{name:'ابدأ الحفظ',exact:true}).click();
 await ui.getByRole('button',{name:'فهم الآيات',exact:true}).click();const sheet=page.getByRole('dialog',{name:'لوحة فهم الآية'});
 await expect(sheet.getByLabel('التفسير',{exact:true})).toBeVisible();await expect(sheet.getByLabel('الترجمة',{exact:true})).toHaveCount(0);
 await sheet.getByRole('button',{name:'ترجمة',exact:true}).click();await expect(sheet.getByLabel('الترجمة',{exact:true})).toBeVisible();await expect(sheet.getByLabel('التفسير',{exact:true})).toHaveCount(0);
 await sheet.getByRole('button',{name:'معاني الكلمات',exact:true}).click();await expect(sheet.locator('select')).toHaveCount(0);await page.screenshot({path:shot(`understanding-simple-${theme}.png`)});
 await sheet.getByRole('button',{name:'إغلاق لوحة الفهم'}).click();await ui.getByRole('button',{name:'رجوع وحفظ الموضع'}).click();
 await page.goto('/');await page.getByRole('button',{name:/الإعدادات/}).first().click();
 await page.getByRole('tab',{name:'الهدوء والإشعارات',exact:true}).click();await expect(page.getByLabel('مكان ظهور التذكير')).toBeHidden();await page.getByText('خيارات إضافية للتنبيهات',{exact:true}).click();await expect(page.getByLabel('مكان ظهور التذكير')).toBeVisible();await page.screenshot({path:shot(`settings-simple-${theme}.png`)});
});
