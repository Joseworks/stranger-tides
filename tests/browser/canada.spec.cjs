const {attributionVisible}=require('./navigation.cjs');
const {test,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs/promises');
test.beforeEach(async({page})=>{
 page.testErrors=[];page.on('pageerror',e=>page.testErrors.push(e.message));
 await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.testErrors).toEqual([]));
test('Canadian search matches accent-free pasted station names and province codes',async({page})=>{
 await page.goto('/?network=canada');
 await page.locator('#chs-notice').getByRole('button',{name:'Close',exact:true}).click();
 await page.locator('#station-search').fill('Montreal Jetee #1, QC');
 await expect(page.locator('#station-results button[data-station-id="chs-15520"]')).toBeVisible();
 await page.locator('#station-search').fill('Montreal, BC');
 await expect(page.locator('#result-count')).toHaveText('0 matching locations');
});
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
 await expect(page.locator('#tab-tides')).toHaveAttribute('aria-selected','true');
 await page.locator('#planning-products > summary').click();
 await expect(page.locator('#canadian-future-tides .highcharts-container')).toBeVisible();
 await page.locator('#toggle-filters').click();await page.locator('#station-network').selectOption('noaa');
 await expect(page.locator('#station-results button[data-station-id="9414290"]')).toHaveCount(1);
 await attributionVisible(page,'chs-attribution');
 await page.locator('#station-search').fill('9414290');await page.locator('#station-results button[data-station-id="9414290"]').click();
 await expect(page.locator('#station-heading')).toHaveText('San Francisco, CA');
 await expect(page.locator('#chs-attribution')).toBeHidden();
 const us=page.getByRole('button',{name:'San Francisco, CA 9414290',exact:true});
 if(advanced)await expect(us).not.toHaveClass(/country-pin/);
 else await expect(us.locator('img')).toHaveAttribute('src',/orange_marker|purple_marker/);
});
test('Canadian products load a default on opening and reload when the selection changes',async({page})=>{
 let products=0;page.on('request',r=>{if(r.url().includes('/product?'))products++;});
 await page.goto('/?network=canada&station=chs-15520&units=metric');await closeNotice(page);
 await expect(page.locator('#station-heading')).toHaveText('Montréal Jetée #1, QC');
 expect(products).toBe(0);await page.locator('#tab-weather').click();
 await expect(page.locator('#canadian-product-select')).toHaveValue('wt1');
 await expect(page.getByRole('button',{name:'Load selected product'})).toHaveCount(0);
 await expect(page.locator('#canadian-product-chart .highcharts-container')).toBeVisible();
 await expect(page.locator('#canadian-product-status')).toContainText('Loaded 3');
 await page.locator('#canadian-products details > summary').click();
 await expect(page.locator('#canadian-product-rows')).toContainText('Missing');
 expect(products).toBe(1);
 await page.locator('#canadian-product-select').selectOption('wlf-spine');
 await expect(page.locator('#canadian-product-chart .highcharts-title')).toContainText('SPINE');
 expect(products).toBe(2);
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
 const file=await download;expect(file.suggestedFilename()).toContain('chs-07735');
 const csv=await fs.readFile(await file.path(),'utf8');
 expect(csv).toContain('"source_name","source_url","licence_url","attribution_notice"');
 expect(csv).toContain('https://tides.gc.ca/en/licence-agreement');
 const paragraphs=await page.locator('#chs-source-notice p').allTextContents();
 for(const paragraph of paragraphs)expect(csv).toContain(paragraph.trim());
 expect(paragraphs).toHaveLength(4);
});
test('Canadian first-use attribution waits for an open general disclaimer to close',async({page})=>{
 let release;const barrier=new Promise(resolve=>{release=resolve;});
 await page.route('**/stations.json?*',async route=>{await barrier;await route.continue();});
 await page.goto('/?network=canada');await page.locator('#open-site-notice').click();
 await expect(page.locator('#site-notice')).toBeVisible();release();
 await expect(page.locator('#station-results button[data-station-id="chs-07735"]')).toHaveCount(1);
 await expect(page.locator('#chs-notice')).not.toBeVisible();
 await page.locator('#site-notice').getByRole('button',{name:'Close',exact:true}).click();
 await expect(page.locator('#site-notice')).not.toBeVisible();await closeNotice(page);
 await page.locator('#open-site-notice').click();await page.keyboard.press('Escape');
 await expect(page.locator('dialog[open]')).toHaveCount(0);
});
test('Canadian licence notice and footer fit a narrow French phone',async({page},info)=>{
 await page.setViewportSize({width:320,height:568});await page.goto('/?network=canada&locale=fr');
 const dialog=page.locator('#chs-notice');await expect(dialog).toBeVisible();
 const box=await dialog.boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(568);
 await dialog.locator('button').click();
 await expect(page.locator('#noncommercial-notice')).toContainText('gratuite et non commerciale');
 await attributionVisible(page,'chs-attribution');
 await page.locator('#toggle-list').click();
 await page.locator('#station-search').fill('07735');await page.locator('#station-results button[data-station-id="chs-07735"]').click();
 await page.locator('#expand-station').click();
 const panel=await page.locator('#station-panel').boundingBox();expect(panel.y+panel.height).toBeLessThanOrEqual(568);
 await page.locator('#open-site-notice').click();await page.locator('#open-chs-notice').click();await expect(dialog).toBeVisible();await expect(page.locator('#site-notice')).not.toBeVisible();await dialog.locator('button').click();await expect(page.locator('#open-site-notice')).toBeFocused();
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
 await page.locator('#tab-weather').click();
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

test('Collingwood loads its model forecast in planning without inventing tide predictions',async({page})=>{
 let products=0;page.on('request',r=>{if(r.url().includes('/product?'))products++;});
 await page.goto('/?network=canada&station=chs-11500&units=metric');await closeNotice(page);
 await expect(page.locator('#station-heading')).toHaveText('Collingwood, ON');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();expect(products).toBe(0);
 await expect(page.locator('#planning-products > summary')).toHaveText('Water-level forecast');
 await page.locator('#planning-products > summary').click();
 await expect(page.locator('#canadian-model-forecast .highcharts-container')).toBeVisible();
 await expect(page.locator('#canadian-model-forecast .highcharts-title')).toContainText('FMS');
 await expect(page.locator('#canadian-planning-note')).toContainText('does not publish astronomical tide predictions');
 await expect(page.locator('#canadian-difference')).toHaveCount(0);expect(products).toBe(1);
 await page.locator('#future-hours').selectOption('0');
 await expect(page.locator('#canadian-model-status')).toContainText('Choose a planning period');
 await expect(page.locator('#canadian-model-forecast')).toHaveCount(0);expect(products).toBe(1);
});
test('Canadian stations without extra products show an explicit empty state',async({page})=>{
 await page.route('**/stations.json?network=canada',async route=>{
  const response=await route.fetch();const payload=await response.json();
  payload.stations.find(s=>s.station_id==='chs-07735').series=payload.stations.find(s=>s.station_id==='chs-07735').series.filter(s=>['wlo','wlp'].includes(s.code));
  await route.fulfill({response,json:payload});
 });
 await page.goto('/?network=canada&station=chs-07735');await closeNotice(page);
 await page.locator('#tab-weather').click();
 await expect(page.locator('#canadian-products')).toContainText('No additional Canadian products.');
 await expect(page.locator('#canadian-product-select')).toHaveCount(0);
});

test('a delayed automatic product cannot replace a later dropdown selection',async({page})=>{
 let release,finish;const barrier=new Promise(resolve=>{release=resolve;});const finished=new Promise(resolve=>{finish=resolve;});
 await page.route('**/stations/chs-15520/product?*',async route=>{
  if(new URL(route.request().url()).searchParams.get('product')!=='wt1'){await route.continue();return;}
  await barrier;try{await route.continue();}catch{}finally{finish();}
 });
 await page.goto('/?network=canada&station=chs-15520');await closeNotice(page);
 await page.locator('#tab-weather').click();await expect(page.locator('#canadian-product-status')).toContainText('Loading');
 await page.locator('#canadian-product-select').selectOption('wlf-spine');
 await expect(page.locator('#canadian-product-select')).toHaveValue('wlf-spine');
 release();await finished;
 await expect(page.locator('#canadian-product-select')).toHaveValue('wlf-spine');
 await expect(page.locator('#canadian-product-chart .highcharts-title')).toContainText('SPINE');
});

test('the combined filter without TICON-4 waits for in-flight Canadian requests', async ({page}) => {
 await page.goto('/');
 await expect(page.locator('#result-count')).toHaveText('2 matching locations');
 const order = await page.evaluate(async () => {
  const initialFetch = window.fetch, fullOrder = [];
  let start, release;
  const firstStarted = new Promise(resolve => {start = resolve;});
  const holdFirst = new Promise(resolve => {release = resolve;});
  window.fetch = async url => {
   if (url === '/stations/chs-07735/report') {
    fullOrder.push('report started');
    start();
    await holdFirst;
    fullOrder.push('report finished');
   } else {
    fullOrder.push('catalog started');
   }
   return new Response('{}');
  };
  try {
   const report = window.StationRequests.fetch('/stations/chs-07735/report');
   await firstStarted;
   const catalog = window.StationRequests.fetch('/stations.json?network=all_without_ticon');
   release();
   await Promise.all([report, catalog]);
   return fullOrder;
  } finally {
   window.fetch = initialFetch;
  }
 });
 expect(order).toEqual(['report started', 'report finished', 'catalog started']);
});

test('Canadian history deep links serialize cold loads instead of contending for the source budget',async({page})=>{
 let active=0,overlap=false,release;const barrier=new Promise(resolve=>{release=resolve;});
 let started;const firstStarted=new Promise(resolve=>{started=resolve;});
 await page.route('**/stations/chs-07735/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(!/\/(history|report)$/.test(path)){await route.continue();return;}
  if(active){overlap=true;await route.fulfill({status:503,json:{error:'Concurrent Canadian request'}});return;}
  active++;started();await barrier;const response=await route.fetch();active--;await route.fulfill({response});
 });
 const today=new Date().toISOString().slice(0,10);
 await page.goto(`/?network=canada&station=chs-07735&tab=history&begin_date=${today}&end_date=${today}`);
 await firstStarted;await closeNotice(page);release();
 await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
 await expect(page.locator('#report-status')).toContainText('Station data loaded.');
 await expect(page.locator('#history-export')).toBeEnabled();expect(overlap).toBe(false);
});

for(const model of [false,true])test(`Canadian ${model?'model':'extra'} charts survive pending and failed refreshes with their view intact`,async({page})=>{
 await page.clock.install();let mode='initial',release,started;
 const barrier=new Promise(resolve=>{release=resolve;});const pending=new Promise(resolve=>{started=resolve;});
 const station=model?'chs-11500':'chs-15520',id=model?'canadian-model-forecast':'canadian-product-chart';
 const status=model?'#canadian-model-status':'#canadian-product-status';
 await page.route(`**/stations/${station}/product?*`,async route=>{
  if(mode==='pending'){started();await barrier;}
  if(mode==='fail'){await route.fulfill({status:503,json:{error:'Source temporarily unavailable'}});return;}
  await route.continue();
 });
 await page.goto(`/?network=canada&station=${station}`);await closeNotice(page);
 if(model)await page.locator('#planning-products > summary').click();else await page.locator('#tab-weather').click();
 await expect(page.locator(`#${id} .highcharts-container`)).toBeVisible();
 const original=await page.evaluate(id=>{
  const c=Highcharts.charts.find(c=>c?.renderTo.id===id);window.retainedCanadianChart=c;
  const axis=c.xAxis[0],{dataMin,dataMax}=axis.getExtremes();axis.update({minRange:0},false);
  axis.setExtremes(dataMin+1000,dataMax-1000,true,false);c.series[0].setVisible(false);
  return {min:axis.getExtremes().userMin,max:axis.getExtremes().userMax};
 },id);
 const view=()=>page.evaluate(id=>{
  const c=Highcharts.charts.find(c=>c?.renderTo.id===id),axis=c?.xAxis[0].getExtremes();
  return {same:c===window.retainedCanadianChart,min:axis?.userMin,max:axis?.userMax,visible:c?.series[0].visible};
 },id);
 mode='pending';await page.clock.fastForward(6*60000);await pending;
 await expect(page.locator(status)).toContainText('Updating');
 expect(await view()).toEqual({same:true,...original,visible:false});
 release();await expect(page.locator(status)).toContainText('Loaded');
 expect(await view()).toEqual({same:true,...original,visible:false});
 mode='fail';await page.clock.fastForward(6*60000);
 await expect(page.locator(status)).toContainText('Previous charts are still displayed.');
 expect(await view()).toEqual({same:true,...original,visible:false});
 mode='recover';await page.getByRole('button',{name:model?'Retry forecast':'Retry additional products',exact:true}).click();
 await expect(page.locator(status)).toContainText('Loaded');
 expect(await view()).toEqual({same:true,...original,visible:false});
});
test('forecast errors offer retry and empty forecasts show a clear message',async({page})=>{
 let mode='error';
 await page.route('**/stations/chs-11500/product?*',async route=>{
  if(mode==='error'){await route.fulfill({status:503,json:{error:'Forecast temporarily unavailable'}});return;}
  const response=await route.fetch();const payload=await response.json();
  await route.fulfill({response,json:{...payload,points:[]}});
 });
 await page.goto('/?network=canada&station=chs-11500');await closeNotice(page);
 await page.locator('#planning-products > summary').click();
 await expect(page.locator('#canadian-model-status')).toContainText('Forecast temporarily unavailable');
 mode='empty';await page.getByRole('button',{name:'Retry forecast',exact:true}).click();
 await expect(page.locator('#canadian-model-status')).toContainText('No water-level model forecast is available');
 await expect(page.locator('#canadian-model-forecast')).toHaveCount(0);
});
