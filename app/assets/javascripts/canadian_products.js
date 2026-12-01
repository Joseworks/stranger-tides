/* global Highcharts */
(() => {
  'use strict';
  const tr = (...args) => window.AppI18n.t(...args);
  let state, request, generation = 0, productResult;
  const charts = new Map();
  const byId = id => document.getElementById(id);
  function node(tag, text = '') {const el = document.createElement(tag); el.textContent = text; return el;}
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
  function showProduct() {
    if (!productResult || !state) return;
    const parent=byId('canadian-product-result');
    if(!parent)return;
    draw(parent,'canadian-product-chart',productResult.title,`${productResult.units}${productResult.datum?`, ${productResult.datum}`:''}`,
      productResult.points,productResult.units==='°'||/events|hilo|bores/.test(productResult.product));
    const body=byId('canadian-product-rows');body.replaceChildren();
    productResult.points.slice(0,500).forEach(point=>{
      const row=node('tr');
      [state.date(point.time),point.value===null?tr('Missing'):window.AppI18n.number(point.value),({v:tr('Verified'),good:tr('Source QC passed'),unreviewed:tr('Not evaluated'),suspect:tr('Suspect value suppressed')})[point.quality]||tr('Quality not provided'),point.flags||''].forEach(value=>row.append(node('td',value)));
      body.append(row);
    });
    byId('canadian-product-status').textContent=tr`Loaded ${productResult.points.length} source measurements. Times: ${state.zone()}.`;
  }
  async function loadProduct() {
    const select=byId('canadian-product-select');if(!state||!select)return;
    request?.abort();const token=++generation,controller=new AbortController();request=controller;
    byId('canadian-product-status').textContent=tr('Loading selected Canadian product…');
    byId('canadian-product-load').disabled=true;
    try{
      const params=new URLSearchParams({product:select.value,units:state.report.units,hours:state.report.hours});
      const response=await fetch(`/stations/${encodeURIComponent(state.selected.station_id)}/product?${params}`,{signal:controller.signal});
      const payload=await response.json();if(token!==generation)return;
      if(!response.ok)throw Error(payload.error||tr('Canadian product is unavailable.'));
      productResult=payload;showProduct();window.StationLayout.reflow();
    }catch(error){if(token===generation&&error.name!=='AbortError')byId('canadian-product-status').textContent=error.message;}
    finally{if(token===generation){request=null;byId('canadian-product-load').disabled=false;}}
  }
  function buildProductSelector() {
    const root=node('section');root.id='canadian-products';
    root.append(node('h3',tr('Additional Canadian products')),
      node('p',tr('Availability is published by CHS. Load one product at a time; source units and quality flags are retained.')));
    const select=node('select');select.id='canadian-product-select';select.setAttribute('aria-label',tr('Canadian product'));
    state.selected.series.filter(series=>!['wlo','wlp'].includes(series.code)).forEach(series=>{
      const option=node('option',series[window.AppI18n.locale==='fr'?'nameFr':'nameEn']||series.code);option.value=series.code;select.append(option);
    });
    const load=node('button',tr('Load selected product'));load.id='canadian-product-load';load.type='button';load.addEventListener('click',loadProduct);
    select.addEventListener('change',()=>{request?.abort();generation++;byId('canadian-product-load').disabled=false;productResult=null;charts.get('canadian-product-chart')?.destroy();charts.delete('canadian-product-chart');byId('canadian-product-result').replaceChildren();byId('canadian-product-rows').replaceChildren();byId('canadian-product-status').textContent=tr('Choose a product and load its data.');});
    const status=node('p',tr('Choose a product and load its data.'));status.id='canadian-product-status';status.setAttribute('role','status');
    const result=node('div');result.id='canadian-product-result';
    const details=node('details');details.append(node('summary',tr('View chart data as a table')));
    const scroll=node('div');scroll.className='table-scroll';const table=node('table');
    table.append(node('caption',tr('First 500 source measurements; suspect values are suppressed.')));
    const header=node('tr');[tr('Time'),tr('Value'),tr('Quality'),tr('Flags')].forEach(label=>{const th=node('th',label);th.scope='col';header.append(th);});
    const head=node('thead');head.append(header);table.append(head);
    const body=node('tbody');body.id='canadian-product-rows';table.append(body);scroll.append(table);details.append(scroll);
    root.append(select,load,status,result,details);byId('view-weather').append(root);
  }
  window.CanadianProducts={
    reset(){generation++;request?.abort();request=null;state=null;productResult=null;charts.forEach(chart=>chart.destroy());charts.clear();byId('canadian-products')?.remove();},
    update(value){
      const changed=state&&['units','hours'].some(key=>state.report[key]!==value.report[key]);state=value;
      if(!byId('canadian-products'))buildProductSelector();
      if(changed){generation++;request?.abort();byId('canadian-product-load').disabled=false;productResult=null;charts.get('canadian-product-chart')?.destroy();charts.delete('canadian-product-chart');byId('canadian-product-result').replaceChildren();byId('canadian-product-rows').replaceChildren();byId('canadian-product-status').textContent=tr('Choose a product and load its data.');}
      const parent=byId('planning-charts');
      draw(parent,'canadian-future-tides',tr('Future tide predictions'),`${state.unit()}, ${state.report.datum}`,state.report.future_predictions);
      draw(parent,'canadian-difference',tr('Observed minus predicted'),state.unit(),state.report.differences);
      showProduct();
    }
  };
})();
