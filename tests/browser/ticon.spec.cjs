const {test,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs/promises');
const station='ticon-c97784dbcf1c17ff';
test.beforeEach(async({page})=>{
 page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
 await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.errors).toEqual([]));
test('compact legend identifies TICON and expands source differences within the map',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('chs-notice-2023-08-14','seen'));
 for(const [width,height,locale]of [[320,568,'en'],[844,390,'de'],[1280,800,'fr']]){
  await page.setViewportSize({width,height});await page.goto(`/?network=all&locale=${locale}`);
  const legend=page.locator('.map-legend'),summary=legend.locator('summary');
  await expect(summary).toContainText('TICON-4');
  await expect(legend).not.toHaveAttribute('open','');
  await expect(legend.locator('dl')).toBeHidden();
  const before=await page.evaluate(()=>({x:scrollX,y:scrollY}));
  await summary.click();await expect(legend.locator('dt')).toHaveCount(5);
  await expect(legend.locator('dl')).toContainText('NOAA CO-OPS');
  await expect(legend.locator('dl')).toContainText('Environment Agency');
  await expect(legend.locator('dl')).toContainText('CHS');
  await expect(legend.locator('dl')).toContainText('TICON-4');
  if(locale==='en'){
   await expect(legend.locator('dl')).toContainText('No live sensor, weather or storm surge');
   await expect(legend.locator('dl')).toContainText('not chart datum');
  }
  const bounds=await legend.boundingBox(),map=await page.locator('#full_map').boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(map.x);expect(bounds.x+bounds.width).toBeLessThanOrEqual(map.x+map.width);
  expect(bounds.y).toBeGreaterThanOrEqual(map.y);expect(bounds.y+bounds.height).toBeLessThanOrEqual(map.y+map.height);
  expect(await legend.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  expect(await page.evaluate(()=>({x:scrollX,y:scrollY}))).toEqual(before);
  await summary.focus();await page.keyboard.press('Enter');await expect(legend.locator('dl')).toBeHidden();
 }
 await page.setViewportSize({width:320,height:568});await page.goto(`/?network=ticon&station=${station}`);
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await page.locator('#expand-station').click();
 const legend=page.locator('.map-legend'),summary=legend.locator('summary');
 const before=await page.evaluate(()=>scrollY);
 await summary.click();await expect(legend.locator('dl')).toBeVisible();
 expect((await legend.boundingBox()).height).toBeGreaterThanOrEqual(200);
 await legend.evaluate(e=>{e.scrollTop=e.scrollHeight;});
 const bounds=await summary.boundingBox();expect(bounds.y).toBeGreaterThanOrEqual(0);
 expect(bounds.height).toBeGreaterThanOrEqual(44);await expect(summary).toBeInViewport();
 await expect(legend.locator('#extra-products-toggle')).toBeInViewport();
 expect(await page.evaluate(()=>scrollY)).toBe(before);
 await summary.click();await expect(legend.locator('dl')).toBeHidden();
});
test('all-network search finds copied names, country codes and source IDs without changing the current report',async({page})=>{
 await page.goto('/?network=all&station=9414290');
 await page.locator('#chs-notice').getByRole('button',{name:'Close',exact:true}).click();
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await expect(page.locator('#station-layer')).toHaveValue('all');
 const origin=await page.evaluate(()=>performance.timeOrigin);
 for(const query of ['Newlyn','Newlyn, GBR','  GBR / NEWLYN  ','Newlyn, GBR '+station,'newlyn-new-gbr-bodc']){
  await page.locator('#station-search').fill(query);
  await expect(page.locator(`#station-results button[data-station-id="${station}"]`)).toBeVisible();
  await expect(page.locator('#station-heading')).toHaveText('San Francisco, CA');
  await expect(page.locator('#station-search')).toBeFocused();
 }
 await page.locator(`#station-results button[data-station-id="${station}"]`).click();
 await expect(page.locator('#station-heading')).toHaveText('Newlyn, GBR');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
});
test('all networks includes calculated locations by default but honors explicit station-type filters',async({page})=>{
 await page.goto('/');await expect(page.locator('#result-count')).toHaveText('2 matching locations');
 await page.locator('#toggle-filters').click();await page.locator('#station-network').selectOption('all');
 await page.locator('#chs-notice').getByRole('button',{name:'Close',exact:true}).click();
 await expect(page.locator('#station-layer')).toHaveValue('all');
 await page.locator('#station-search').fill('Newlyn, GBR');
 await expect(page.locator(`#station-results button[data-station-id="${station}"]`)).toBeVisible();
 await page.locator('#toggle-filters').click();await page.locator('#station-layer').selectOption('waterlevels');
 await expect(page.locator(`#station-results button[data-station-id="${station}"]`)).toHaveCount(0);
 await page.reload();await expect(page.locator('#station-layer')).toHaveValue('waterlevels');
 await page.locator('#station-search').fill('Newlyn, GBR');
 await expect(page.locator('#result-count')).toHaveText('0 matching locations');
});
for(const network of ['noaa','uk'])test(`explicit ${network} station filter survives reload then switching to all networks`,async({page})=>{
 await page.goto(`/?network=${network}`);
 await page.locator('#toggle-filters').click();
 await page.locator('#station-layer').selectOption('waterlevels');
 await expect(page).toHaveURL(/layer=waterlevels/);
 await page.reload();
 await page.locator('#toggle-filters').click();
 await page.locator('#station-network').selectOption('all');
 await expect(page.locator('#station-layer')).toHaveValue('waterlevels');
 await page.locator('#chs-notice').getByRole('button',{name:'Close',exact:true}).click();
 await page.locator('#station-search').fill('Newlyn, GBR');
 await expect(page.locator('#result-count')).toHaveText('0 matching locations');
});
test('combined filter excludes TICON-4 while keeping the other providers and surviving reload', async ({page}) => {
 await page.addInitScript(() => sessionStorage.setItem('chs-notice-2023-08-14', 'seen'));
 await page.goto(`/?network=all&station=${station}`);
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await page.locator('#toggle-filters').click();
 const network = page.locator('#station-network');
 await network.focus();
 const pin = page.getByRole('button', {name:`Newlyn, GBR ${station}`,exact:true});
 await expect(pin).toHaveCount(1);
 let release;
 const holdCatalog = new Promise(resolve => {release = resolve;});
 await page.route('**/stations.json?network=all_without_ticon', async route => {
  await holdCatalog;
  await route.continue();
 });
 const combinedCatalog = page.waitForResponse(response =>
   new URL(response.url()).pathname === '/stations.json' &&
   new URL(response.url()).searchParams.get('network') === 'all_without_ticon');
 try {
  await network.selectOption({label:'All networks except TICON-4'});
  await expect(page.locator('#station-panel')).toBeHidden();
  await expect(network).toBeFocused();
  await expect(pin).toHaveCount(0);
 } finally {
  release();
 }
 const payload = await (await combinedCatalog).json();
 expect([...new Set(payload.stations.map(row => row.provider || 'noaa'))].sort())
   .toEqual(['chs', 'environment_agency', 'noaa', 'ronim']);
 await expect(page.locator('#station-layer')).toHaveValue('all');
 await expect(page).toHaveURL(/network=all_without_ticon/);
 await page.reload();
 await expect(network).toHaveValue('all_without_ticon');
 await page.locator('#station-search').fill('Brest');
 await expect(page.locator('#station-results [data-station-id="ronim-3"]')).toBeVisible();
 await page.locator('#station-search').fill('Newlyn, GBR');
 await expect(page.locator('#result-count')).toHaveText('0 matching locations');
});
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

test('old withheld source links explain the review in every language and remain recoverable',async({page})=>{
 const messages={en:'temporarily withheld',es:'suspendido temporalmente',fr:'temporairement suspendues',de:'vorübergehend ausgesetzt'};
 for(const [locale,message]of Object.entries(messages)){
  await page.goto(`/?network=ticon&station=ticon-df5de30f3cfc255c&locale=${locale}`);
  const notice=page.locator('#withheld-station-notice');
  await expect(notice).toBeVisible();await expect(notice).toContainText(message);await expect(notice).toContainText('Norderneyriffgat');
  await expect(page.locator('#station-panel')).toBeHidden();
  expect(await page.locator('#catalog-alert').evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true);
  const map=await page.locator('.map-section').boundingBox(),banner=await page.locator('.map-messages').boundingBox();
  expect(banner.y).toBeGreaterThanOrEqual(map.y+64);expect(banner.x).toBeGreaterThanOrEqual(map.x+64);
  expect(banner.x+banner.width).toBeLessThanOrEqual(map.x+map.width-64);
  expect(banner.y+banner.height).toBeLessThanOrEqual(map.y+map.height-8);
  if(locale==='en'||locale==='de')await page.screenshot({path:test.info().outputPath('withheld-link-'+locale+'.jpg'),type:'jpeg'});
  await expect(page.locator('#full_map [aria-label*="ticon-df5de30f3cfc255c"]')).toHaveCount(0);
  const origin=await page.evaluate(()=>performance.timeOrigin);
  await page.locator('#station-search').fill('Newlyn');await page.locator(`#station-results button[data-station-id="${station}"]`).click();
  await expect(page.locator('#station-heading')).toHaveText('Newlyn, GBR');await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  await expect(notice).toHaveCount(0);await expect(page.locator('#catalog-alert')).toBeHidden();
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
 }
});

test('long withheld-link explanations remain keyboard scrollable on short screens',async({page})=>{
 await page.setViewportSize({width:568,height:320});
 await page.route('https://maps.googleapis.com/**',r=>r.abort());
 await page.goto('/?network=ticon&station=ticon-df5de30f3cfc255c&locale=de');
 const notice=page.locator('#catalog-alert'),messages=page.locator('.map-messages');
 await expect(notice).toContainText('vorübergehend ausgesetzt');
 await expect(page.locator('#map-status')).toBeVisible();
 await messages.focus();await expect(messages).toBeFocused();
 await page.keyboard.press('End');
 await expect.poll(()=>messages.evaluate(n=>n.scrollTop+n.clientHeight>=n.scrollHeight-1)).toBe(true);
 const map=await page.locator('.map-section').boundingBox(),box=await messages.boundingBox();
 expect(box.y+box.height).toBeLessThanOrEqual(map.y+map.height-8);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(568);
});

test('clearing a withheld-link notice preserves independent network warnings',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('chs-notice-2023-08-14','seen'));
 await page.route('**/stations.json?network=all',async route=>{
  const response=await route.fetch(),payload=await response.json();payload.network_warnings=['Independent source is temporarily unavailable.'];await route.fulfill({response,json:payload});
 });
 await page.goto('/?network=all&station=ticon-75cd6834d6770ee0');
 await expect(page.locator('#withheld-station-notice')).toBeVisible();await expect(page.locator('#catalog-alert')).toContainText('Independent source');
 await page.locator('#station-search').fill('Newlyn');await page.locator(`#station-results button[data-station-id="${station}"]`).click();
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();await expect(page.locator('#withheld-station-notice')).toHaveCount(0);
 await expect(page.locator('#catalog-alert')).toBeVisible();await expect(page.locator('#catalog-alert')).toContainText('Independent source');
});
