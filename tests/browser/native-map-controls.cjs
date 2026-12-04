const {expect}=require('@playwright/test');
const fs=require('node:fs/promises');
module.exports=async function verifyNativeMapControls(browser,url,info){
 const out=info.outputPath('native-controls');await fs.mkdir(out,{recursive:true});const results=[];
 const target=new URL(url);target.search='network=ticon&station=ticon-c97784dbcf1c17ff&locale=en';
 try{
 for(const [name,width,height,touch] of [['desktop',1280,800,false],['phone',390,844,true],['small-phone',320,568,true],['landscape-phone',844,390,true]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,geolocation:{latitude:50.103,longitude:-5.542},permissions:['geolocation']});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:60000});
   const mapLink=page.getByRole('link',{name:'Open this area in Google Maps (opens a new window)',exact:true});
   const viewport=async()=>{const u=new URL(await mapLink.getAttribute('href'));return {zoom:Number(u.searchParams.get('z')),lat:Number(u.searchParams.get('ll').split(',')[0])};};
   const mapType=page.locator('#full_map').getByText('Map',{exact:true}).filter({visible:true}).first();
   const plus=page.getByRole('button',{name:'Zoom in',exact:true}),minus=page.getByRole('button',{name:'Zoom out',exact:true});
   await expect(plus).toBeVisible({timeout:45000});await expect(minus).toBeVisible();await expect(mapType).toBeVisible();await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible({timeout:30000});
   await expect(page.getByRole('button',{name:/Pegman|Street View/})).toHaveCount(0);
   await expect(page.getByRole('button',{name:/camera controls/i})).toHaveCount(0);
   const start={...(await viewport()),...await page.evaluate(()=>({origin:performance.timeOrigin,scroll:scrollY}))};
   await page.evaluate(()=>{window.acceptanceChart=window.chart_graph_partial;});
   const activate=locator=>touch?locator.tap():locator.click();
   await activate(plus);await expect.poll(async()=>(await viewport()).zoom).toBe(start.zoom+1);
   await activate(minus);await expect.poll(async()=>(await viewport()).zoom).toBe(start.zoom);
   if(!touch){await plus.focus();await page.keyboard.press('Enter');await expect.poll(async()=>(await viewport()).zoom).toBe(start.zoom+1);await minus.click();}
   const checkLayout=async()=>{
    const map=await page.locator('#full_map').boundingBox();const controls=[];
    for(const locator of [mapType,page.locator('#full_map').getByText('Satellite',{exact:true}).filter({visible:true}).first(),plus,minus,page.locator('#map-locate'),page.getByRole('button',{name:/Toggle fullscreen view/}),page.locator('#map-location-status')]){
     if(!await locator.isVisible())continue;const r=await locator.boundingBox();expect(r.x).toBeGreaterThanOrEqual(map.x);expect(r.y).toBeGreaterThanOrEqual(map.y-1);expect(r.x+r.width).toBeLessThanOrEqual(map.x+map.width+1);expect(r.y+r.height).toBeLessThanOrEqual(map.y+map.height+1);controls.push(r);
    }
    for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i],b=controls[j];expect(Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y))).toBeLessThanOrEqual(1);}
    return {map,controls};
   };
   const collapsed=await checkLayout();let expanded;const expandable=touch&&await page.locator('#expand-station').isVisible();
   if(expandable){await page.locator('#expand-station').click();await expect(mapType).toBeVisible();await expect(plus).toBeVisible();await expect(minus).toBeVisible();expanded=await checkLayout();const z=(await viewport()).zoom;await plus.tap();await expect.poll(async()=>(await viewport()).zoom).toBe(z+1);await minus.tap();await page.screenshot({path:out+'/map-zoom-'+name+'-expanded.jpg',type:'jpeg'});await page.locator('#expand-station').click();}
   await activate(page.locator('#map-locate'));await expect.poll(async()=>Math.round((await viewport()).lat*1000)).toBe(50103);await checkLayout();
   const fullscreen=page.getByRole('button',{name:/Toggle fullscreen view/});await fullscreen.click();await expect.poll(()=>page.evaluate(()=>Boolean(document.fullscreenElement))).toBe(true);await expect.poll(()=>page.evaluate(()=>Boolean(document.fullscreenElement?.contains(document.querySelector('#map-location-status'))))).toBe(true);await expect(plus).toBeVisible();await expect(page.locator('#map-locate')).toBeVisible();await fullscreen.click();await expect.poll(()=>page.evaluate(()=>Boolean(document.fullscreenElement))).toBe(false);
   await page.evaluate(()=>{const original=navigator.geolocation.getCurrentPosition;navigator.geolocation.getCurrentPosition=function(_success,error){navigator.geolocation.getCurrentPosition=original;error({code:1});};});
   if(expandable)await page.locator('#expand-station').click();
   await activate(page.locator('#map-locate'));await expect(page.locator('#map-location-status')).toBeVisible();await expect(page.locator('#map-location-status')).toContainText('was declined');await checkLayout();
   await page.screenshot({path:out+'/map-zoom-'+name+'-denied.jpg',type:'jpeg'});
   await fullscreen.click();await expect.poll(()=>page.evaluate(()=>Boolean(document.fullscreenElement?.contains(document.querySelector('#map-location-status'))))).toBe(true);await page.locator('#map-location-status').focus();await page.evaluate(()=>document.exitFullscreen());await expect.poll(()=>page.evaluate(()=>Boolean(document.fullscreenElement))).toBe(false);await expect(page.locator('#map-location-status')).toBeFocused();
   await activate(page.locator('#map-locate'));await expect(page.locator('#map-locate')).toBeEnabled();await expect(page.locator('#location-status')).toContainText('sorted by distance');await expect(page.locator('#map-location-status')).toContainText('sorted by distance');await checkLayout();if(expandable)await page.locator('#expand-station').click();
   expect(await page.evaluate(()=>performance.timeOrigin)).toBe(start.origin);expect(await page.evaluate(()=>window.chart_graph_partial===window.acceptanceChart)).toBe(true);expect(await page.evaluate(()=>scrollY)).toBe(start.scroll);expect(errors).toEqual([]);
   await page.screenshot({path:out+'/map-zoom-'+name+'.jpg',type:'jpeg'});results.push({name,status:'passed',collapsed,expanded,errors});
  }catch(error){await page.screenshot({path:out+'/map-zoom-'+name+'-failure.jpg',type:'jpeg'}).catch(()=>{});results.push({name,status:'failed',error:error.message,errors});throw error;}
  finally{await context.close();}
 }
 }finally{await fs.writeFile(out+'/map-zoom-hosted.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}
};
