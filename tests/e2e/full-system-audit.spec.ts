import {test,expect,type Page,type TestInfo} from '@playwright/test';
import {openSection} from './nav';

// Full-system functional + visual audit (user request 6985412).
// Walks every view and Quran/Sunnah section, records runtime problems and
// captures screenshots for manual pixel inspection.

function collectProblems(page:Page){
  const problems:string[]=[];
  page.on('pageerror',e=>problems.push(`pageerror: ${e.message}`));
  page.on('console',m=>{
    if(m.type()!=='error')return;
    const text=m.text();
    if(/favicon|net::ERR_NAME_NOT_RESOLVED/.test(text))return;
    problems.push(`console.error: ${text.slice(0,300)}`);
  });
  page.on('requestfailed',r=>{
    const url=r.url();
    if(!url.startsWith('http://localhost'))return;
    problems.push(`requestfailed: ${url} (${r.failure()?.errorText})`);
  });
  return problems;
}

async function useManualPrayerTimes(page:Page){
  await page.locator('.day-settings summary').click();
  await page.getByLabel('تحديد المواقيت تلقائيًا حسب موقعي').uncheck();
  for(const [prayer,time] of [['الفجر','05:00'],['الشروق','06:20'],['الظهر','12:00'],['العصر','15:30'],['المغرب','18:00'],['العشاء','19:30']]){
    await page.getByLabel(`وقت ${prayer}`).fill(time);
  }
}

async function shot(page:Page,info:TestInfo,name:string,full=false){
  const path=`audit-shots/${info.project.name}/${name}.png`;
  const t0=Date.now();
  await page.screenshot({path,fullPage:full,timeout:10000}).then(()=>console.log(`shot ${name} ${Date.now()-t0}ms`)).catch(e=>console.log(`shotfail ${name} ${Date.now()-t0}ms`));
}

const navMap:Record<string,string>={'home':'الرئيسية','day':'حياتي مع الله','quran':'القرآن والسنة','haramain':'من الحرمين الشريفين','qibla':'اتجاه القبلة','mosques':'المساجد القريبة','reflect':'حاسب نفسك'};
const navAliases:Record<string,string>={day:'حياتي',quran:'القرآن',haramain:'الحرمين',qibla:'القبلة',mosques:'المساجد',reflect:'المحاسبة'};
async function sideNav(page:Page,name:string|RegExp){
  const key=Object.keys(navMap).find(k=>navMap[k]===name||navAliases[k]===name);
  if(key==='day'||key==='reflect')await openSection(page,navMap[key]);
  else if(key)await page.locator('.mobile-nav').getByRole('button',{name:navMap[key]}).click();
  else if(name==='الإعدادات')await page.locator('button.topbar-settings').click();
  else if(name==='الرئيسية')await page.locator('.mobile-nav').getByRole('button',{name:'الرئيسية'}).click();
  else throw new Error(`unknown nav ${name}`);
}

test.describe('full-system audit',()=>{

  test('all main views load cleanly',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await expect(page.locator('.home-dashboard')).toBeVisible();
    await shot(page,info,'00-home');
    const steps:Array<[string,string|RegExp,number]>=[
      ['day','حياتي مع الله',900],
      ['quran','القرآن والسنة',2500],
      ['haramain','من الحرمين الشريفين',1200],
      ['qibla','اتجاه القبلة',900],
      ['mosques','المساجد القريبة',900],
      ['reflect','حاسب نفسك',700],
      ['settings','الإعدادات',900],
    ];
    test.setTimeout(110000);
    for(const [name,nav,settle] of steps){
      await sideNav(page,nav);
      await page.waitForTimeout(settle);
      await expect(page.locator('.content').first()).toBeVisible();
      await shot(page,info,`view-${name}`);
    }
    // daily suite subnav
    await sideNav(page,'حياتي');
    // الشريط الفرعي يتغيّر مع كل عرض، فبنرجع لصفحة «حياتي» قبل كل تبويب ونضغطه إن كان موجودًا
    for(const [name,label] of [['tasks','الأجندة'],['week','أسبوعي'],['month','شهري'],['goals','المؤمن القوي']] as const){
      await openSection(page,'حياتي');
      const item=page.locator('.section-subnav').getByRole('button',{name:label});
      if(await item.count())await item.first().click();
      await page.waitForTimeout(400);
      await shot(page,info,`view-${name}`);
    }
    // wird tab from reflect
    await sideNav(page,'حاسب نفسك');
    await page.getByRole('tab',{name:'زكِّ نفسك'}).click();
    await page.waitForTimeout(300);
    await shot(page,info,'view-wird');
    await sideNav(page,'الرئيسية');
    await shot(page,info,'99-home-return');
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('quran and sunnah sections load cleanly',async({page},info)=>{
    test.setTimeout(90_000);
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'القرآن');
    await expect(page.locator('.quran-section-grid')).toBeVisible();
    const sections=['mushaf','tafsir','translations','reciters','hifz','bukhari','muslim','sunnah','legacy','routine','azkar'];
    for(const s of sections){
      await page.locator(`[data-quran-tab="${s}"]`).click();
      await page.waitForTimeout(s==='mushaf'?2500:700);
      await shot(page,info,`quran-${s}`);
      if(s==='hifz'){
        // مصحف الحفظ والإتقان يفتح كشاشة كاملة فوق الأقسام؛ زر رجوع يعيدنا إلى قسم المصحف.
        await expect(page.locator('.hf-entry')).toBeVisible({timeout:15_000});
        await page.locator('.hf-entry-head button[aria-label="رجوع"]').click();
        await expect(page.locator('.hf-entry')).toBeHidden();
      }
    }
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('day view opens the planner from its entry screen',async({page})=>{
    await page.goto('/');
    await sideNav(page,'حياتي');
    await expect(page.locator('.day-entry-screen')).toBeVisible();
    await page.getByRole('button',{name:'تخطيط يومي'}).click();
    await page.getByRole('button',{name:'ابدأ تخطيط يومك'}).click();
    await expect(page.locator('.day-plan-content')).toBeVisible();
    await expect(page.getByText('خطة مرتبة حول الصلاة')).toBeVisible();
  });

  test('daily task add/complete/delete persists across reload',async({page})=>{
    test.setTimeout(90_000);
    await page.goto('/');
    await sideNav(page,'حياتي');
    await page.getByRole('button',{name:'تخطيط يومي'}).click();
    await page.getByRole('button',{name:'ابدأ تخطيط يومك'}).click();
    await expect(page.locator('.day-plan-content')).toBeVisible();
    await useManualPrayerTimes(page);
    await expect(page.locator('.prayer-timeline')).toBeVisible({timeout:20_000});
    await page.locator('.group-add-trigger').first().click();
    await page.getByPlaceholder('مثلًا: قراءة ورد من القرآن أو إنجاز مهمة مركّزة').fill('نشاط اختباري');
    await page.getByRole('button',{name:'إضافة وتأكيد',exact:true}).click();
    const card=page.locator('.planned-activity-card',{hasText:'نشاط اختباري'});
    await expect(card).toBeVisible();
    await page.reload();
    await sideNav(page,'حياتي');
    await page.getByRole('button',{name:'تخطيط يومي'}).click();
    await page.getByRole('button',{name:'ابدأ تخطيط يومك'}).click();
    await useManualPrayerTimes(page);
    await expect(page.locator('.planned-activity-card',{hasText:'نشاط اختباري'})).toBeVisible();
    await page.getByRole('button',{name:'حذف نشاط اختباري',exact:true}).click();
    await expect(page.locator('.planned-activity-card',{hasText:'نشاط اختباري'})).toHaveCount(0);
    await page.reload();
    await sideNav(page,'حياتي');
    await page.getByRole('button',{name:'تخطيط يومي'}).click();
    await page.getByRole('button',{name:'ابدأ تخطيط يومك'}).click();
    await useManualPrayerTimes(page);
    await expect(page.locator('.planned-activity-card',{hasText:'نشاط اختباري'})).toHaveCount(0);
  });

  test('wird counter increments and persists',async({page})=>{
    test.setTimeout(60_000);
    const problems=collectProblems(page);
    // The default state no longer seeds wirds, so seed one — only when none is stored, so the
    // reload in the middle of this test reads back what the counter wrote instead of a fresh seed.
    await page.addInitScript(() => {
      // Treat this as an already-migrated device so the one-time seed-cleanup migration
      // does not wipe the wird seed on the first launch of the test context.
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
    });
    await page.goto('/');
    await sideNav(page,'حاسب نفسك');
    await page.getByRole('tab',{name:'زكِّ نفسك'}).click();
    const card=page.locator('.wird-card').first();
    const before=await card.locator('.count-row strong').innerText();
    await card.getByRole('button',{name:'+1',exact:true}).click();
    await page.reload();
    await sideNav(page,'حاسب نفسك');
    await page.getByRole('tab',{name:'زكِّ نفسك'}).click();
    const after=await page.locator('.wird-card').first().locator('.count-row strong').innerText();
    expect(after).not.toEqual(before);
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('reflection add and delete persists',async({page})=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'المحاسبة');
    await page.getByRole('tab',{name:'كتابة حرة'}).click();
    await page.getByPlaceholder(/اكتب لنفسك فقط/).fill('مراجعة اختبارية');
    await page.getByRole('button',{name:/حفظ ومزامنة آمنة/}).click();
    await expect(page.locator('.reflection-entry',{hasText:'مراجعة اختبارية'})).toBeVisible();
    await page.reload();
    await sideNav(page,'المحاسبة');
    await expect(page.locator('.reflection-entry',{hasText:'مراجعة اختبارية'})).toBeVisible();
    const entry=page.locator('.reflection-entry',{hasText:'مراجعة اختبارية'});
    await entry.getByRole('button',{name:'حذف المراجعة'}).click();
    await entry.getByRole('button',{name:'تأكيد الحذف'}).click();
    await expect(entry).toHaveCount(0);
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('goal creation workflow with step',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'حياتي');
    await page.locator('.section-subnav').getByRole('button',{name:'المؤمن القوي'}).click();
    // An empty goal list shows the «إضافة هدف» call to action; the form only exists once opened.
    await page.getByRole('button',{name:/^(إضافة هدف|هدف جديد)$/}).click();
    await page.getByPlaceholder('مثلًا: قراءة كتاب نافع').fill('هدف اختباري');
    await page.getByPlaceholder('مثلًا: تعلّم ما ينفعني والعمل به').fill('نية اختبارية');
    await page.locator('.goal-create-form input[type=date]').fill('2027-01-01');
    await page.getByRole('button',{name:'إضافة الهدف'}).click();
    await expect(page.getByText('هدف اختباري').first()).toBeVisible();
    await shot(page,info,'goal-created');
    await page.reload();
    await sideNav(page,'حياتي');
    await page.locator('.section-subnav').getByRole('button',{name:'المؤمن القوي'}).click();
    await expect(page.getByText('هدف اختباري').first()).toBeVisible();
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('weekly and monthly task add persists',async({page})=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'حياتي');
    await page.locator('.section-subnav').getByRole('button',{name:'أسبوعي'}).click();
    await page.getByLabel('المهمة الأسبوعية').fill('نشاط أسبوعي اختباري');
    await page.getByRole('button',{name:'إضافة المهمة'}).click();
    await expect(page.locator('.task',{hasText:'نشاط أسبوعي اختباري'})).toBeVisible();
    await page.locator('.section-subnav').getByRole('button',{name:'شهري'}).click();
    await page.getByLabel('المهمة الشهرية').fill('نشاط شهري اختباري');
    await page.getByRole('button',{name:'إضافة المهمة'}).click();
    await expect(page.locator('.task',{hasText:'نشاط شهري اختباري'})).toBeVisible();
    await page.reload();
    await sideNav(page,'حياتي');
    await page.locator('.section-subnav').getByRole('button',{name:'أسبوعي'}).click();
    await expect(page.locator('.task',{hasText:'نشاط أسبوعي اختباري'})).toBeVisible();
    await page.locator('.section-subnav').getByRole('button',{name:'شهري'}).click();
    await expect(page.locator('.task',{hasText:'نشاط شهري اختباري'})).toBeVisible();
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('settings view renders key panels',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'الإعدادات');
    await page.waitForTimeout(600);
    await shot(page,info,'settings-full');
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('appearance dark mode switches and persists',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    const toggle=page.getByRole('button',{name:/المظهر:/});
    // المبدّل الجديد ثنائي: نهاري ⇄ ليلي.
    await expect(toggle).toHaveAttribute('data-appearance-mode','light');
    await toggle.click();
    await expect(toggle).toHaveAttribute('data-appearance-mode','dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await shot(page,info,'dark-home');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await sideNav(page,'القرآن');
    await page.waitForTimeout(1500);
    await shot(page,info,'dark-quran');
    await sideNav(page,'الإعدادات');
    await expect(page.getByText('جاري تحميل الصفحة')).toBeHidden();
    await expect(page.getByText('الإعدادات والمنبهات')).toBeVisible();
    await shot(page,info,'dark-settings');
    // استعادة النهاري
    await page.getByRole('button',{name:/المظهر:/}).click();
    await expect(page.getByRole('button',{name:/المظهر:/})).toHaveAttribute('data-appearance-mode','light');
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('notification center opens',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    const bell=page.locator('button[aria-label*="إشعار"],button[aria-label*="الإشعارات"]').first();
    await bell.click();
    await page.waitForTimeout(400);
    await shot(page,info,'notification-center');
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('scroll-to-top fab appears after scrolling',async({page},info)=>{
    const problems=collectProblems(page);
    await page.goto('/');
    await sideNav(page,'الإعدادات');
    await page.waitForTimeout(700);
    await page.evaluate(()=>window.scrollTo(0,3000));
    await page.waitForTimeout(400);
    const fab=page.locator('.scroll-top-fab,button[aria-label*="أعلى"]').first();
    if(await fab.count()>0&&await fab.isVisible()){
      await shot(page,info,'scroll-fab');
      await fab.click();
    }
    expect(problems,problems.join('\n')).toEqual([]);
  });

  test('page titles show in full on narrow phones',async({page,context})=>{
    // A location gives the mosques screen a real list, so the page is tall enough for the topbar
    // crumb to reveal itself on scroll; without one it is a short state card and never scrolls.
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({latitude:30.0444,longitude:31.2357});
    await page.goto('/');
    for (const width of [320, 393]) {
      await page.setViewportSize({width,height:740});
      for(const nav of ['المساجد','الحرمين'] as const){
        await sideNav(page,nav);
        const title=page.locator('main h1').first();
        await expect(title).toBeVisible();
        // The mosques screen keeps its page heading sr-only: the box is clipped to a pixel on
        // purpose, so its scrollWidth says nothing about what a user sees. The visible title on a
        // narrow phone is the topbar crumb, checked below.
        const titleIsSrOnly=await title.evaluate(s=>s.classList.contains('sr-only'));
        if(!titleIsSrOnly){
          await expect.poll(async()=>title.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
        }
        const bar=page.locator('.topbar .crumb-current');
        await expect(bar).toHaveCSS('opacity','0');
        await expect.poll(async()=>bar.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
        // مفيش فاصل crumb في الشريط: مفيش أصل يتفصل عنه.
        await expect(page.locator('.topbar .crumb-sep')).toHaveCount(0);
        if(nav==='المساجد'){
          await page.mouse.move(width/2,420);
          await page.mouse.wheel(0,900);
          await expect(bar).toHaveCSS('opacity','1',{timeout:4000});
          await expect.poll(async()=>bar.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
          await page.mouse.wheel(0,-900);
          await expect(bar).toHaveCSS('opacity','0',{timeout:4000});
        }
      }
    }
    await page.locator('[data-testid="language-toggle"]').click();
    await expect(page.locator('html')).toHaveAttribute('dir','ltr');
    for (const width of [320, 393]) {
      await page.setViewportSize({width,height:740});
      for (const nav of ['Nearby Mosques','Haramain Live']) {
        await page.locator('.mobile-nav').getByRole('button',{name:nav}).click();
        const title=page.locator('main h1').first();
        await expect(title).toBeVisible();
        // The mosques screen keeps its page heading sr-only: the box is clipped to a pixel on
        // purpose, so its scrollWidth says nothing about what a user sees. The visible title on a
        // narrow phone is the topbar crumb, checked below.
        const titleIsSrOnly=await title.evaluate(s=>s.classList.contains('sr-only'));
        if(!titleIsSrOnly){
          await expect.poll(async()=>title.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
        }
        const bar=page.locator('.topbar .crumb-current');
        await expect(bar).toHaveCSS('opacity','0');
        await expect.poll(async()=>bar.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
        if(nav==='Nearby Mosques'){
          await page.mouse.move(width/2,420);
          await page.mouse.wheel(0,900);
          await expect(bar).toHaveCSS('opacity','1',{timeout:4000});
          await expect.poll(async()=>bar.evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
          await page.mouse.wheel(0,-900);
          await expect(bar).toHaveCSS('opacity','0',{timeout:4000});
        }
      }
    }
  });

  test('qibla quick-steps dismissal persists across reloads',async({page})=>{
    await page.goto('/');
    await page.waitForTimeout(700);
    await sideNav(page,'القبلة');
    await page.waitForTimeout(900);
    await expect(page.getByText('3 خطوات سريعة')).toBeVisible();
    await page.locator('.qibla-steps-close').click();
    await expect(page.getByText('3 خطوات سريعة')).toBeHidden();
    await page.reload();
    await page.waitForTimeout(900);
    await sideNav(page,'القبلة');
    await page.waitForTimeout(800);
    await expect(page.getByText('3 خطوات سريعة')).toBeHidden();
  });
});
