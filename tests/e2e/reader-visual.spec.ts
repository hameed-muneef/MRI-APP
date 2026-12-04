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
   return {backgroundColors,color:text.color};
  });
  expect(colors.backgroundColors.length).toBeGreaterThan(0);
  for(const background of colors.backgroundColors)expect(contrastRatio(colors.color,background)).toBeGreaterThanOrEqual(4.5);
  await paper.screenshot({path:`test-results/reader-${theme}.png`});
 });
}
