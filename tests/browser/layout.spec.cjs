const {test,expect}=require('@playwright/test');
const path=require('node:path');
test.beforeEach(async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.testErrors=errors;
  await page.route('https://maps.googleapis.com/**',r=>r.fulfill({path:path.join(__dirname,'maps-fixture.js'),contentType:'application/javascript'}));
});
test.afterEach(async({page})=>expect(page.testErrors).toEqual([]));
const select=async page=>{await page.getByLabel('Find a station',{exact:true}).fill('9414290');await page.locator('#station-results button[data-station-id="9414290"]').click();await expect(page.locator('.latest-reading')).toContainText('MLLW');};
test('footer disclaimer opens on request, translates, and restores keyboard focus',async({page})=>{
  const titles={en:'About this demonstration',es:'Acerca de esta demostración',fr:'À propos de cette démonstration',de:'Über diese Demonstration'};
  for(const [locale,title] of Object.entries(titles)){
    await page.goto(`/?locale=${locale}`);
    const trigger=page.locator('#open-site-notice'),dialog=page.locator('#site-notice');
    await expect(dialog).not.toBeVisible();
    await trigger.focus();await trigger.press('Enter');
    await expect(dialog).toBeVisible();await expect(dialog.getByRole('heading',{level:2})).toHaveText(title);
    await expect(dialog).toContainText('JoseWorks Technologies LLC');
    const close=dialog.locator('.notice-heading button');
    await expect(close).toHaveText({en:'Close',es:'Cerrar',fr:'Fermer',de:'Schließen'}[locale]);
    await expect(close).toBeFocused();
    await expect(dialog.locator('a[href="https://tides.gc.ca/en/licence-agreement"]')).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(()=>document.querySelector('#site-notice').contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
    await trigger.press('Enter');await close.click();
    await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
  }
});
test('footer disclaimer fits phone, tablet and desktop with reachable touch controls',async({page},info)=>{
  for(const [width,height] of [[320,720],[390,844],[768,1024],[1280,800],[1440,900]]){
    await page.setViewportSize({width,height});await page.goto('/?locale=de');
    const trigger=page.locator('#open-site-notice'),dialog=page.locator('#site-notice');
    await expect(trigger).toBeInViewport();expect((await trigger.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await trigger.click();await expect(dialog).toBeVisible();
    const box=await dialog.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width);expect(box.y+box.height).toBeLessThanOrEqual(height);
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const close=dialog.locator('.notice-heading button');await expect(close).toBeInViewport();
    expect(await close.evaluate(el=>parseFloat(getComputedStyle(el).minHeight))).toBeGreaterThanOrEqual(44);
    // Firefox can report a 44px box as 43.999992px; retain the CSS minimum and normalize measurement precision.
    expect(Number((await close.boundingBox()).height.toFixed(3))).toBeGreaterThanOrEqual(44);
    await dialog.locator('a').last().focus();await expect(close).toBeInViewport();
    if(width===320||width===1440)await page.screenshot({path:info.outputPath(`disclaimer-${width}.png`)});
    await close.click();await expect(trigger).toBeFocused();
  }
});
test('map-first home keeps search and map visible with filters and results tucked away',async({page})=>{
  await page.goto('/');await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
  await expect(page.locator('#station-list')).toBeHidden();await expect(page.locator('#station-filters')).toBeHidden();
  const compact=page.viewportSize().width<900;if(compact)await page.locator('#open-site-notice').click();
  const caption=page.locator('.header-caption');await expect(caption).toHaveText('Explore water levels, tide predictions and station conditions through an interactive map.');await expect(caption).toBeVisible();
  await expect(page.locator('.header-credit')).toHaveText('A Ruby on Rails demonstration by JoseWorks Technologies LLC.');
  await expect(page.getByRole('link',{name:'JoseWorks Technologies LLC',exact:true})).toHaveAttribute('href','https://www.joseworks.org');
  if(!compact)await page.locator('#open-site-notice').click();
  const footer=page.getByRole('contentinfo');await expect(page.locator('#about-data-credits')).toContainText('Data provided by NOAA’s National Ocean Service');
  await expect(page.locator('#open-site-notice')).toHaveAttribute('aria-label','Free, noncommercial demonstration · Not for navigation.');
  await expect(page.locator('#about-data-credits').getByRole('link',{name:'NOAA',exact:true})).toHaveAttribute('href','https://www.noaa.gov/');
  await expect(page.locator('#about-data-credits').getByRole('link',{name:'National Ocean Service',exact:true})).toHaveAttribute('href','https://oceanservice.noaa.gov/');
  await expect(page.locator('#about-data-credits').getByRole('link',{name:'Center for Operational Oceanographic Products and Services (CO-OPS)',exact:true})).toHaveAttribute('href','https://tidesandcurrents.noaa.gov/');
  await expect(footer).toBeInViewport();expect(await footer.evaluate(n=>n.closest('#station-panel'))).toBeNull();
  await page.locator('#site-notice form button').click();if(!compact) {const brandBox=await page.locator('.brand').boundingBox(),captionBox=await caption.boundingBox();expect(captionBox.y).toBeGreaterThanOrEqual(brandBox.y+brandBox.height);}
  const bounds=await page.locator('#full_map').boundingBox(),tools=await page.locator('.explorer-toolbar').boundingBox(),size=page.viewportSize();expect(bounds.y).toBeCloseTo(tools.y+tools.height,0);expect(bounds.height).toBeGreaterThan(size.height*.5);
  await page.getByRole('button',{name:'Filters',exact:true}).click();await expect(page.getByLabel('Highlight product',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'List',exact:true}).click();await expect(page.locator('#station-filters')).toBeHidden();await expect(page.locator('#station-list')).toBeVisible();
  await page.getByRole('button',{name:'Close station list',exact:true}).click();await expect(page.getByRole('button',{name:'List',exact:true})).toBeFocused();
});
test('station selection immediately shows the reading and water-level charts',async({page})=>{
  await page.goto('/');await select(page);
  await expect(page.getByRole('tab',{name:'Tides',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#water-level-current')).toBeVisible();await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  await expect(page.locator('#planning-products')).not.toHaveAttribute('open','');await expect(page.locator('#view-weather')).toBeHidden();
  await expect(page.locator('#station-heading')).toHaveText('San Francisco, CA');await expect(page.locator('#station-code')).toHaveText('NOAA 9414290');
  await expect(page.locator('#about-data-credits #noaa-attribution')).toContainText('Data provided by NOAA');
  const map=await page.locator('#full_map').boundingBox(),panel=await page.locator('#station-panel').boundingBox();
  if(page.viewportSize().width>=900)expect(panel.x).toBeGreaterThan(map.x+map.width-2);else expect(panel.y).toBeGreaterThan(map.y+map.height-2);
  await page.getByRole('tab',{name:'Tides',exact:true}).click();await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  const chart=await page.locator('#graph-partial .highcharts-container').boundingBox();expect(chart.width).toBeLessThanOrEqual(panel.width);
  await page.getByRole('tab',{name:'Weather',exact:true}).click();await expect(page.locator('#weather-wind')).toBeVisible();
  await page.getByRole('tab',{name:'History',exact:true}).click();await expect(page.getByLabel('Start date (UTC)',{exact:true})).toBeVisible();
});
test('tabs support arrow keys, sharing and a historical deep link',async({page})=>{
  await page.goto('/?station=9414290&tab=history&begin_date=2020-01-01&end_date=2020-03-31');
  await expect(page.getByRole('tab',{name:'History',exact:true})).toHaveAttribute('aria-selected','true');await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
  await page.getByRole('tab',{name:'History',exact:true}).focus();await page.keyboard.press('Home');await expect(page.getByRole('tab',{name:'Now',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Tides',exact:true})).toHaveAttribute('aria-selected','true');await expect(page).toHaveURL(/tab=tides/);
});
test('drawers close with Escape and short-screen panel expansion keeps the map reachable',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'Filters',exact:true}).click();await page.getByLabel('Show stations',{exact:true}).focus();await page.keyboard.press('Escape');
  await expect(page.locator('#station-filters')).toBeHidden();await expect(page.getByRole('button',{name:'Filters',exact:true})).toBeFocused();await select(page);
  if(page.viewportSize().width<900){await page.setViewportSize({width:320,height:568});await page.getByRole('button',{name:'Expand station panel',exact:true}).click();await expect(page.getByRole('button',{name:'Collapse station panel',exact:true})).toHaveAttribute('aria-expanded','true');await expect(page.getByRole('button',{name:'Center on your location',exact:true})).toBeVisible();const panel=await page.locator('#station-panel').boundingBox();expect(panel.y+panel.height).toBeLessThanOrEqual(page.viewportSize().height);}
  await page.getByRole('button',{name:'Close station details',exact:true}).click();await expect(page.locator('#station-panel')).toBeHidden();
  const footer=await page.getByRole('contentinfo').boundingBox();expect(footer.y+footer.height).toBeLessThanOrEqual(page.viewportSize().height);
});
test('automatic updates preserve an open station detail and its focus in the compact panel',async({page})=>{
  await page.clock.install();let reports=0;page.on('request',r=>{if(r.url().includes('/report?'))reports++;});
  await page.goto('/?station=9414290');await expect(page.locator('.latest-reading')).toContainText('MLLW');
  await page.getByRole('tab',{name:'Now',exact:true}).click();const summary=page.locator('#station-details > summary');await summary.click();await summary.focus();
  await page.clock.fastForward(6*60000);await expect.poll(()=>reports).toBe(2);
  await expect(page.locator('#station-charts')).not.toHaveAttribute('aria-busy','true');await expect(page.locator('#station-details')).toHaveAttribute('open','');await expect(page.locator('#station-details > summary')).toBeFocused();
});
test('panel scrolling and chart ranges survive refresh while tabs remember their positions',async({page})=>{
  await page.clock.install();let reports=0;page.on('request',r=>{if(r.url().includes('/report?'))reports++;});
  await page.goto('/?station=9414290&tab=tides');await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  await page.locator('#forecast-products > summary').click();await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  const body=page.locator('.station-body');await page.locator('#one-minute-water-level').scrollIntoViewIfNeeded();const scroll=await body.evaluate(n=>n.scrollTop);expect(scroll).toBeGreaterThan(0);
  await page.clock.fastForward(6*60000);await expect.poll(()=>reports).toBe(2);await expect(page.locator('#station-charts')).not.toHaveAttribute('aria-busy','true');expect(await body.evaluate(n=>n.scrollTop)).toBe(scroll);
  await page.getByRole('tab',{name:'Now',exact:true}).click();expect(await body.evaluate(n=>n.scrollTop)).toBe(0);
  await page.getByRole('tab',{name:'Tides',exact:true}).click();expect(await body.evaluate(n=>n.scrollTop)).toBe(scroll);
});
test('partial refresh warnings remain visible with fresh readings in every report view',async({page})=>{
  await page.clock.install();let partial=false;
  await page.route('**/stations/9414290/report?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(partial){
      payload.failed_products=['predictions','weather_series.wind'];payload.predictions=[];payload.weather_series.wind=[];delete payload.weather.wind;
      payload.warnings=[{product:'predictions',message:'Temporary upstream failure'},{product:'wind',message:'Temporary upstream failure'}];
    }
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290&tab=weather');await expect(page.locator('#weather-wind')).toBeVisible();
  partial=true;await page.clock.fastForward(6*60000);
  const warnings=page.locator('#report-warnings');await expect(warnings).toContainText('Previous data for those products remain displayed');
  await expect(page.locator('#report-status')).toHaveText('Station data loaded.');
  for(const name of ['Weather','Tides','History','Now']){
    await page.getByRole('tab',{name,exact:true}).click();await expect(warnings).toBeVisible();await expect(warnings).toContainText('predictions: Temporary upstream failure');
  }
});
for(const failed of [false,true]){
  test(`copy-link feedback stays visible when clipboard ${failed?'fails':'succeeds'}`,async({page})=>{
    await page.addInitScript(failed=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{if(failed)throw new Error('Clipboard declined');}}}),failed);
    await page.goto('/?station=9414290');await expect(page.locator('.latest-reading')).toContainText('MLLW');
    await page.getByRole('button',{name:'Copy station link',exact:true}).click();
    const status=page.locator('#report-status');await expect(status).toHaveText(failed?'Copy the station link from your address bar.':'Station link copied.');
    expect(await status.evaluate(n=>n.getBoundingClientRect().height)).toBeGreaterThan(10);
  });
  test(`catalog ${failed?'failure':'empty response'} is explained with discovery drawers closed`,async({page})=>{
    await page.route('**/stations.json',async route=>{
      if(failed)return route.fulfill({status:503,json:{error:'Catalog unavailable'}});
      const response=await route.fetch(),payload=await response.json();payload.stations=[];await route.fulfill({response,json:payload});
    });
    await page.goto('/');await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
    await expect(page.locator('#station-filters')).toBeHidden();await expect(page.locator('#station-list')).toBeHidden();
    await expect(page.locator('#catalog-alert')).toBeVisible();await expect(page.locator('#catalog-alert')).toContainText('Please reload to retry.');
  });
}
const photoRoot='https://cdn.tidesandcurrents.noaa.gov/assets/stationphotos/';
async function fixturePhoto(page){await page.route(photoRoot+'*.jpg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#cde8f0"/></svg>'}));}
test('station photos load on demand with NOAA attribution and handle stations without photos',async({page})=>{
  await fixturePhoto(page);let photos=0;page.on('request',r=>{if(r.url().endsWith('/photo'))photos++;});
  await page.goto('/?station=9414290');await expect(page.locator('.latest-reading')).toContainText('MLLW');expect(photos).toBe(0);
  await page.getByRole('tab',{name:'Now',exact:true}).click();await page.locator('#station-photo > summary').click();const image=page.locator('#station-photo img');
  await expect(image).toHaveAttribute('src',photoRoot+'9414290A.jpg');await expect(image).toHaveJSProperty('naturalWidth',640);
  await expect(image).toHaveAttribute('alt',/San Francisco, CA.*9414290/);await expect(page.locator('#station-photo figcaption')).toContainText('not a live camera');
  await expect(page.getByRole('link',{name:'View all 6 photos at NOAA',exact:true})).toHaveAttribute('href','https://tidesandcurrents.noaa.gov/stationphotos.html?id=9414290');
  await page.locator('#station-photo > summary').click();await page.locator('#station-photo > summary').click();expect(photos).toBe(1);
  await page.getByLabel('Find a station',{exact:true}).fill('9099064');await page.locator('#station-results button[data-station-id="9099064"]').click();
  await page.getByRole('tab',{name:'Now',exact:true}).click();
  await expect(page.locator('#station-photo')).not.toHaveAttribute('open','');await expect(image).toHaveCount(0);
  await page.locator('#station-photo > summary').click();await expect(page.locator('#station-photo-content')).toContainText('no published station photo');await expect(image).toHaveCount(0);
});
test('photo service and image failures leave readings available and offer NOAA fallback',async({page})=>{
  let unavailable=true;await page.route('**/stations/9414290/photo',r=>unavailable?r.fulfill({status:503,json:{error:'Unavailable'}}):r.continue());
  await page.route(photoRoot+'*.jpg',r=>r.fulfill({status:404}));
  await page.goto('/?station=9414290');await expect(page.locator('.latest-reading')).toContainText('MLLW');
  await page.getByRole('tab',{name:'Now',exact:true}).click();await page.locator('#station-photo > summary').click();await expect(page.locator('#station-photo-content')).toContainText('Station data remain available');
  unavailable=false;await page.getByRole('button',{name:'Retry station photo',exact:true}).click();await expect(page.locator('#station-photo-content')).toContainText('photo could not be loaded');
  await expect(page.locator('#station-photo img')).toHaveCount(0);await expect(page.getByRole('link',{name:'View all 6 photos at NOAA',exact:true})).toBeVisible();await expect(page.locator('.latest-reading')).toContainText('MLLW');
});
test('a delayed station photo cannot appear under a newer station',async({page})=>{
  let release;const barrier=new Promise(resolve=>{release=resolve;});let requested=false;
  await page.route('**/stations/9414290/photo',async r=>{requested=true;await barrier;await r.continue();});await fixturePhoto(page);
  await page.goto('/?station=9414290');await expect(page.locator('.latest-reading')).toContainText('MLLW');await page.getByRole('tab',{name:'Now',exact:true}).click();await page.locator('#station-photo > summary').click();await expect.poll(()=>requested).toBe(true);
  await page.getByLabel('Find a station',{exact:true}).fill('9099064');await page.locator('#station-results button[data-station-id="9099064"]').click();
  release();await page.getByRole('tab',{name:'Now',exact:true}).click();await page.locator('#station-photo > summary').click();await expect(page.locator('#station-photo-content')).toContainText('no published station photo');
  await expect(page.locator('#station-heading')).toHaveText('Duluth, MN');await expect(page.locator('#station-photo img')).toHaveCount(0);
});

test('water-level defaults respect an explicit Now view after reload',async({page})=>{
 await page.goto('/?station=9099064');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
 await page.getByRole('tab',{name:'Now',exact:true}).click();
 await expect(page).toHaveURL(/tab=now/);await page.reload();
 await expect(page.getByRole('tab',{name:'Now',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#water-level-current')).toBeVisible();
 await page.getByRole('tab',{name:'Weather',exact:true}).click();
 await page.getByLabel('Find a station',{exact:true}).fill('9414290');
 await page.locator('#station-results button[data-station-id="9414290"]').click();
 await expect(page.getByRole('tab',{name:'Tides',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
});

test('About groups all providers and licences even with France selected',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?network=france');
  const trigger=page.locator('#open-site-notice'), dialog=page.locator('#site-notice');
  const credits=dialog.getByRole('region',{name:'Data credits'});
  await trigger.click();
  await expect(credits.getByRole('listitem')).toHaveCount(6);
  for(const [id, href] of [
    ['noaa','https://tidesandcurrents.noaa.gov/'],
    ['uk','https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'],
    ['chs','https://tides.gc.ca/en/licence-agreement'],
    ['ticon','https://creativecommons.org/licenses/by/4.0/'],
    ['ronim','https://www.data.gouv.fr/datasets/licence-ouverte-2-0'],
    ['candhis','https://www.data.gouv.fr/datasets/licence-ouverte-2-0']
  ]){
    await expect(credits.locator(`#${id}-attribution a[href="${href}"]`)).toBeVisible();
    await expect(credits.locator(`#${id}-attribution a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(dialog.locator('.notice-links')).toHaveCount(0);
  await expect(credits.locator('#candhis-attribution')).toContainText('SHOM · LOPS MARC Ifremer · DIRM NAMO');
  await credits.locator('#open-chs-notice').click();
  const chs=page.locator('#chs-notice');
  await expect(dialog).toBeHidden();
  await expect(chs).toBeVisible();
  await chs.getByRole('button',{name:'Close',exact:true}).click();
  await expect(trigger).toBeFocused();
});

test('footer matches the header and keeps desktop source credits concise and accessible',async({page},info)=>{
  await page.addInitScript(()=>sessionStorage.setItem('chs-notice-2023-08-14','seen'));
  for(const [width,locale]of [[900,'de'],[1280,'en'],[1440,'fr']]){
    await page.setViewportSize({width,height:800});await page.goto(`/?network=all&locale=${locale}`);
    await expect(page.locator('#footer-sources')).toBeVisible();
    await expect(page.locator('#footer-sources a')).toHaveCount(5);
    await expect(page.locator('#footer-sources a[href="https://refmar.shom.fr/"]')).toBeVisible();
    const colors=await page.evaluate(()=>({header:getComputedStyle(document.querySelector('#header')).backgroundColor,footer:getComputedStyle(document.querySelector('#site-footer')).backgroundColor,text:getComputedStyle(document.querySelector('#site-footer')).color}));
    expect(colors.footer).toBe(colors.header);
    const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    expect((luminance(colors.text)+.05)/(luminance(colors.footer)+.05)).toBeGreaterThanOrEqual(4.5);
    expect((await page.locator('#site-footer').boundingBox()).height).toBeLessThanOrEqual(width===900?110:60);
    await expect(page.locator('#site-footer #noaa-attribution')).toHaveCount(0);
    await expect(page.locator('#footer-sources a[href="https://www.noaa.gov/"]')).toBeVisible();
    await expect(page.locator('#footer-sources a[href="https://tidesandcurrents.noaa.gov/"]')).toBeVisible();
    if(locale==='en')await page.locator('#site-footer').screenshot({path:info.outputPath('compact-desktop-footer.png')});
    await page.locator('#open-site-notice').click();
    for(const id of ['noaa-attribution','uk-attribution','chs-attribution','ticon-attribution','ronim-attribution'])await expect(page.locator('#about-data-credits #'+id)).toBeVisible();
    expect(await page.locator('#site-notice').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');await expect(page.locator('#open-site-notice')).toBeFocused();
    await page.locator('#footer-chs-notice').click();await expect(page.locator('#chs-notice')).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(1);await page.keyboard.press('Escape');
    await expect(page.locator('#footer-chs-notice')).toBeFocused();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test.describe('no JavaScript',()=>{
  test.use({javaScriptEnabled:false});
  test('original source attribution remains available in the footer',async({page})=>{
    await page.goto('/');await expect(page.locator('#source-attributions #noaa-attribution')).toBeVisible();
    await expect(page.locator('#source-attributions')).toContainText('National Ocean Service');
    await expect(page.locator('#source-attributions #noaa-attribution a')).toHaveCount(3);
    await expect(page.locator('#footer-sources')).toBeHidden();
  });
});

test('compact phone chrome leaves room for the map and keeps every source credit accessible',async({page},info)=>{
  await page.addInitScript(()=>sessionStorage.setItem('chs-notice-2023-08-14','seen'));
  for(const [width,height,locale] of [[320,568,'de'],[320,720,'fr'],[390,844,'en'],[768,1024,'es'],[844,390,'en']]){
    await page.setViewportSize({width,height});await page.goto(`/?network=all&locale=${locale}`);
    await expect(page.locator('#ticon-attribution')).not.toHaveAttribute('hidden','');
    const boxes=await page.evaluate(()=>Object.fromEntries(['header','site-footer','full_map'].map(id=>[id,document.getElementById(id).getBoundingClientRect().height])));
    expect(boxes.header).toBeLessThanOrEqual(56);expect(boxes['site-footer']).toBeLessThanOrEqual(64);
    expect(boxes.full_map).toBeGreaterThanOrEqual(height*.58);
    if(height>=568)expect(boxes.full_map).toBeGreaterThanOrEqual(height*.70);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.locator('#language-select')).toBeInViewport();await expect(page.locator('#station-search')).toBeInViewport();
    const trigger=page.locator('#open-site-notice');await expect(trigger).toBeInViewport();
    expect(Number((await trigger.boundingBox()).height.toFixed(3))).toBeGreaterThanOrEqual(44);
    if(width===390)await page.screenshot({path:info.outputPath('compact-phone-home.png')});
    await trigger.click();await expect(page.locator('.header-caption')).toBeVisible();await expect(page.locator('.header-credit')).toBeVisible();
    for(const id of ['noaa-attribution','uk-attribution','chs-attribution','ticon-attribution','ronim-attribution'])await expect(page.locator('#about-data-credits #'+id)).toBeVisible();
    await expect(page.locator('#about-data-credits a[href="https://www.noaa.gov/"]')).toHaveCount(1);
    expect(await page.locator('#site-notice').evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({width:390,height:844});await page.goto('/?network=all');await page.locator('#open-site-notice').click();
  await page.locator('#about-data-credits a[href="https://www.noaa.gov/"]').focus();
  await page.setViewportSize({width:1280,height:800});await expect(page.locator('#about-data-credits a[href="https://www.noaa.gov/"]')).toBeFocused();
  await page.keyboard.press('Escape');await expect(page.locator('#header .header-caption')).toBeVisible();
  await expect(page.locator('#footer-sources a[href="https://www.noaa.gov/"]')).toBeVisible();await expect(page.locator('#footer-sources a[href="https://doi.org/10.17882/109129"]')).toBeVisible();
  for(const id of ['noaa-attribution','uk-attribution','chs-attribution','ticon-attribution','ronim-attribution'])await expect(page.locator('#'+id)).toHaveCount(1);
});

test('expanded short-phone station details fill the space above the footer', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto('/?station=9099064');
  await expect(page.locator('#station-heading')).toHaveText('Duluth, MN');
  await page.locator('#expand-station').click();
  const map=await page.locator('#full_map').boundingBox();
  const panel=await page.locator('#station-panel').boundingBox();
  const footer=await page.locator('#site-footer').boundingBox();
  expect(map.height).toBeGreaterThanOrEqual(180);
  expect(Math.abs(footer.y-panel.y-panel.height)).toBeLessThanOrEqual(1);
});


test('short map legend leaves room for native menus and retains the full source guide', async ({page}) => {
  await page.setViewportSize({width:320,height:568});await page.goto('/?station=9414290');
  await page.locator('#expand-station').click();
  const legend=page.locator('.map-legend'),summary=legend.locator('summary');
  await expect(legend.locator('.legend-labels')).toBeHidden();
  const button=await summary.boundingBox();expect(button.width).toBe(44);expect(button.height).toBeGreaterThanOrEqual(44);
  expect(button.x+button.width).toBeLessThan(77);
  await summary.click();await expect(legend.locator('.legend-labels')).toBeVisible();await expect(legend.locator('.data-source-guide')).toBeVisible();
  await summary.click();await expect(legend.locator('.legend-labels')).toBeHidden();
});
