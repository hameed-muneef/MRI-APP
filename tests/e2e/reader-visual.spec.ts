import {test,expect} from '@playwright/test';

function contrastRatio(foreground:string,background:string){
 const linear=(value:number)=>{const channel=value/255;return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4};
 const luminance=(value:string)=>{
  const [r,g,b]=(value.match(/[\d.]+/g)??[]).slice(0,3).map(Number);
  return 0.2126*linear(r)+0.7152*linear(g)+0.0722*linear(b);
 };
 const a=luminance(foreground),b=luminance(background);
 return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}

function blendBackground(foreground:string,background:string){
 const channels=(color:string)=>color.match(/[\d.]+/g)?.map(Number)??[];
 const [r,g,b,alpha=1]=channels(foreground),[underR,underG,underB]=channels(background);
 return `rgb(${Math.round(r*alpha+underR*(1-alpha))}, ${Math.round(g*alpha+underG*(1-alpha))}, ${Math.round(b*alpha+underB*(1-alpha))})`;
}

for(const theme of ['light','dark'] as const){
 test(`reader renders a readable palette in ${theme} theme`,async({page})=>{
  await page.addInitScript(mode=>localStorage.setItem('rabbani-theme-v1',mode),theme);
  await page.goto('/');
  await page.locator('.mobile-nav button').filter({hasText:'القرآن'}).click();
  await page.locator('.quran-section-grid button[data-quran-tab="mushaf"]').click();
  const paper=page.locator('.mf-page').first();
  await expect(paper).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
  // Test the paper contract directly, without machine-specific screenshot baselines.
  const colors=await paper.evaluate(el=>{
   const page=getComputedStyle(el),text=getComputedStyle(el.querySelector('.mf-page-text')!);
   const backgroundColors=page.backgroundImage==='none'
    ?[page.backgroundColor]
    :(page.backgroundImage.match(/rgb\([^)]*\)/g)??[]);
   return {backgroundColors,color:text.color,borderColor:page.borderTopColor};
  });
  expect(colors.backgroundColors.length).toBeGreaterThan(0);
  for(const background of colors.backgroundColors)expect(contrastRatio(colors.color,background)).toBeGreaterThanOrEqual(4.5);
  if(theme==='dark'){
   expect(colors.backgroundColors).toContain('rgb(42, 55, 62)');
   expect(colors.borderColor).toBe('rgb(71, 96, 108)');
  }
  const sectionCards=await page.locator('.quran-section-grid button[data-quran-tab]').evaluateAll(elements=>elements.map(el=>{
   const card=getComputedStyle(el),label=getComputedStyle(el.querySelector('strong')!);
   return {label:el.getAttribute('data-quran-tab'),background:card.backgroundColor,color:label.color};
  }));
  for(const card of sectionCards){
   expect(contrastRatio(card.color,card.background),`${theme} section ${card.label}`).toBeGreaterThanOrEqual(4.5);
  }

  const searchSheet=page.getByRole('dialog',{name:'البحث والانتقال'});
  await page.locator('.mf-tabbar').getByRole('button',{name:'بحث'}).click();
  await expect(searchSheet).toBeVisible();
  const searchInput=searchSheet.locator('.mf-search input');
  const inputColors=await searchInput.evaluate(el=>{
   const input=getComputedStyle(el),placeholder=getComputedStyle(el,'::placeholder');
   return {background:input.backgroundColor,color:input.color,placeholder:placeholder.color};
  });
  if(theme==='dark'){
   expect(inputColors.background).toBe('rgb(32, 53, 47)');
  }
  expect(contrastRatio(inputColors.color,inputColors.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(inputColors.placeholder,inputColors.background)).toBeGreaterThanOrEqual(4.5);
  await searchInput.fill('الحمد لله');
  const result=searchSheet.locator('.mf-search li button').first();
  await expect(result).toBeVisible();
  const resultColors=await result.evaluate(el=>{
   const row=getComputedStyle(el.closest('li')!),title=getComputedStyle(el.querySelector('strong')!),text=getComputedStyle(el.querySelector('span')!);
   const sheet=getComputedStyle(el.closest('.mf-search-sheet')!);
   return {background:row.backgroundColor,sheetBackground:sheet.backgroundColor,title:title.color,text:text.color};
  });
  const resultBackground=blendBackground(resultColors.background,resultColors.sheetBackground);
  if(theme==='dark'){
   expect(resultColors.sheetBackground).toBe('rgb(24, 40, 35)');
   expect(resultBackground).toBe('rgb(32, 53, 47)');
  }
  expect(contrastRatio(resultColors.title,resultBackground)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(resultColors.text,resultBackground)).toBeGreaterThanOrEqual(4.5);
  const tabColors=await searchSheet.getByRole('tab').evaluateAll(tabs=>tabs.map(tab=>{
   const style=getComputedStyle(tab),sheet=getComputedStyle(tab.closest('.mf-search-sheet')!);
   return {label:tab.textContent,color:style.color,background:style.backgroundColor,sheetBackground:sheet.backgroundColor};
  }));
  for(const tab of tabColors){
   expect(contrastRatio(tab.color,blendBackground(tab.background,tab.sheetBackground)),`${theme} search tab ${tab.label}`).toBeGreaterThanOrEqual(4.5);
  }
  await searchSheet.getByRole('button',{name:'إغلاق'}).click();
  await paper.screenshot({path:`test-results/reader-${theme}.png`});
 });
}
