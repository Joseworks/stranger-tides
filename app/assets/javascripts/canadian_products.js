/* global Highcharts */
(() => {
  'use strict';
  const tr = (...args) => window.AppI18n.t(...args);
  const byId = id => document.getElementById(id);
  const charts = new Map();
  let state;
  const slot = () => ({version:0, request:null, key:null, identity:null, result:null, error:null});
  const extra = slot(), model = slot();
  function node(tag, text = '') {const el=document.createElement(tag);el.textContent=text;return el;}
  function block(parent,id,tag='div') {
    let el=byId(id);if(!el){el=node(tag);el.id=id;parent.append(el);}return el;
  }
  function clear(target, retain = false) {
    target.version++;target.request?.abort();target.request=null;target.key=null;target.error=null;
    if(!retain){target.identity=null;target.result=null;}
  }
  function productKey(code,hours) {
    return [state.selected.station_id,state.report.units,hours,code].join(':');
  }
  async function load(target,code,hours,render) {
    const identity=productKey(code,hours),key=`${identity}:${state.revision}`;if(target.key===key)return;
    clear(target,target.identity===identity);target.identity=identity;target.key=key;
    const version=target.version,controller=new AbortController();target.request=controller;render();
    try {
      const params=new URLSearchParams({product:code,units:state.report.units,hours});
      const response=await window.StationRequests.fetch(`/stations/${encodeURIComponent(state.selected.station_id)}/product?${params}`,{signal:controller.signal});
      const payload=await response.json();if(target.version!==version)return;
      if(!response.ok)throw Error(payload.error||tr('Canadian product is unavailable.'));
      target.result=payload;
    } catch(error) {if(target.version===version&&error.name!=='AbortError')target.error=error.message;}
    finally {if(target.version===version){target.request=null;render();window.StationLayout.reflow();}}
  }
  function points(values) {
    const result = [];
    values.forEach((point, i) => {
      const previous = values[i - 1];
      if (previous && point.timestamp - previous.timestamp > 15 * 60000) result.push([previous.timestamp + 15 * 60000, null]);
      result.push([point.timestamp, point.value]);
    });
    return result;
  }
  function draw(parent, id, title, units, values, scatter = false) {
    // Highcharts accepts markup even with useHTML=false. Treat upstream labels as literal text.
    title = window.StationCharts.text(title); units = window.StationCharts.text(units);
    if (!values.some(p => p.value !== null)) {charts.get(id)?.destroy();charts.delete(id);byId(id)?.remove();return;}
    let host = byId(id);
    if (!host) {host = node('div'); host.id = id; parent.append(host);}
    const options = {chart:{animation:false,height:300},title:{text:title},
      subtitle:{text:tr('Canadian Hydrographic Service · Source values; no datum conversion')},
      time:{timezone:state.zone()},xAxis:{type:'datetime'},yAxis:{title:{text:units}},
      tooltip:{xDateFormat:'%e %b %Y %H:%M',valueSuffix:` ${units}`},credits:{enabled:false},
      series:[{name:title,type:scatter?'scatter':'line',connectNulls:false,data:points(values)}]};
    if(charts.has(id))window.StationCharts.update(charts.get(id),options,state.preserveView);
    else charts.set(id,Highcharts.chart(host,options));
  }
  function showExtra() {
    if(!state||!byId('canadian-product-status'))return;
    const status=byId('canadian-product-status'),parent=byId('canadian-product-result');
    parent.querySelector('.product-retry')?.remove();
    if(!extra.result) {
      draw(parent,'canadian-product-chart','','',[]);byId('canadian-product-rows').replaceChildren();
      status.textContent=tr('Loading selected Canadian product…');
    } else {
      const result=extra.result;
      draw(parent,'canadian-product-chart',result.title,`${result.units}${result.datum?`, ${result.datum}`:''}`,result.points,result.units==='°'||/events|hilo|bores/.test(result.product));
      const body=byId('canadian-product-rows');body.replaceChildren();
      result.points.slice(0,500).forEach(point=>{
        const row=node('tr');
        [state.date(point.time),point.value===null?tr('Missing'):window.AppI18n.number(point.value),({v:tr('Verified'),good:tr('Source QC passed'),unreviewed:tr('Not evaluated'),suspect:tr('Suspect value suppressed')})[point.quality]||tr('Quality not provided'),point.flags||''].forEach(value=>row.append(node('td',value)));body.append(row);
      });
      status.textContent=tr`Loaded ${result.points.length} source measurements. Times: ${state.zone()}.`;
    }
    if(extra.request&&extra.result)status.textContent=tr('Updating station charts…');
    if(extra.error){
      status.textContent=`${extra.error}${extra.result?tr(' Previous charts are still displayed.'):''}`;
      const retry=node('button',tr('Retry additional products'));retry.className='product-retry';retry.type='button';
      retry.onclick=()=>{clear(extra,true);loadExtra();};parent.append(retry);
    }
  }
  function loadExtra() {
    const select=byId('canadian-product-select');if(!state||!select||byId('view-weather').hidden)return;
    load(extra,select.value,state.report.hours,showExtra);showExtra();
  }
  function buildProductSelector() {
    const root=node('section');root.id='canadian-products';
    const products=state.selected.series.filter(series=>!['wlo','wlp'].includes(series.code));
    root.append(node('h3',tr(products.length?'Additional Canadian products':'No additional Canadian products.')));
    if(!products.length){byId('view-weather').append(root);return;}
    const select=node('select');select.id='canadian-product-select';select.setAttribute('aria-label',tr('Canadian product'));
    products.forEach(series=>{const option=node('option',series[window.AppI18n.locale==='fr'?'nameFr':'nameEn']||series.code);option.value=series.code;select.append(option);});
    select.addEventListener('change',()=>{clear(extra);loadExtra();});
    const status=node('p');status.id='canadian-product-status';status.className='muted';status.setAttribute('role','status');
    const result=node('div');result.id='canadian-product-result';
    const details=node('details');details.append(node('summary',tr('View chart data as a table')));
    const scroll=node('div');scroll.className='table-scroll';const table=node('table');table.append(node('caption',tr('First 500 source measurements; suspect values are suppressed.')));
    const header=node('tr');[tr('Time'),tr('Value'),tr('Quality'),tr('Flags')].forEach(label=>{const th=node('th',label);th.scope='col';header.append(th);});
    const head=node('thead');head.append(header);table.append(head);const body=node('tbody');body.id='canadian-product-rows';table.append(body);scroll.append(table);details.append(scroll);
    root.append(select,status,result,details);byId('view-weather').append(root);
  }
  function showModel() {
    if(!state||!byId('canadian-model-status'))return;
    const parent=byId('planning-charts'),status=byId('canadian-model-status');
    byId('retry-canadian-model')?.remove();
    const data=model.result;
    draw(parent,'canadian-model-forecast',data?.title||'',data?`${data.units}, ${data.datum}`:'',data?.points||[]);
    status.textContent=model.error?`${model.error}${data?tr(' Previous charts are still displayed.'):''}`:
      model.request&&data?tr('Updating station charts…'):
      data?(data.points.some(p=>p.value!==null)?tr`Loaded ${data.points.length} source measurements. Times: ${state.zone()}.`:tr('No water-level model forecast is available for this station or period.')):tr('Loading water-level model forecast…');
    if(model.error){const retry=node('button',tr('Retry forecast'));retry.id='retry-canadian-model';retry.type='button';retry.onclick=()=>{clear(model,true);planning();};parent.append(retry);}
  }
  function planning() {
    if(!state)return;
    const parent=byId('planning-charts'),details=byId('planning-products');
    byId('retry-canadian-model')?.remove();
    const tidal=state.selected.series.some(s=>s.code==='wlp');
    const forecast=!tidal&&state.selected.series.find(s=>s.code.startsWith('wlf'));
    details.querySelector('summary').textContent=tr(forecast?'Water-level forecast':'Future tides & observed difference');
    byId('planning-control').hidden=!tidal&&!forecast;
    draw(parent,'canadian-future-tides',tr('Future tide predictions'),`${state.unit()}, ${state.report.datum}`,state.report.future_predictions);
    draw(parent,'canadian-difference',tr('Observed minus predicted'),state.unit(),state.report.differences);
    if(tidal){byId('canadian-planning-note')?.remove();return;}
    const note=block(parent,'canadian-planning-note','p');note.className='muted';
    note.textContent=tr('CHS does not publish astronomical tide predictions for this station, so an observed-minus-predicted tide comparison is unavailable.');
    const status=block(parent,'canadian-model-status','p');status.setAttribute('role','status');
    if(!forecast){status.textContent=tr('No water-level model forecast is available for this station or period.');return;}
    const description=block(parent,'canadian-model-note','p');description.className='muted';description.textContent=tr('Model forecasts are not astronomical tide predictions.');
    if(!state.report.future_hours){clear(model);draw(parent,'canadian-model-forecast','','',[]);status.textContent=tr('Choose a planning period to view the water-level model forecast.');return;}
    if(model.identity&&model.identity!==productKey(forecast.code,state.report.future_hours))clear(model);
    if(details.open&&!byId('view-tides').hidden){load(model,forecast.code,state.report.future_hours,showModel);showModel();}
    else if(!model.result)status.textContent=tr('Expand this section to load the available water-level model forecast.');
  }
  document.addEventListener('station:view-changed',()=>{if(state){planning();loadExtra();}});
  window.CanadianProducts={
    reset(){clear(extra);clear(model);state=null;charts.forEach(chart=>chart.destroy());charts.clear();byId('canadian-products')?.remove();byId('planning-products').ontoggle=null;},
    update(value){
      state=value;if(!byId('canadian-products'))buildProductSelector();
      const select=byId('canadian-product-select');if(select&&extra.identity&&extra.identity!==productKey(select.value,state.report.hours))clear(extra);
      byId('planning-products').ontoggle=planning;planning();loadExtra();if(extra.result)showExtra();
    }
  };
})();
