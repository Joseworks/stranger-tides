const {test,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs/promises');
const station='ticon-c97784dbcf1c17ff';
test.beforeEach(async({page})=>{
 page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
 await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.errors).toEqual([]));
for(const advanced of [false,true])test(`TICON ${advanced?'advanced':'legacy'} calculated tides open directly with distinct pins`,async({page})=>{
 if(advanced)await page.addInitScript(()=>{window.useAdvancedMarkersFixture=true;});
 let optional=0;page.on('request',r=>{if(/\/stations\/ticon-.*\/(context|nearby|photo|product)\b/.test(r.url()))optional++;});
 await page.goto(`/?network=ticon&station=${station}&units=metric&zone=station`);
 await expect(page.locator('#tab-tides')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await expect(page.locator('.latest-reading')).toContainText('Calculated');
 await expect(page.locator('#ticon-products-note')).toContainText('not chart datum');
 await expect(page.locator('#report-status')).toContainText('No live measurements');
 await expect(page.locator('#tab-weather')).toBeHidden();
 await expect(page.locator('#display-zone option[value=station]')).toBeDisabled();
 const marker=page.getByRole('button',{name:`Newlyn, GBR ${station}`,exact:true});
 if(advanced)await expect(marker).toHaveClass(/ticon-pin/);
 else await expect(marker.locator('img')).toHaveAttribute('src',/ticon_marker/);
 await page.locator('#planning-products > summary').click();
 await expect(page.locator('#future-tides .highcharts-container')).toBeVisible();
 await expect(page.locator('#tide-difference')).toHaveCount(0);
 await expect(page.locator('#ticon-attribution')).toContainText('CC BY 4.0');
 expect(optional).toBe(0);
});
test('TICON selection shows predictions, preserves scroll, and does not reload the page on range changes',async({page})=>{
 await page.goto('/');
 await page.locator('#toggle-filters').click();await page.locator('#station-network').selectOption('ticon');
 await expect(page.locator('#station-layer')).toHaveValue('tidepredictions');
 await page.locator('#station-search').fill('Newlyn');await page.locator(`#station-results button[data-station-id="${station}"]`).click();
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 const reloads=[];page.on('domcontentloaded',()=>reloads.push(true));
 const origin=await page.evaluate(()=>performance.timeOrigin);
 const top=await page.evaluate(()=>scrollY);
 await page.locator('#history-hours').selectOption('24');
 await expect(page.locator('#report-status')).toContainText('predictions loaded');
 expect(await page.evaluate(()=>scrollY)).toBe(top);expect(reloads).toEqual([]);expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
});
test('TICON history CSV retains calculated identity, mean reference and source licence',async({page})=>{
 await page.goto(`/?network=ticon&station=${station}&tab=history&begin_date=2026-12-01&end_date=2026-12-01&resolution=hourly&units=metric`);
 await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
 await expect(page.locator('#history-chart .highcharts-container')).toBeVisible();
 await expect(page.locator('#history-chart .highcharts-legend-item')).toHaveCount(1);
 await expect(page.locator('#history-chart .highcharts-legend-item')).toContainText('Calculated tide prediction');
 await expect(page.locator('#history-help')).toContainText('not historical observations');
 await expect(page.locator('#history-resolution option[value=monthly]')).toBeDisabled();
 const download=page.waitForEvent('download');await page.locator('#history-export').click();
 const csv=await fs.readFile(await(await download).path(),'utf8');
 expect(csv).toContain('licence_url');expect(csv).toContain('CC BY 4.0');expect(csv).toContain('TICON record mean');
 expect(csv).toContain('calculated');expect(csv).not.toContain('observed_minus_predicted');
});
for(const [locale,label]of [['es','Mareas calculadas'],['fr','Marées calculées'],['de','berechnete']])test(`TICON source explanation is translated in ${locale}`,async({page})=>{
 await page.goto(`/?network=ticon&station=${station}&locale=${locale}&units=metric`);
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await expect(page.locator('#station-network option[value=ticon]')).toContainText(label);
 await expect(page.locator('#ticon-products-note')).not.toContainText('Calculated astronomical tides');
});
for(const width of [320,1280])test(`TICON preview fits ${width}px without horizontal clipping`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto(`/?network=ticon&station=${station}&units=metric&locale=en`);
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await page.screenshot({path:path.join(__dirname,`../../../../outputs/ticon-preview-${width}.png`),fullPage:true});
});
