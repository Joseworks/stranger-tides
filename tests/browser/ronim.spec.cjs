const {test,expect}=require('@playwright/test');
const path=require('node:path'),fs=require('node:fs/promises');
test.beforeEach(async({page})=>{
 page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
 await page.addInitScript(()=>sessionStorage.setItem('chs-notice-2023-08-14','seen'));
 await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.errors).toEqual([]));
for(const advanced of [false,true])test(`RONIM ${advanced?'advanced':'legacy'} pins open observed tides without unsupported products or page reloads`,async({page})=>{
 if(advanced)await page.addInitScript(()=>{window.useAdvancedMarkersFixture=true;});
 let unsupported=0;page.on('request',r=>{if(/\/stations\/ronim-.*\/(context|nearby|photo|product)\b/.test(r.url()))unsupported++;});
 await page.goto('/?station=ronim-3&units=metric&zone=station');
 await expect(page.locator('#station-heading')).toHaveText('Brest, FR');
 await expect(page.locator('#station-network')).toHaveValue('france');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await expect(page.locator('#tab-tides')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('.latest-reading')).toContainText('ZH (SHOM)');
 await expect(page.locator('.latest-reading')).toContainText('Preliminary');
 await expect(page.locator('#ronim-products-note')).toContainText('not water depth');
 for(const id of ['tab-weather','planning-control','planning-products','station-photo','forecast-products'])await expect(page.locator('#'+id)).toBeHidden();
 const marker=page.getByRole('button',{name:'Brest, FR ronim-3',exact:true});
 await expect(marker.locator('img')).toHaveAttribute('src',/fr_marker/);
 await expect(page.locator('#display-zone option[value=station]')).toContainText('Europe/Paris');
 const origin=await page.evaluate(()=>performance.timeOrigin),scroll=await page.evaluate(()=>scrollY);
 await page.locator('#history-hours').selectOption('24');
 await expect(page.locator('#graph-partial')).toContainText('Past 24 hours');
 await page.locator('#display-options > summary').click();
 await page.locator('#height-units').selectOption('english');
 await expect(page.locator('.latest-reading')).toContainText('1.00 ft');
 expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);expect(await page.evaluate(()=>scrollY)).toBe(scroll);
 expect(unsupported).toBe(0);
});
test('RONIM fixed dates use real source resolutions and CSV carries datum, provenance and quality',async({page})=>{
 await page.goto('/?network=france&station=ronim-3&units=metric&tab=history&begin_date=2020-10-01&end_date=2020-10-01&resolution=hourly');
 await expect(page.locator('#history-chart .highcharts-container')).toBeVisible();
 await expect(page.locator('#history-resolution')).toHaveValue('hourly');
 await expect(page.locator('#history-help')).toContainText('published SHOM hourly product');
 await expect(page.locator('#history-resolution option[value=monthly]')).toBeDisabled();
 await expect(page.locator('#history-resolution option[value=ten_minute]')).toBeEnabled();
 await expect(page.locator('#history-chart')).toContainText('Hourly water level (SHOM)');
 await expect(page.locator('#history-chart .highcharts-legend-item')).toHaveCount(1);
 await expect(page.locator('#history-chart .highcharts-legend-item')).toHaveText('Hourly water level (SHOM)');
 await expect(page.locator('#history-chart')).not.toContainText('Tide prediction');
 const download=page.waitForEvent('download');await page.locator('#history-export').click();
 const csv=await fs.readFile(await(await download).path(),'utf8');
 expect(csv).toContain('"licence_url","attribution_notice"');expect(csv).toContain('ZH (SHOM)');
 expect(csv).toContain('REFMAR / RONIM — Shom');expect(csv).toContain('SHOM source 4: Validated hourly');
 expect(csv).toContain('SHOM source 5: Raw hourly');expect(csv).toContain('2020-10-01T23:00:00Z');
 expect(csv).not.toContain('2020-10-02T00:00:00Z');
});
test('French station messages, credits and controls fit narrow phones through desktops in all languages',async({page})=>{
 for(const [locale,width,height,label]of [['en',320,720,'France'],['de',390,844,'Frankreich'],['fr',768,1024,'France'],['en',1280,800,'France'],['es',1440,900,'Francia']]){
  await page.setViewportSize({width,height});await page.goto(`/?network=france&station=ronim-3&locale=${locale}`);
  await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  await expect(page.locator('#station-network option[value=france]')).toContainText(label);
  if(locale!=='en')await expect(page.locator('#ronim-products-note')).not.toContainText('SHOM measured sea levels');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if(width===320||width===1280)await page.screenshot({path:test.info().outputPath(`ronim-${width}.jpg`),type:'jpeg'});
  await page.locator('#open-site-notice').click();
  await expect(page.locator('#site-notice #ronim-attribution')).toBeVisible();
  await expect(page.locator('#ronim-attribution a[href="https://www.data.gouv.fr/datasets/licence-ouverte-2-0"]')).toBeVisible();
  await page.locator('#site-notice .notice-heading button').click();
 }
});
test('switching from calculated tides to France restores the observation layer without hiding other networks',async({page})=>{
 await page.goto('/?network=ticon');await page.locator('#toggle-filters').click();
 await page.locator('#station-network').selectOption('france');
 await expect(page.locator('#station-layer')).toHaveValue('waterlevels');
 await page.locator('#station-search').fill('Brest');
 await expect(page.locator('#station-results button[data-station-id="ronim-3"]')).toBeVisible();
 await page.locator('#station-results button[data-station-id="ronim-3"]').click();
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await page.locator('#toggle-filters').click();await page.locator('#station-network').selectOption('all');
 await page.locator('#station-search').fill('San Francisco');
 await expect(page.locator('#station-results button[data-station-id="9414290"]')).toBeVisible();
});
