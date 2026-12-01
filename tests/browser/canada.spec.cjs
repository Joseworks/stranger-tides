const {test,expect}=require('@playwright/test');
const path=require('node:path');
test.beforeEach(async({page})=>{
 page.testErrors=[];page.on('pageerror',e=>page.testErrors.push(e.message));
 await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.testErrors).toEqual([]));
const closeNotice=async page=>{
 await expect(page.locator('#chs-notice')).toBeVisible();
 await expect(page.locator('#chs-notice')).toContainText('does not constitute an endorsement');
 await page.locator('#chs-notice').getByRole('button',{name:'Close',exact:true}).click();
};
for(const advanced of [false,true])test(`Canadian ${advanced?'advanced':'legacy'} flag pins coexist with US and UK stations`,async({page})=>{
 if(advanced)await page.addInitScript(()=>{window.useAdvancedMarkersFixture=true;});
 await page.goto('/?network=canada&station=chs-07735&units=metric&zone=station');
 await closeNotice(page);
 await expect(page.locator('#station-heading')).toHaveText('Vancouver, BC');
 await expect(page.locator('#station-code')).toHaveText('CHS 07735');
 await expect(page.locator('#display-zone option[value=station]')).toHaveText('Station local time (America/Vancouver)');
 await expect(page.locator('.latest-reading')).toContainText('CD (CHS)');
 await expect(page.getByRole('button',{name:'Vancouver, BC chs-07735',exact:true}).locator('img')).toHaveAttribute('src',/ca_marker/);
 await expect(page.locator('#noncommercial-notice')).toBeVisible();
 await page.locator('#tab-tides').click();await page.locator('#planning-products > summary').click();
 await expect(page.locator('#canadian-future-tides .highcharts-container')).toBeVisible();
 await page.locator('#toggle-filters').click();await page.locator('#station-network').selectOption('noaa');
 await expect(page.locator('#station-results button[data-station-id="9414290"]')).toHaveCount(1);
 await expect(page.locator('#chs-attribution')).toBeVisible();
 await page.locator('#station-search').fill('9414290');await page.locator('#station-results button[data-station-id="9414290"]').click();
 await expect(page.locator('#station-heading')).toHaveText('San Francisco, CA');
 await expect(page.locator('#chs-attribution')).toBeHidden();
 const us=page.getByRole('button',{name:'San Francisco, CA 9414290',exact:true});
 if(advanced)await expect(us).not.toHaveClass(/country-pin/);
 else await expect(us.locator('img')).toHaveAttribute('src',/orange_marker|purple_marker/);
});
test('Canadian extra series load only on request and retain source units and QC gaps',async({page})=>{
 let products=0;page.on('request',r=>{if(r.url().includes('/product?'))products++;});
 await page.goto('/?network=canada&station=chs-15520&units=metric');await closeNotice(page);
 await expect(page.locator('#station-heading')).toHaveText('Montréal Jetée #1, QC');
 await page.locator('#tab-weather').click();expect(products).toBe(0);
 await page.locator('#canadian-product-select').selectOption('wt1');
 await page.locator('#canadian-product-load').click();
 await expect(page.locator('#canadian-product-chart .highcharts-container')).toBeVisible();
 await expect(page.locator('#canadian-product-status')).toContainText('Loaded 3');
 await page.locator('#canadian-products details > summary').click();
 await expect(page.locator('#canadian-product-rows')).toContainText('Missing');
 expect(products).toBe(1);
});
test('Canadian history has accurate hourly labels, QC and CSV source identity',async({page})=>{
 await page.goto('/?network=canada&station=chs-07735&units=metric');await closeNotice(page);
 await page.locator('#tab-history').click();
 const today=new Date(),yesterday=new Date(today-86400000);
 await page.locator('#history-start').fill(yesterday.toISOString().slice(0,10));
 await page.locator('#history-end').fill(today.toISOString().slice(0,10));
 await page.locator('#history-resolution').selectOption('hourly');
 await expect(page.locator('#history-resolution option[value=hourly]')).toHaveText('Hourly (up to 31 days)');
 await page.locator('#history-form button[type=submit]').click();
 await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
 await expect(page.locator('#history-chart .highcharts-title')).toHaveText('Hourly water level (CHS)');
 await page.locator('#history-table > summary').click();
 await expect(page.locator('#history-rows')).toContainText('Source QC passed');
 const download=page.waitForEvent('download');await page.locator('#history-export').click();
 expect((await download).suggestedFilename()).toContain('chs-07735');
});
test('Canadian licence notice and footer fit a narrow French phone',async({page},info)=>{
 await page.setViewportSize({width:320,height:568});await page.goto('/?network=canada&locale=fr');
 const dialog=page.locator('#chs-notice');await expect(dialog).toBeVisible();
 const box=await dialog.boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(568);
 await dialog.locator('button').click();
 await expect(page.locator('#noncommercial-notice')).toContainText('gratuite et non commerciale');
 await expect(page.locator('#chs-attribution')).toBeInViewport();
 await page.locator('#toggle-list').click();
 await page.locator('#station-search').fill('07735');await page.locator('#station-results button[data-station-id="chs-07735"]').click();
 await page.locator('#expand-station').click();
 const panel=await page.locator('#station-panel').boundingBox();expect(panel.y+panel.height).toBeLessThanOrEqual(568);
 await page.locator('#open-chs-notice').click();await expect(dialog).toBeVisible();await dialog.locator('button').click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('canada-french-phone.png')});
});

test('Canadian charts render upstream names and units as literal text',async({page})=>{
 const title='<a href="https://attacker.example/">Service notice</a>';
 const units='<a href="https://attacker.example/">m</a>';
 await page.route('**/stations.json?network=canada',async route=>{
  const response=await route.fetch();const payload=await response.json();
  payload.stations.find(station=>station.station_id==='chs-15520').station_name=title;
  await route.fulfill({response,json:payload});
 });
 await page.route('**/stations/chs-15520/product?*',async route=>{
  const response=await route.fetch();const payload=await response.json();
  await route.fulfill({response,json:{...payload,title,units}});
 });
 await page.goto('/?network=canada&station=chs-15520&units=metric');await closeNotice(page);
 await page.locator('#tab-tides').click();
 await expect.poll(async()=> (await page.locator('#graph-partial .highcharts-title').textContent()).replace(/[\s\u200b]/g,''))
  .toBe(`${title}, QC`.replace(/\s/g,''));
 await expect(page.locator('#graph-partial a')).toHaveCount(0);
 await page.locator('#tab-weather').click();await page.locator('#canadian-product-select').selectOption('wt1');
 await page.locator('#canadian-product-load').click();
 const chart=page.locator('#canadian-product-chart');
 await expect.poll(async()=> (await chart.locator('.highcharts-title').textContent()).replace(/[\s\u200b]/g,''))
  .toBe(title.replace(/\s/g,''));
 // SVG line wrapping may replace a space with a zero-width break.
 await expect.poll(async()=> (await chart.locator('.highcharts-axis-title').textContent()).replace(/[\s\u200b]/g,''))
  .toBe(units.replace(/\s/g,''));
 await page.evaluate(()=>{
  const chart=Highcharts.charts.find(chart=>chart?.renderTo.id==='canadian-product-chart');
  chart.tooltip.refresh(chart.series[0].points.find(point=>point.y!==null));
 });
 await expect.poll(async()=> (await chart.locator('.highcharts-tooltip').textContent()).replace(/[\s\u200b]/g,''))
  .toContain(title.replace(/\s/g,''));
 await expect(chart.locator('a')).toHaveCount(0);
});
