/* global google, Highcharts */
(() => {
  'use strict';
  const tr = (...args) => window.AppI18n.t(...args);
  let stations = [], filtered = [], visibleCount = 100, map, infoWindow, spread, markers = new Map();
  let selected, report, pending, generation = 0, chart, savedFocus, catalogGeneration = 0;
  const weatherCharts = new Map();
  let locationPosition, locationIntent = 0;
  let locationNoticeTimer, locationNoticeExpiresAt = null;
  let lastLayer = 'waterlevels';
  let measurementLimit = 1000, lastFetchAttempt = 0, explicitLayer = false;
  let markerFrame = 0, markerReset = false;
  const REFRESH_INTERVAL = 6 * 60000;
  const WITHOUT_TICON = 'all_without_ticon';
  const isCombinedNetwork = network => network === 'all' || network === WITHOUT_TICON;
  const extras = station => (station.additional_products || []).length > 0;
  const specializedProducts = ['conductivity', 'salinity', 'specific_gravity', 'visibility', 'air_gap'];
  const highlighted = station => {
    const product = byId('station-product').value, available = station.additional_products || [];
    return product === 'any' ? available.length > 0 : product === 'specialized' ?
      available.some(value => specializedProducts.includes(value)) : available.includes(product);
  };
  const highlightedLabel = () => byId('station-product').selectedOptions[0].textContent;
  const productUnits = product => window.StationExtras.products(report.units === 'metric')[product]?.[1] || '';
  const byId = id => document.getElementById(id);
  const text = (id, value) => { byId(id).textContent = tr(value); };
  const capabilities = station => station.capabilities || ['waterlevels'];
  const stationLabel = station => station.state && !station.station_name.endsWith(`, ${station.state}`) ? `${station.station_name}, ${station.state}` : station.station_name;
  const zone = () => byId('display-zone').value === 'station' ? report?.station_timezone || 'UTC' :
    byId('display-zone').value === 'utc' ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const date = (value, timeZone = zone()) => new Intl.DateTimeFormat(window.AppI18n.locale, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
  const isFrance = station => station?.provider === 'ronim';
  const isUk = station => station?.provider === 'environment_agency';
  const isTicon = station => station?.provider === 'ticon';
  const isCanada = station => station?.provider === 'chs';
  const quality = value => ({ validated: tr('Source validated'), calculated: tr('Calculated'), p: tr('Preliminary'), v: tr('Verified'), good: tr('Source QC passed'), unreviewed: tr('Not evaluated'), suspect: tr('Suspect value suppressed') }[value] || tr('Quality not provided'));
  const unit = () => (report?.units || byId('height-units').value) === 'metric' ? 'm' : 'ft';
  function element(tag, value, className) {
    const node = document.createElement(tag); node.textContent = tr(value);
    if (className) node.className = className;
    return node;
  }
  function clearChart() {
    if (chart) chart.destroy();
    chart = null; window.chart_graph_partial = null;
    byId('graph-partial').replaceChildren();
    weatherCharts.forEach(weatherChart => weatherChart.destroy()); weatherCharts.clear();
    byId('weather-charts').replaceChildren(); byId('weather-charts').hidden = true;
  }
  function numeric(value) {
    const number = value === null || value === undefined || value === '' ? null : Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function observedPoints(values, field = 'value') {
    const points = [];
    values.forEach((point, index) => {
      const previous = values[index - 1];
      if (previous && point.timestamp - previous.timestamp > (report?.interval_minutes || 6) * 60000) {
        points.push([previous.timestamp + (report?.interval_minutes || 6) * 60000, null]);
      }
      points.push([point.timestamp, numeric(point[field])]);
    });
    return points;
  }
  function updateUrl() {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries({ station: selected?.station_id, hours: byId('history-hours').value,
      future_hours: byId('future-hours').value, units: byId('height-units').value, zone: byId('display-zone').value,
      network: byId('station-network').value === 'noaa' ? null : byId('station-network').value,
      product: byId('station-product').value === 'specialized' ? null : byId('station-product').value,
      layer: !explicitLayer && byId('station-layer').value === 'waterlevels' && !isCombinedNetwork(byId('station-network').value) ? null : byId('station-layer').value })) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    window.history.replaceState(null, '', url);
  }
  function renderResults() {
    const search = window.StationSearch.terms(byId('station-search').value);
    const layer = byId('station-layer').value;
    const excludeTicon = byId('station-network').value === WITHOUT_TICON;
    if (layer !== 'additional') lastLayer = layer;
    byId('extra-products-toggle').setAttribute('aria-pressed', String(layer === 'additional'));
    filtered = stations.filter(s => !(excludeTicon && isTicon(s)) &&
      (layer === 'all' || (layer === 'additional' ? highlighted(s) : capabilities(s).includes(layer))) &&
      window.StationSearch.matches(s, search));
    text('result-count', tr`${filtered.length} matching locations`);
    text('highlight-legend', tr`Purple pin = ${highlightedLabel().toLocaleLowerCase()}.`);
    text('legend-product', byId('station-product').value === 'specialized' ? tr('Stations with Extra Sensors') : highlightedLabel());
    text('product-status', tr`${filtered.filter(highlighted).length} of ${filtered.length} matching stations advertise ${highlightedLabel().toLocaleLowerCase()}. Check reading timestamps for current availability.`);
    byId('station-results').replaceChildren(...filtered.slice(0, visibleCount).map(s => {
      const item = document.createElement('li'); const button = element('button', `${stationLabel(s)} ${s.station_id}`);
      button.type = 'button'; button.classList.toggle('extra-products', highlighted(s)); button.dataset.stationId = s.station_id;
      button.append(element('small', `${s.state || ''} · ${capabilities(s).includes('waterlevels') ? tr('Water-level observations') : isTicon(s) ? tr('Calculated tides · no live sensor') : tr('Prediction / weather location')}`));
      if (extras(s)) button.append(element('small', `Additional: ${s.additional_products.map(p => p.replaceAll('_', ' ')).join(', ')}`, 'extra-label'));
      button.addEventListener('click', () => selectStation(s)); item.append(button); return item;
    }));
    byId('more-stations').hidden = filtered.length <= visibleCount;
    renderMarkers(true);
  }
  function renderMarkers(force = false) {
    if (!map) return;
    markerReset ||= force;
    if (markerFrame) return;
    markerFrame = requestAnimationFrame(() => {
      markerFrame = 0;
      if (markerReset) spread?.close();
      markerReset = false;
      drawMarkers();
    });
  }
  function drawMarkers() {
    const bounds = map.getBounds?.();
    const projection = spread?.projection(), origin = projection?.fromLatLngToContainerPixel({lat: 0, lng: 0});
    if (!bounds || !origin) return;
    let visible = filtered.filter(s => bounds.contains({lat: Number(s.latitude), lng: Number(s.longitude)}));
    if (visible.length > 200) {
      // Retain real pins at their real locations; hidden overlaps remain in the radial picker.
      const cells = new Set(), world = projection.getWorldWidth();
      if (!Number.isFinite(world) || world <= 0) return;
      visible = visible.filter(station => {
        const point = projection.fromLatLngToContainerPixel({lat: Number(station.latitude), lng: Number(station.longitude)});
        if (!point) return false;
        const x = ((point.x - origin.x + world / 2) % world + world) % world;
        const y = point.y - origin.y + world / 2;
        const key = `${Math.floor(x / 16)}:${Math.floor(y / 16)}:${markerUrl(station)}`;
        if (cells.has(key)) return false;
        cells.add(key); return true;
      });
      if (selected && bounds.contains({lat: Number(selected.latitude), lng: Number(selected.longitude)}) &&
          filtered.some(station => station.station_id === selected.station_id) &&
          !visible.some(station => station.station_id === selected.station_id)) visible.push(selected);
    }
    const ids = new Set(visible.map(s => s.station_id));
    markers.forEach((marker, id) => {
      if (!ids.has(id)) {if (marker.setMap) marker.setMap(null); else marker.map = null; markers.delete(id);}
    });
    visible.forEach(station => {
      const hasExtras = highlighted(station), existing = markers.get(station.station_id);
      if (existing?.strangerTidesHighlight === hasExtras) return;
      if (existing) {if (existing.setMap) existing.setMap(null); else existing.map = null;}
      const title = `${stationLabel(station)} ${station.station_id}`;
      const position = {lat: Number(station.latitude), lng: Number(station.longitude)};
      const advanced = byId('full_map').dataset.mapId && google.maps.marker?.AdvancedMarkerElement;
      let marker;
      if (advanced) {
        const content = element('button', '●', `map-pin individual-pin${hasExtras ? ' extra-pin' : ''}`);
        content.type = 'button'; content.setAttribute('aria-label', title);
        if (isTicon(station)) {content.classList.add('ticon-pin'); content.textContent = '≈';}
        if (isUk(station) || isCanada(station) || isFrance(station)) {
          content.classList.add('country-pin');
          const flag = document.createElement('img'); flag.src = markerUrl(station); flag.alt = '';
          flag.setAttribute('aria-hidden', 'true'); content.replaceChildren(flag);
        }
        marker = new google.maps.marker.AdvancedMarkerElement({map, position, title, content, zIndex: hasExtras ? 1000 : 1});
      } else {
        marker = new google.maps.Marker({map, position, title, optimized: false, zIndex: hasExtras ? 1000 : 1,
          icon: markerIcon(station)});
      }
      marker.addListener('click', () => spread.open(station, filtered));
      marker.strangerTidesHighlight = hasExtras;
      marker.strangerTidesStation = station;
      markers.set(station.station_id, marker);
    });
    updateSelectedMarkers();
  }
  function markerUrl(station) {
    const data = byId('full_map').dataset;
    if (isFrance(station)) return data.frMarkerIcon;
    if (isTicon(station)) return data.ticonMarkerIcon;
    if (isCanada(station)) return highlighted(station) ? data.caExtraMarkerIcon : data.caMarkerIcon;
    return isUk(station) ? (highlighted(station) ? data.ukExtraMarkerIcon : data.ukMarkerIcon) :
      highlighted(station) ? data.extraMarkerIcon : data.markerIcon;
  }
  function markerIcon(station) {
    if (isUk(station) || isCanada(station) || isFrance(station)) {
      const size = station.station_id === selected?.station_id ? 40 : 30;
      return {url: markerUrl(station), scaledSize: new google.maps.Size(size, size * 1.3),
        anchor: new google.maps.Point(size / 2, size * 1.3)};
    }
    const size = station.station_id === selected?.station_id ? 36 : 24;
    return {url: markerUrl(station),
      scaledSize: new google.maps.Size(size, size), anchor: new google.maps.Point(size / 2, size / 2)};
  }
  function updateSelectedMarkers() {
    markers.forEach((marker, id) => {
      const active = id === selected?.station_id;
      if (marker.strangerTidesSelected === active) return;
      marker.strangerTidesSelected = active;
      marker.content?.classList.toggle('selected-pin', active);
      marker.setZIndex?.(active ? 5000 : marker.strangerTidesHighlight ? 1000 : 1);
      marker.zIndex = active ? 5000 : marker.strangerTidesHighlight ? 1000 : 1;
      if (marker.setIcon) marker.setIcon(markerIcon(marker.strangerTidesStation));
    });
  }
  function mapViewForNetwork(network) {
    return {
      canada: {center: {lat:55,lng:-100}, zoom:3},
      ticon: {center: {lat:20,lng:0}, zoom:2},
      france: {center: {lat:46.5,lng:2.5}, zoom:5},
      uk: {center: {lat:55,lng:-3}, zoom:5}
    }[network] || {center: {lat:38.88,lng:-98.35}, zoom:3};
  }
  window.initMap = () => {
    try {
      const view = mapViewForNetwork(byId('station-network').value);
      map = new google.maps.Map(byId('full_map'), { ...view,
        zoomControl: true, fullscreenControl: true, mapTypeControl: true,
        cameraControl: false, streetViewControl: false,
        mapTypeControlOptions: {style: google.maps.MapTypeControlStyle.DROPDOWN_MENU},
        controlSize: 44, fullscreenControlOptions: {position: google.maps.ControlPosition.TOP_LEFT},
        ...(byId('full_map').dataset.mapId ? { mapId: byId('full_map').dataset.mapId } : {}) });
      const locationControl = element('div', '', 'map-location-control');
      const locate = element('button', '');
      locate.setAttribute('aria-label', tr('Center on your location'));
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('width', '24'); icon.setAttribute('height', '24');
      icon.setAttribute('aria-hidden', 'true'); icon.setAttribute('focusable', 'false');
      const target = document.createElementNS(icon.namespaceURI, 'path');
      target.setAttribute('d', 'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z');
      target.setAttribute('fill', 'none'); target.setAttribute('stroke', 'currentColor'); target.setAttribute('stroke-width', '2');
      const center = document.createElementNS(icon.namespaceURI, 'circle');
      center.setAttribute('cx', '12'); center.setAttribute('cy', '12'); center.setAttribute('r', '3'); center.setAttribute('fill', 'currentColor');
      icon.append(target, center); locate.append(icon);
      locate.id = 'map-locate'; locate.type = 'button'; locate.title = tr('Center on your location');
      locate.disabled = byId('locate').disabled;
      locate.setAttribute('aria-describedby', 'location-details map-location-status');
      locate.addEventListener('click', locateStations);
      const status = element('p', byId('location-status').textContent, 'map-location-status');
      status.id = 'map-location-status'; status.setAttribute('role', 'status'); status.hidden = !status.textContent;
      if (locationNoticeExpiresAt !== null && Date.now() >= locationNoticeExpiresAt) status.hidden = true;
      status.tabIndex = 0;
      status.addEventListener('keydown', event => event.stopPropagation());
      status.addEventListener('blur', () => queueMicrotask(refreshLocationNotice));
      locationControl.append(locate);
      byId('full_map').append(status);
      refreshLocationNotice();
      google.maps.OverlayView.preventMapHitsAndGesturesFrom?.(status);
      document.addEventListener('fullscreenchange', () => {
        const host = byId('full_map'), fullscreen = document.fullscreenElement;
        const focused = document.activeElement === status;
        if (fullscreen && host.contains(fullscreen)) fullscreen.append(status);
        else host.append(status);
        if (focused) status.focus({preventScroll: true});
      });
      map.controls[google.maps.ControlPosition.RIGHT_BOTTOM].push(locationControl);
      infoWindow = new google.maps.InfoWindow({disableAutoPan: true});
      spread = window.StationSpread.create({map, host: byId('full_map'), label: stationLabel, extras: highlighted,
        select: station => selectStation(station, {preserveViewport: true}), redraw: () => renderMarkers()});
      positionSelectedStation();
      if (locationPosition) {map.setCenter(locationPosition); map.setZoom(8);}
      map.addListener?.('idle', () => renderMarkers());
      byId('map-status').hidden = true; renderMarkers(true);
    } catch (_) { text('map-status', tr('The map is unavailable. Use the station list to explore data.')); }
  };
  window.gm_authFailure = () => { byId('map-status').hidden = false; text('map-status', tr('The map is unavailable. Use the station list to explore data.')); };
  function positionSelectedStation({preserveViewport = false} = {}) {
    if (!map || !selected) return;
    const position = { lat: Number(selected.latitude), lng: Number(selected.longitude) };
    if (!preserveViewport) {map.setCenter(position); map.setZoom(8);}
    infoWindow.setContent(element('div', `${stationLabel(selected)} · ${selected.station_id}`));
    infoWindow.setPosition?.(position); infoWindow.open(map);
  }
  function selectStation(station, {preserveViewport = false} = {}) {
    if (byId('station-network').value === WITHOUT_TICON && isTicon(station)) return;
    const withheldNotice = byId('withheld-station-notice');
    if (withheldNotice) {
      withheldNotice.remove();
      byId('catalog-alert').parentElement.removeAttribute('tabindex');
      byId('catalog-alert').hidden = !byId('catalog-alert').textContent.trim();
    }
    locationPosition = null; locationIntent++;
    spread?.close();
    measurementLimit = 1000; byId('observations-table').open = false;
    savedFocus = document.activeElement; selected = station; report = null; window.StationPhotos.reset(station); window.StationExtras.reset(); window.StationHistory.reset(); updateStationZone();
    byId('station-panel').hidden = false; text('station-heading', stationLabel(station));
    configureProvider(station);
    text('station-code', `${isFrance(station) ? 'Shom RONIM' : isTicon(station) ? 'TICON-4' : isCanada(station) ? 'CHS' : isUk(station) ? 'Environment Agency' : 'NOAA'} ${station.source_code || station.source_id || station.station_id}`); window.StationLayout.selected(station);
    byId('noaa-station-link').href = (isUk(station) || isCanada(station) || isFrance(station) || isTicon(station)) ? station.source_url : `https://tidesandcurrents.noaa.gov/stationhome.html?id=${encodeURIComponent(station.station_id)}`;
    byId('noaa-station-link').textContent = isFrance(station) ? tr('View this station at SHOM') : isTicon(station) ? tr('View TICON-4 source data') : isCanada(station) ? tr('View this station at CHS') : isUk(station) ? tr('View this station at Environment Agency') : tr('View this station at NOAA');
    positionSelectedStation({preserveViewport});
    renderMarkers();
    updateSelectedMarkers();
    const heading = byId('station-heading'), bounds = heading.getBoundingClientRect();
    if (bounds.top >= 0 && bounds.bottom <= window.innerHeight) heading.focus({ preventScroll: true });
    updateUrl(); updateHistory(); loadReport();
  }
  function retainFailedProducts(payload) {
    const compatible = report && ['units', 'datum', 'hours', 'future_hours'].every(key => report[key] === payload[key]);
    if (!compatible) return payload;
    const retained = [], failures = new Set(payload.failed_products || []);
    for (const field of ['observations', 'predictions', 'future_predictions', 'events']) {
      if (failures.has(field)) {payload[field] = report[field]; retained.push(field);}
    }
    if (failures.has('observations')) {
      payload.latest = report.latest;
      payload.stale = !payload.latest || Date.parse(payload.latest.time) < Date.now() - (report?.stale_after_minutes || 18) * 60000;
    }
    if (failures.has('observations') || failures.has('predictions')) payload.differences = report.differences;
    if (failures.has('weather')) {
      payload.weather_series = report.weather_series; payload.weather = report.weather;
      payload.sensors = report.sensors; retained.push('weather');
    } else {
      for (const product of Object.keys(report.weather_series || {})) {
        const failed = failures.has(`weather_series.${product}`) || (product === 'specific_gravity' && failures.has('weather_series.salinity'));
        if (!failed) continue;
        payload.weather_series[product] = report.weather_series[product];
        if (report.weather[product]) payload.weather[product] = report.weather[product];
        retained.push(product);
      }
    }
    payload.retained_products = retained;
    return payload;
  }
  async function loadReport({automatic = false} = {}) {
    lastFetchAttempt = Date.now();
    pending?.abort(); const token = ++generation; pending = new AbortController();
    const updating = Boolean(report);
    if (!updating) {
      clearChart(); byId('water-level-current').replaceChildren(); byId('station-summary').replaceChildren(); byId('report-warnings').replaceChildren(); byId('measurement-rows').replaceChildren();
      byId('observations-table').hidden = true;
    }
    byId('retry-report').hidden = true;
    byId('station-charts').setAttribute('aria-busy', 'true');
    text('report-status', updating ? tr('Updating station charts…') : isFrance(selected) ? tr('Loading SHOM RONIM station data…') : isTicon(selected) ? tr('Calculating TICON-4 tides…') : isCanada(selected) ? tr('Loading Canadian station data…') : isUk(selected) ? tr('Loading Environment Agency station data…') : tr('Loading NOAA station data…'));
    byId('report-status').classList.remove('quiet-status');
    try {
      const params = new URLSearchParams({ hours: byId('history-hours').value, future_hours: byId('future-hours').value, units: byId('height-units').value });
      const [response] = await Promise.all([
        window.StationRequests.fetch(`/stations/${encodeURIComponent(selected.station_id)}/report?${params}`, { signal: pending.signal }),
        window.StationCharts.ready()
      ]);
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error(tr('Station data is unavailable. Please try again.'));
      const payload = await response.json();
      if (token !== generation) return;
      if (!response.ok) throw new Error(payload.error || tr('Station data is unavailable.'));
      report = automatic ? retainFailedProducts(payload) : payload; renderReport({automatic});
    } catch (error) {
      if (error.name === 'AbortError' || token !== generation) return;
      text('report-status', `${error.message || tr('Station data is unavailable. Please try again.')}${updating ? tr(' Previous charts are still displayed.') : ''}`);
      byId('retry-report').hidden = false;
    } finally {
      if (token === generation) {pending = null; byId('station-charts').removeAttribute('aria-busy'); updateLiveStatus();}
    }
  }
  function renderWeatherCharts(automatic = false) {
    const metric = report.units === 'metric';
    const products = window.StationExtras.products(metric);
    const available = Object.entries(report.weather_series || {}).filter(([product, values]) =>
      products[product] && values.some(point => point.value !== null ||
        (product === 'wind' && (numeric(point.gust) !== null || numeric(point.direction) !== null))));
    const active = new Set(available.map(([product]) => product));
    weatherCharts.forEach((weatherChart, product) => {
      if (!active.has(product)) { weatherChart.destroy(); byId(`weather-${product}`).remove(); weatherCharts.delete(product); }
    });
    byId('weather-charts').hidden = !available.length;
    available.forEach(([product, values]) => {
      const [title, units] = products[product];
      const series = [{ id: product, name: title, data: observedPoints(values), connectNulls: false }];
      const axes = [{ id: 'measurement', title: { text: `${title} (${units})` } }];
      if (product === 'wind') {
        const gusts = observedPoints(values, 'gust');
        if (gusts.some(point => point[1] !== null)) series.push({ id: 'gust', name: tr('Wind gust'), data: gusts, connectNulls: false });
        const directions = observedPoints(values, 'direction').filter(point => point[1] !== null);
        if (directions.length) {
          axes.push({ id: 'direction-axis', title: { text: tr('Direction (°)') }, opposite: true, min: 0, max: 360, tickInterval: 90 });
          series.push({ id: 'direction', name: tr('Wind direction'), type: 'scatter', yAxis: 'direction-axis',
            data: directions, tooltip: { valueSuffix: '°' }, marker: { radius: 2 } });
        }
      }
      const options = {
        chart: { type: 'line', animation: false, height: 300 }, title: { text: title },
        subtitle: { text: window.StationCharts.text(tr`Past ${report.hours} hours · ${stationLabel(selected)}`) }, time: { timezone: zone() },
        xAxis: { type: 'datetime' }, yAxis: axes,
        tooltip: { xDateFormat: '%e %b %Y %H:%M', valueSuffix: ` ${units}` },
        credits: { enabled: false }, series
      };
      const existing = weatherCharts.get(product);
      if (existing) window.StationCharts.update(existing, options, automatic);
      else {
        const node = document.createElement('div'); node.id = `weather-${product}`;
        node.className = 'weather-chart'; node.dataset.product = product; node.setAttribute('aria-label', tr`${title} history`);
        byId('weather-charts').append(node); weatherCharts.set(product, Highcharts.chart(node, options));
      }
    });
  }
  function updateNextEvents() {
    if (!report || !byId('next-events')) return;
    const next = report.events.filter(point => point.value !== null && Date.parse(point.time) >= Date.now());
    const nodes = ['H', 'L'].flatMap(type => {
      const event = next.find(point => point.type === type);
      return event ? [element('p', tr`Next predicted ${type === 'H' ? tr('high') : tr('low')}: ${date(event.time)} · ${window.AppI18n.number(event.value, 2)} ${unit()}`)] : [];
    });
    if (report.events.length && !nodes.length) {
      nodes.push(element('p', tr('Upcoming predictions have passed. Refresh station data for the next events.'), 'muted'));
      byId('retry-report').hidden = false;
    }
    byId('next-events').replaceChildren(...nodes);
  }
  function updateLiveStatus() {
    const enabled = byId('live-updates').checked;
    text('live-update-status', !enabled ? tr('Live updates paused.') : navigator.onLine === false ?
      tr('Live updates paused while offline.') : document.hidden ? tr('Live updates paused while this tab is hidden.') :
      tr`Live updates every 6 minutes.${report?.fetched_at ? tr` Last checked ${date(report.fetched_at)}.` : ''}`);
  }
  function maybeRefresh({resume = false} = {}) {
    updateLiveStatus();
    if (!selected || pending || !byId('live-updates').checked || document.hidden || navigator.onLine === false) return;
    if (Date.now() - lastFetchAttempt >= (resume ? 60000 : REFRESH_INTERVAL)) loadReport({automatic: true});
  }
  function updateFreshness() {
    updateNextEvents();
    if (!report?.latest || !byId('reading-age')) return;
    const age = Math.max(0, Math.floor((Date.now() - Date.parse(report.latest.time)) / 60000));
    text('reading-age', tr`Observed ${date(report.latest.time)} · ${age} minutes ago`);
    const stale = Date.parse(report.latest.time) < Date.now() - (report?.stale_after_minutes || 18) * 60000;
    byId('reading-freshness').hidden = !stale;
    text('reading-freshness', stale ? tr('This observation is now stale. Check timestamps before using these data.') : '');
  }
  function renderMeasurements() {
    if (!report || !byId('observations-table').open) return;
    const products = [
      { name: tr('Observed water level'), values: report.observations, units: unit() },
      { name: tr('Predicted water level'), values: report.predictions, units: unit(), predicted: true },
      { name: tr('Future tide prediction'), values: report.future_predictions || [], units: unit(), predicted: true },
      { name: tr('Observed minus predicted'), values: report.differences || [], units: unit() },
      ...Object.entries(report.weather_series || {}).map(([product, values]) => ({
        name: tr(product.replaceAll('_', ' ')), values, units: productUnits(product)
      })),
      ...['gust', 'direction'].flatMap(field => {
        const values = report.weather_series?.wind || [];
        return values.some(point => numeric(point[field]) !== null) ? [{
          name: field === 'gust' ? tr('Wind gust') : tr('Wind direction'),
          units: field === 'direction' ? '°' : report.units === 'metric' ? 'm/s' : 'knots',
          values: values.map(point => ({ ...point, value: numeric(point[field]) }))
        }] : [];
      })
    ];
    const rows = products.flatMap(product => product.values.map(point => ({ ...product, point })))
      .sort((a, b) => a.point.timestamp - b.point.timestamp);
    text('measurement-page', tr`Showing ${Math.min(rows.length, measurementLimit)} of ${rows.length} measurements.`);
    byId('more-measurements').hidden = rows.length <= measurementLimit;
    byId('measurement-rows').replaceChildren(...rows.slice(0, measurementLimit).map(({ name, units, predicted, point }) => {
      const row = document.createElement('tr');
      const event = predicted ? ({ H: tr('High'), L: tr('Low') }[point.type] || tr('Prediction')) : quality(point.quality);
      row.append(element('td', date(point.time)), element('td', name), element('td', point.value === null ? tr('Missing') : `${point.value} ${units}`), element('td', event));
      return row;
    }));
  }
  function updateStationZone() {
    const option = byId('display-zone').querySelector('option[value="station"]');
    option.disabled = !report?.station_timezone;
    option.textContent = report?.station_timezone ? tr`Station local time (${report.station_timezone})` :
      report ? tr('Station local time unavailable (UTC)') : tr('Station local time');
  }
  function renderReport({automatic = false} = {}) {
    updateStationZone();
    const detailsOpen = byId('station-details')?.open;
    const restoreDetailsFocus = document.activeElement === byId('station-details')?.querySelector('summary');
    updateUrl(); const summary = byId('station-summary'), warnings = byId('report-warnings'); summary.replaceChildren(); warnings.replaceChildren();
    const latest = report.latest;
    text('report-status', isTicon(selected) ? tr('Calculated tide predictions loaded. No live measurements are supplied.') : report.stale ? tr('No recent observation. Check timestamps before using these data.') : tr('Station data loaded.'));
    if (report.retained_products?.length) warnings.append(element('p', tr('Some products could not be refreshed. Previous data for those products remain displayed; check their timestamps.'), 'muted report-warning'));
    if (report.warnings.length) {
      warnings.append(element('p', report.warnings.map(w => `${tr(w.product.replaceAll('_', ' '))}: ${tr(w.message)}`).join(' '), 'muted report-warning'));
      byId('retry-report').hidden = false;
    }
    const reading = element('p', '', 'latest-reading');
    const currentPoint = report.prediction_only ? report.predicted_now : latest;
    if (currentPoint) {
      const latest = currentPoint;
      reading.append(element('strong', `${window.AppI18n.number(latest.value, 2)} ${unit()}`), document.createTextNode(' '), element('span', isTicon(selected) ? tr('relative to source record mean · Calculated') : tr`above ${report.datum} · ${quality(latest.quality)}`));
    } else reading.textContent = tr('No water-level observation available.');
    const current = byId('water-level-current'); current.replaceChildren(reading);
    if (isTicon(selected)) current.append(element('p', tr`Calculated for ${date(currentPoint.time)} · No live observation`, 'muted'));
    if (latest) {
      const age = element('p', ''); age.id = 'reading-age'; current.append(age);
      const freshness = element('p', '', 'report-warning'); freshness.id = 'reading-freshness';
      freshness.setAttribute('role', 'status'); warnings.append(freshness); updateFreshness();
    }
    if (isTicon(selected)) summary.append(element('p', tr`Source observations: ${selected.record_start} to ${selected.record_end} · ${selected.record_years} years · ${selected.record_source}`, 'muted'));
    if (report.datum) summary.append(element('p', tr`Height reference: ${report.datum} · Times: ${zone()}`, 'muted'));
    if (isUk(selected)) summary.append(element('p', report.datum === 'ODN' ? 'Sea-level elevation relative to Ordnance Datum Newlyn (ODN), not height above the seabed or predicted tide. Measurements are 15-minute means; quality is not supplied by this feed.' : 'Sea level relative to the station local datum. Measurements are 15-minute means; quality is not supplied by this feed.', 'datum-explanation'));
    if (isUk(selected) && selected.source_status === 'not supplied') summary.append(element('p', 'The catalog does not supply an operating status for this gauge. Use the observation timestamp to check current availability.', 'muted'));
    if (isCanada(selected)) summary.append(element('p', tr('Canadian values use this station’s CHS chart datum (CD). No conversion to NOAA MLLW, UK ODN or a geodetic elevation has been applied.'), 'datum-explanation'));
    if (isCanada(selected) && report.public_notice) summary.append(element('p', report.public_notice, 'report-warning'));
    if (report.datum === 'IGLD') {
      summary.append(element('p', tr('Lake-surface elevation relative to the International Great Lakes Datum (IGLD), rather than tide height. The variation below shows how much the water rose and fell during the selected period.'), 'datum-explanation'));
    }
    const heights = report.observations.map(p => p.value).filter(v => v !== null);
    if (heights.length) summary.append(element('p', tr`Observed ${report.hours}-hour range: ${window.AppI18n.number(Math.min(...heights), 2)}–${window.AppI18n.number(Math.max(...heights), 2)} ${unit()} · Variation ${window.AppI18n.number(Math.max(...heights) - Math.min(...heights), 2)} ${unit()}`));
    const events = document.createElement('div'); events.id = 'next-events'; summary.append(events); updateNextEvents();
    Object.entries(report.weather).forEach(([product, reading]) => {
      const units = productUnits(product);
      const wind = product === 'wind' ? `${reading.direction ? tr` · direction ${reading.direction}°` : ''}${reading.gust ? tr` · gust ${reading.gust} ${units}` : ''}` : '';
      summary.append(element('p', `${tr(product.replaceAll('_', ' '))}: ${reading.value} ${units}${wind} · ${date(reading.time)}`));
    });
    (report.sensors || []).filter(sensor => !sensor.enabled).forEach(sensor => {
      summary.append(element('p', tr`${sensor.name}: sensor disabled${sensor.message ? ` · ${sensor.message}` : ''}`, 'muted'));
    });
    const details = document.createElement('details'); details.id = 'station-details';
    details.open = Boolean(detailsOpen);
    details.append(element('summary', tr('Station details & sensor status')));
    [...summary.children].filter(node => !node.matches('.latest-reading, #reading-age, #reading-freshness, #next-events, .report-warning')).forEach(node => details.append(node));
    summary.append(details);
    if (restoreDetailsFocus) details.querySelector('summary').focus({preventScroll:true});
    if (!report.stale && !report.warnings.length) byId('report-status').classList.add('quiet-status');
    const series = [ [tr('Observed water level'), report.observations], [isTicon(selected) ? tr('Calculated tide prediction') : tr('Predicted water level'), report.predictions] ]
      .filter(([, values]) => values.some(point => point.value !== null))
      .map(([name, values]) => ({ name: name === tr('Predicted water level') && selected.prediction_type === 'S' ? tr('Predicted high/low events') : name,
        type: name === tr('Predicted water level') && selected.prediction_type === 'S' ? 'scatter' : 'line',
        data: name === tr('Observed water level') ? observedPoints(values) : values.map(point => [point.timestamp, point.value]), connectNulls: false }));
    if (series.length) {
      const options = {
        chart: { type: 'line', animation: false }, title: { text: window.StationCharts.text(stationLabel(selected)) },
        subtitle: { text: tr`Past ${report.hours} hours · Source: ${report.source_name || 'NOAA CO-OPS'}` }, time: { timezone: zone() },
        xAxis: { type: 'datetime' }, yAxis: { title: { text: `${report.datum === 'IGLD' ? tr('Lake-level elevation') : tr('Water level')} (${unit()}, ${report.datum})` } },
        tooltip: { xDateFormat: '%e %b %Y %H:%M', valueSuffix: ` ${unit()}` },
        credits: { enabled: false }, series
      };
      if (chart) window.StationCharts.update(chart, options, automatic);
      else chart = Highcharts.chart('graph-partial', options);
      window.chart_graph_partial = chart;
    } else if (chart) {
      chart.destroy(); chart = null; window.chart_graph_partial = null;
    }
    renderWeatherCharts(automatic);
    window.StationExtras.update({ selected, report, zone, date, unit, revision: generation, preserveView: automatic });
    updateHistory();
    byId('observations-table').hidden = ![report.observations, report.predictions, ...Object.values(report.weather_series || {})].some(values => values.length);
    renderMeasurements();
    window.StationLayout.reflow();
  }
  function closeStation({restoreFocus = true} = {}) {
    generation++; pending?.abort(); spread?.close(); selected = null; report = null; window.StationPhotos.reset(); clearChart(); window.StationExtras.reset(); window.StationHistory.reset(); infoWindow?.close();
    byId('station-panel').hidden = true; updateAttribution(); updateUrl();
    window.StationLayout.closed({keepDrawer: !restoreFocus});
    renderMarkers();
    updateSelectedMarkers();
    if (!restoreFocus) return;
    if (savedFocus?.isConnected) {
      if (savedFocus.closest('#station-list')) window.StationLayout.openDrawer('list');
      savedFocus.focus({preventScroll:true});
    } else byId('station-search').focus({preventScroll:true});
  }
  function updateHistory() {
    if (selected) window.StationHistory.update({selected, units: byId('height-units').value, zone, date});
  }
  function refreshLocationNotice() {
    clearTimeout(locationNoticeTimer);
    const status = byId('map-location-status');
    if (!status || locationNoticeExpiresAt === null) return;
    const remaining = locationNoticeExpiresAt - Date.now();
    if (remaining > 0) locationNoticeTimer = setTimeout(refreshLocationNotice, remaining);
    else if (document.activeElement !== status) status.hidden = true;
  }
  function locateStations() {
    const button = byId('locate');
    if (button.disabled) return;
    const update = (message, pending = false) => {
      clearTimeout(locationNoticeTimer);
      locationNoticeExpiresAt = null;
      button.disabled = pending;
      if (byId('map-locate')) byId('map-locate').disabled = pending;
      text('location-status', message);
      if (byId('map-location-status')) {
        text('map-location-status', message); byId('map-location-status').hidden = !message;
      }
    };
    if (!window.isSecureContext || !navigator.geolocation) {
      update(tr('Location is unavailable in this browser or connection. Search by name or state.')); return;
    }
    const finish = (message, success = false) => {
      update(message);
      if (success) {
        locationNoticeExpiresAt = Date.now() + 5000;
        refreshLocationNotice();
      }
    };
    const intent = ++locationIntent;
    update(tr`Requesting location for ${window.location.host}…`, true);
    try {
      navigator.geolocation.getCurrentPosition(position => {
        if (intent !== locationIntent) {finish(tr('Location found. Keeping your selected station in view.'), true); return;}
        const { latitude: lat, longitude: lng } = position.coords;
        locationPosition = {lat, lng};
        sortByLocation();
        renderResults();
        map?.setCenter({ lat, lng }); map?.setZoom(8); finish(tr('Stations sorted by distance from you.'), true);
      }, error => finish(({
        1: tr`Location access for ${window.location.host} was declined. You can allow it in your browser's site settings.`,
        2: tr('Your location could not be determined. Try again or search by name or state.'),
        3: tr('Finding your location timed out. Try again or search by name or state.')
      })[error.code] || tr('Location is unavailable. Try again or search by name or state.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    } catch (_) { finish(tr('Location is unavailable. Try again or search by name or state.')); }
  }
  function updateAttribution() {
    const providers = new Set(stations.map(station => station.provider || 'noaa'));
    if (selected) providers.add(selected.provider || 'noaa');
    document.querySelectorAll('[data-credit-for]').forEach(node => {node.hidden = !providers.has(node.dataset.creditFor);});
    const notice = byId('chs-notice');
    if (providers.has('chs') && !notice.dataset.shown && !byId('site-notice').open) {
      notice.dataset.shown = 'true';
      let seen = false; try {seen = sessionStorage.getItem('chs-notice-2023-08-14') === 'seen';} catch (_) {}
      if (!seen) {notice.showModal(); try {sessionStorage.setItem('chs-notice-2023-08-14', 'seen');} catch (_) {}}
    }
  }
  function configureProvider(station) {
    updateAttribution();
    const uk = isUk(station), french = isFrance(station), canadian = isCanada(station), ticon = isTicon(station);
    byId('ronim-products-note').hidden = !french;
    byId('ticon-products-note').hidden = !ticon;
    const candhis = french && station.nearby_candhis;
    byId('tab-weather').textContent = candhis ? tr('Waves') : canadian ? tr('More data') : tr('Weather');
    byId('nearby-buoys').hidden = uk || (french && !candhis) || canadian || ticon;
    byId('nearby-buoys').setAttribute('aria-label', candhis ? tr('Nearby CANDHIS buoy') : tr('Nearby NOAA buoys'));
    byId('weather-description').hidden = canadian || french;
    byId('weather-description').textContent = canadian ? tr('Available additional CHS station products.') : tr('Available station measurements and nearby buoy observations.');
    byId('station-photo').hidden = uk || french || canadian || ticon;
    byId('forecast-products').hidden = uk || french || canadian || ticon;
    for (const id of ['planning-control', 'planning-products']) byId(id).hidden = uk || french;
    byId('tab-weather').hidden = uk || (french && !candhis) || ticon;
    byId('uk-products-note').hidden = !uk;
    byId('planning-products').querySelector('summary').textContent = ticon ? tr('Future calculated tides') : tr('Future tides & observed difference');
    const hours = byId('history-hours');
    for (const option of hours.options) {
      if (['672','720'].includes(option.value)) option.hidden = option.disabled = uk ? option.value === '720' : option.value === '672';
    }
    if (uk && hours.value === '720') hours.value = '672';
    if (!uk && hours.value === '672') hours.value = '720';
  }
  async function loadCatalog(initialId, {initial = false} = {}) {
    const token = ++catalogGeneration, network = byId('station-network').value;
    try {
      const response = await window.StationRequests.fetch(network === 'noaa' ? '/stations.json' : `/stations.json?${new URLSearchParams({network})}`);
      if (!response.ok) throw Error('Catalog unavailable');
      const payload = await response.json(); if (token !== catalogGeneration) return;
      stations = payload.stations;
      if (initial) sortByLocation();
      text('catalog-alert', ''); byId('catalog-alert').hidden = true;
      byId('catalog-alert').parentElement.removeAttribute('tabindex');
      updateAttribution();
      text('catalog-status', network === 'ticon' ? tr('TICON-4 snapshot · Calculated tides, not an active gauge inventory') : payload.status.refreshed_at ? tr`Catalog refreshed ${date(payload.status.refreshed_at, 'UTC')} UTC${payload.status.stale ? tr(' · Refresh overdue') : ''}` : 'Saved station inventory · Automatic refresh not yet initialized');
      if (payload.products_warning) byId('catalog-status').append(element('span', ' · Additional product discovery unavailable; station search remains available.'));
      if (payload.network_warnings?.length) {text('catalog-alert', payload.network_warnings.map(message => tr(message)).join(' ') + ' ' + tr('Available networks remain usable.')); byId('catalog-alert').hidden = false;}
      renderResults();
      if (!stations.length) {
        text('catalog-status', 'No stations are available. Please try again later.');
        text('catalog-alert', 'No stations are available. Please reload to retry.'); byId('catalog-alert').hidden = false;
      }
      const initialStation = stations.find(station => station.station_id === initialId);
      if (initialStation) selectStation(initialStation);
      const withheld = (payload.withheld_stations || []).find(station => station.station_id === initialId);
      if (!initialStation && withheld) {
        const notice = element('span', ` ${withheld.station_name}: ${tr('TICON-4 predictions for this source record are temporarily withheld while tide timing is reviewed.')}`);
        notice.id = 'withheld-station-notice';
        byId('catalog-alert').append(notice); byId('catalog-alert').hidden = false;
        byId('catalog-alert').parentElement.tabIndex = 0;
      }
      if (!initial && !selected && map && !isCombinedNetwork(network) && network !== 'noaa') {
        const {center, zoom} = mapViewForNetwork(network);
        map.setCenter(center); map.setZoom(zoom);
      }
    } catch (_) {
      if (token !== catalogGeneration) return;
      text('catalog-status', 'The station catalog is unavailable. Please reload to retry.');
      text('catalog-alert', 'The station catalog is unavailable. Please reload to retry.'); byId('catalog-alert').hidden = false;
    }
  }
  function start() {
    if (!byId('station-explorer')) return;
    text('location-origin', window.location.host);
    const params = new URL(window.location.href).searchParams;
    explicitLayer = params.has('layer');
    for (const [key, id] of [['hours', 'history-hours'], ['future_hours', 'future-hours'], ['units', 'height-units'], ['zone', 'display-zone'], ['product', 'station-product'], ['layer', 'station-layer'], ['network', 'station-network']]) {
      const value = params.get(key); if ([...byId(id).options].some(o => o.value === value)) byId(id).value = value;
    }
    if (params.get('station')?.startsWith('ticon-') && byId('full_map').dataset.ticonEnabled === 'true' && byId('station-network').value === 'noaa') byId('station-network').value = 'ticon';
    if ((byId('station-network').value === 'ticon' || params.get('station')?.startsWith('ticon-')) && !params.has('layer')) byId('station-layer').value = 'tidepredictions';
    if (isCombinedNetwork(byId('station-network').value) && !params.has('layer')) byId('station-layer').value = 'all';
    if (params.get('station')?.startsWith('ronim-') && byId('full_map').dataset.franceEnabled === 'true' && byId('station-network').value === 'noaa') byId('station-network').value = 'france';
    if (params.get('station')?.startsWith('ea-') && byId('station-network').value === 'noaa') byId('station-network').value = 'uk';
    if (params.get('station')?.startsWith('chs-') && byId('full_map').dataset.canadaEnabled === 'true' && byId('station-network').value === 'noaa') byId('station-network').value = 'canada';
    const openChsNotice = () => {
      if (byId('site-notice').open) byId('site-notice').close();
      byId('chs-notice').showModal();
    };
    byId('open-chs-notice').addEventListener('click', openChsNotice);
    byId('footer-chs-notice').addEventListener('click', openChsNotice);
    byId('open-site-notice').addEventListener('click', () => byId('site-notice').showModal());
    byId('site-notice').addEventListener('close', updateAttribution);
    byId('station-network').addEventListener('change', () => {
      const network = byId('station-network').value;
      if (network === 'ticon') byId('station-layer').value = 'tidepredictions';
      if (network === 'france' && !explicitLayer) byId('station-layer').value = 'waterlevels';
      if (isCombinedNetwork(network) && !explicitLayer) byId('station-layer').value = 'all';
      if (network === WITHOUT_TICON) {
        if (isTicon(selected)) closeStation({restoreFocus: false});
        renderResults();
      }
      updateUrl(); loadCatalog();
    });
    byId('station-search').addEventListener('input', () => { visibleCount = 100; renderResults(); });
    byId('station-layer').addEventListener('change', () => { explicitLayer = true; visibleCount = 100; renderResults(); updateUrl(); });
    byId('station-product').addEventListener('change', () => { visibleCount = 100; renderResults(); updateUrl(); });
    byId('extra-products-toggle').addEventListener('click', () => { explicitLayer = true; byId('station-layer').value = byId('station-layer').value === 'additional' ? lastLayer : 'additional'; visibleCount = 100; renderResults(); updateUrl(); });
    byId('more-stations').addEventListener('click', () => { visibleCount += 100; renderResults(); });
    byId('close-station').addEventListener('click', closeStation);
    byId('station-panel').addEventListener('keydown', event => { if (event.key === 'Escape' && !event.target.closest('input,select,textarea')) closeStation(); });
    for (const id of ['history-hours', 'height-units', 'future-hours']) byId(id).addEventListener('change', () => { updateUrl(); if (selected) { measurementLimit = 1000; updateHistory(); loadReport(); } });
    byId('display-zone').addEventListener('change', () => { if (report) renderReport(); else updateHistory(); });
    byId('retry-report').addEventListener('click', loadReport);
    byId('observations-table').addEventListener('toggle', renderMeasurements);
    byId('more-measurements').addEventListener('click', () => {
      measurementLimit += 1000; renderMeasurements();
      if (byId('more-measurements').hidden) byId('observations-table').querySelector('summary').focus({preventScroll: true});
    });
    byId('live-updates').addEventListener('change', () => maybeRefresh({resume: true}));
    byId('refresh-report').addEventListener('click', () => loadReport({automatic: true}));
    document.addEventListener('visibilitychange', () => { updateFreshness(); maybeRefresh({resume: true}); });
    window.addEventListener('online', () => maybeRefresh({resume: true}));
    window.addEventListener('offline', updateLiveStatus);
    setInterval(() => { updateFreshness(); maybeRefresh(); }, 60000);
    byId('share-station').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(window.location.href); text('report-status', tr('Station link copied.')); }
      catch (_) { text('report-status', tr('Copy the station link from your address bar.')); }
      byId('report-status').classList.remove('quiet-status');
    });
    byId('locate').addEventListener('click', locateStations);
    // The base map and the station list can both become usable while the other loads.
    loadCatalog(params.get('station'), {initial: true});
    loadMapSdk();
  }
  function loadMapSdk() {
    const key = byId('full_map').dataset.mapsKey;
    if (!key) { text('map-status', tr('The map is unavailable. Use the station list to explore data.')); return; }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, callback: 'initMap', loading: 'async', language: window.AppI18n.locale, ...(byId('full_map').dataset.mapId ? { libraries: 'marker' } : {}) })}`;
    script.async = true; script.onerror = window.gm_authFailure; document.head.append(script);
  }
  function sortByLocation() {
    if (!locationPosition) return;
    const {lat, lng} = locationPosition;
    stations.sort((a, b) => distance(a, lat, lng) - distance(b, lat, lng));
  }
  function distance(station, lat, lng) {
    const radians = degrees => degrees * Math.PI / 180;
    const dlat = radians(Number(station.latitude) - lat), dlng = radians(Number(station.longitude) - lng);
    return Math.sin(dlat / 2) ** 2 + Math.cos(radians(lat)) * Math.cos(radians(Number(station.latitude))) * Math.sin(dlng / 2) ** 2;
  }
  document.addEventListener('DOMContentLoaded', start);
})();
