const {reveal}=require('./navigation.cjs');
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const station = (page, id) => page.locator(`#station-results button[data-station-id="${id}"]`);
const chart = page => page.locator('#graph-partial .highcharts-title');
const chartBundle = /\/station_chart_vendor(?:-[a-f0-9]+)?\.js$/;

test.beforeEach(async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('https://maps.googleapis.com/**', route => route.fulfill({
    path: path.join(__dirname, 'maps-fixture.js'), contentType: 'application/javascript'
  }));
  page.testErrors = errors;
});
test.afterEach(async ({ page }) => expect(page.testErrors).toEqual([]));

test('search, layers, and fingerprinted markers expose the complete catalog', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#result-count')).toHaveText('2 matching locations');
  await reveal(page, page.getByRole('region', { name: 'Map', exact: true })); await expect(page.getByRole('region', { name: 'Map', exact: true })).toBeVisible();
  await expect(page.locator('#full_map img').first()).toHaveJSProperty('naturalWidth', 40);
  await page.getByLabel('Find a station', { exact: true }).fill('MN');
  await reveal(page, station(page, '9099064')); await expect(station(page, '9099064')).toBeVisible();
  await expect(station(page, '9414290')).toHaveCount(0);
  await page.getByLabel('Find a station', { exact: true }).fill('Duluth, MN 9099064');
  await expect(station(page, '9099064')).toBeVisible();
  await page.getByLabel('Find a station', { exact: true }).fill('');
  await reveal(page, page.getByLabel('Show stations', { exact: true })); await page.getByLabel('Show stations', { exact: true }).selectOption('tidepredictions');
  await reveal(page, station(page, 'TWC0331')); await expect(station(page, 'TWC0331')).toBeVisible();
});

for (const advanced of [false, true]) {
  test(`individual ${advanced ? 'advanced' : 'legacy'} pins spread radially and select without zooming`, async ({page}) => {
    if (advanced) await page.addInitScript(() => {window.useAdvancedMarkersFixture=true;});
    await page.goto('/'); await reveal(page, page.getByRole('region',{name:'Map',exact:true})); await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
    await expect(page.locator('.map-legend')).toContainText('Each pin is one station');
    await page.evaluate(() => fixtureMap.setZoom(0));
    const pin=page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true});
    await reveal(page, pin); await expect(pin).toBeVisible();
    await reveal(page, page.locator('#full_map').getByRole('button', {includeHidden:true, name:'Duluth, MN 9099064',exact:true})); await expect(page.locator('#full_map').getByRole('button', {includeHidden:true, name:'Duluth, MN 9099064',exact:true})).toBeVisible();
    const before=await page.locator('#full_map').getAttribute('data-center');
    await reveal(page, pin); await pin.click();
    const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
    await reveal(page, picker); await expect(picker).toBeVisible(); await expect(picker.locator('.spread-station')).toHaveCount(2);
    await expect(picker.locator('line')).toHaveCount(2);
    await picker.getByRole('searchbox',{name:'Search overlapping stations'}).fill('MN / DULUTH');
    await expect(picker.locator('.spread-station')).toHaveCount(1);
    await reveal(page, picker.getByRole('button', {includeHidden:true, name:'Duluth, MN 9099064',exact:true})); await picker.getByRole('button', {includeHidden:true, name:'Duluth, MN 9099064',exact:true}).click();
    await expect(chart(page)).toHaveText('Duluth, MN'); await expect(picker).toHaveCount(0);
    await expect(page.locator('#full_map')).toHaveAttribute('data-zoom','0');
    await expect(page.locator('#full_map')).toHaveAttribute('data-center',before);
  });
}

test('the map starts while the catalog is pending and preserves an early location choice', async ({context, page}) => {
  const center = {lat: 48.38, lng: -4.49};
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude: center.lat, longitude: center.lng});
  let releaseCatalog;
  const catalogReady = new Promise(resolve => { releaseCatalog = resolve; });
  await page.route('**/stations.json?network=france', async route => {
    await catalogReady;
    await route.continue();
  });
  try {
    await page.goto('/?network=france');
    const locate = page.getByRole('button', {name:'Center on your location', exact:true});
    await reveal(page, locate);
    await expect(locate).toBeVisible();
    await expect(page.locator('#station-results button')).toHaveCount(0);
    await locate.click();
    await expect(page.locator('#full_map')).toHaveAttribute('data-zoom', '8');
    await expect(page.locator('#full_map')).toHaveAttribute('data-center', JSON.stringify(center));
  } finally {
    releaseCatalog();
  }
  await expect(page.locator('#station-results button').first()).toHaveAttribute('data-station-id', 'ronim-3');
  await expect(page.locator('#full_map')).toHaveAttribute('data-zoom', '8');
  await expect(page.locator('#full_map')).toHaveAttribute('data-center', JSON.stringify(center));
});

test('shared selections position the map after a delayed SDK, and ordinary pans retain markers', async ({ page }) => {
  let release; const barrier = new Promise(resolve => { release = resolve; });
  await page.route('https://maps.googleapis.com/**', async route => {
    await barrier; await route.fulfill({ path: path.join(__dirname, 'maps-fixture.js'), contentType: 'application/javascript' });
  });
  await page.goto('/?station=9099064', {waitUntil: 'domcontentloaded'}); await expect(chart(page)).toHaveText('Duluth, MN');
  release(); await reveal(page, page.getByRole('region', { name: 'Map', exact: true })); await expect(page.getByRole('region', { name: 'Map', exact: true })).toBeVisible();
  await expect(page.locator('#full_map')).toHaveAttribute('data-zoom', '8');
  await expect(page.locator('#full_map')).toHaveAttribute('data-center', JSON.stringify({ lat: 46.775, lng: -92.092 }));
  await expect(page.getByRole('dialog')).toContainText('Duluth, MN');
  const marker = await page.locator('#full_map').getByRole('button', {includeHidden:true, name: 'Duluth, MN 9099064', exact: true}).elementHandle();
  await page.evaluate(() => fixtureMap.setCenter({ lat: 47, lng: -93 }));
  expect(await marker.evaluate(node => node.isConnected)).toBe(true);
});

test('the map and station list load without Highcharts, then station data and the chart bundle load together', async ({ page }) => {
  let chartRequests = 0, releaseCharts;
  const holdCharts = new Promise(resolve => { releaseCharts = resolve; });
  await page.route(chartBundle, async route => {
    chartRequests++;
    await holdCharts;
    await route.continue();
  });
  try {
    await page.goto('/');
    await expect(page.getByRole('button', {name: 'Center on your location'})).toBeVisible();
    await expect(page.locator('#result-count')).toHaveText('2 matching locations');
    expect(chartRequests).toBe(0);
    const data = page.waitForResponse('**/stations/9414290/report?*');
    await reveal(page, station(page, '9414290'));
    await station(page, '9414290').click();
    expect((await data).ok()).toBe(true);
    await expect.poll(() => chartRequests).toBe(1);
    await expect(chart(page)).toHaveCount(0);
  } finally {
    releaseCharts();
  }
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await reveal(page, station(page, '9099064'));
  await station(page, '9099064').click();
  await expect(chart(page)).toHaveText('Duluth, MN');
  expect(chartRequests).toBe(1);
});

test('a failed chart bundle can be retried without reloading the page', async ({ page }) => {
  let chartRequests = 0;
  await page.route(chartBundle, route =>
    ++chartRequests === 1 ? route.abort() : route.continue());
  await page.goto('/');
  const navigation = await page.evaluate(() => performance.timeOrigin);
  await reveal(page, station(page, '9414290'));
  await station(page, '9414290').click();
  await expect(page.locator('#report-status')).toContainText('Charts could not load. Try again.');
  await page.getByRole('button', {name: 'Retry station data', exact: true}).click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
  expect(chartRequests).toBe(2);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(navigation);
});

test('reading age and stale warning advance without replacing charts', async ({ page }) => {
  await page.clock.install();
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
  const index = await page.evaluate(() => chart_graph_partial.index);
  await expect(page.locator('#reading-freshness')).toBeHidden();
  await page.clock.fastForward(30 * 60000);
  await expect(page.locator('#reading-age')).toContainText(/3\d minutes ago/);
  await expect(page.locator('#reading-freshness')).toContainText('observation is now stale');
  await page.clock.fastForward(2 * 60 * 60000);
  await expect(page.locator('#next-events')).not.toContainText('Next predicted high');
  await expect(page.locator('#next-events')).toContainText('Next predicted low');
  await page.clock.fastForward(6 * 60 * 60000);
  await expect(page.locator('#next-events')).toContainText('Upcoming predictions have passed');
  expect(await page.evaluate(() => chart_graph_partial.index)).toBe(index);
});

test('selection keeps keyboard focus visible without forcing a scroll to off-screen details', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 350 });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await reveal(page, station(page, '9414290')); await station(page, '9414290').click(); await expect(chart(page)).toHaveText('San Francisco, CA');
  const focus = await page.evaluate(() => {const r = document.activeElement.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, height: innerHeight};});
  expect(focus.top).toBeGreaterThanOrEqual(0); expect(focus.bottom).toBeLessThanOrEqual(focus.height);
  expect(Math.abs(await page.evaluate(() => scrollY) - before)).toBeLessThan(2);
});

test('real chart preserves gaps, shows predictions and quality, and switches units and time', async ({ page }) => {
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
  expect(await page.evaluate(() => chart_graph_partial.series[0].getColumn('y'))).toEqual([0.12, null, 0.18]);
  await expect(page.locator('#water-level-current')).toBeVisible();
  await expect(page.locator('#water-level-current')).toContainText('Preliminary');
  await expect(page.locator('#station-summary')).toContainText('Next predicted high');
  await expect(page.locator('#station-summary')).toContainText('air pressure:');
  await expect(page.locator('#station-summary')).toContainText('humidity:');
  await expect(page.locator('#station-summary')).toContainText('Water Temperature: sensor disabled · Under review');
  expect(await page.evaluate(() => chart_graph_partial.series.map(s => s.name))).toEqual(['Observed water level', 'Predicted water level']);
  await reveal(page, page.getByLabel('Units', { exact: true })); await page.getByLabel('Units', { exact: true }).selectOption('metric');
  await expect(page.locator('.latest-reading')).toContainText('0.05 m above MLLW');
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).selectOption('utc');
  await expect(page.locator('#station-summary')).toContainText('Times: UTC');
  await reveal(page, page.getByText('View measurements as a table', { exact: true })); await page.getByText('View measurements as a table', { exact: true }).click();
  await expect(page.locator('#measurement-rows')).toContainText('Missing');
  expect(await page.evaluate(() => chart_graph_partial.xAxis[0].categories)).toBeFalsy();
});

test('Great Lakes chart uses IGLD and closes with focus restored', async ({ page }) => {
  await page.goto('/'); await reveal(page, station(page, '9099064')); await station(page, '9099064').click();
  await expect(chart(page)).toHaveText('Duluth, MN');
  await expect(page.locator('.latest-reading')).toContainText('602.18 ft above IGLD');
  await expect(page.locator('#station-heading')).toHaveText('Duluth, MN');
  await expect(station(page, '9099064')).toContainText('Duluth, MN');
  await expect(page.locator('#station-summary .datum-explanation')).toContainText('rather than tide height');
  await expect(page.locator('#station-summary')).toContainText('Variation 0.06 ft');
  expect(await page.evaluate(() => chart_graph_partial.yAxis[0].axisTitle.textStr)).toBe('Lake-level elevation (ft, IGLD)');
  await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Close station details', exact: true })); await page.getByRole('button', {includeHidden:true,  name: 'Close station details', exact: true }).click();
  await expect(page.locator('#station-panel')).toBeHidden();
  await expect(station(page, '9099064')).toBeFocused();
});

test('omitted observation rows break the line across a six-hour outage', async ({ page }) => {
  let firstTimestamp;
  await page.route('**/stations/9414290/report?*', async route => {
    const response = await route.fetch(); const payload = await response.json();
    const last = payload.observations.at(-1);
    firstTimestamp = last.timestamp - 6 * 60 * 60000;
    payload.observations = [{ ...payload.observations[0], timestamp: firstTimestamp,
      time: new Date(firstTimestamp).toISOString() }, last];
    await route.fulfill({ response, json: payload });
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
  expect(await page.evaluate(() => chart_graph_partial.series[0].getColumn('y'))).toEqual([0.12, null, 0.18]);
  expect(await page.evaluate(() => chart_graph_partial.series[0].getColumn('x')))
    .toEqual([firstTimestamp, firstTimestamp + 6 * 60000, firstTimestamp + 6 * 60 * 60000]);
  expect(await page.evaluate(() => chart_graph_partial.series[0].options.connectNulls)).toBe(false);
});

test('NOAA link follows selection immediately and survives the new station failing', async ({ page }) => {
  let release; const barrier = new Promise(resolve => { release = resolve; });
  await page.route('**/stations/9099064/report?*', async route => {
    await barrier; await route.fulfill({ status: 503, json: { error: 'Station unavailable' } });
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.locator('#noaa-station-link')).toHaveAttribute('href', /id=9414290$/);
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click();
  await expect(page.locator('#report-status')).toContainText('Loading NOAA');
  await expect(page.locator('#noaa-station-link')).toHaveAttribute('href', /id=9099064$/);
  release();
  await expect(page.locator('#report-status')).toContainText('Station unavailable');
  await expect(page.locator('#noaa-station-link')).toHaveAttribute('href', /id=9099064$/);
});

test('replacing a station leaves one current chart and shareable URL', async ({ page }) => {
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click(); await expect(chart(page)).toHaveText('San Francisco, CA');
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  await expect(page.locator('#graph-partial .highcharts-container')).toHaveCount(1);
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  await expect(page).toHaveURL(/station=9099064/);
  await page.reload(); await expect(chart(page)).toHaveText('Duluth, MN');
});

test('closing during a delayed request prevents its response from reopening details', async ({ page }) => {
  let release; const barrier = new Promise(resolve => { release = resolve; });
  await page.route('**/stations/9414290/report?*', async route => {
    await barrier; await route.fulfill({ status: 503, json: { error: 'Late response' } }).catch(() => {});
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Close station details', exact: true })); await page.getByRole('button', {includeHidden:true,  name: 'Close station details', exact: true }).click(); release();
  await expect(page.locator('#station-panel')).toBeHidden();
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
});

test('an obsolete slow response cannot replace the newer selection', async ({ page }) => {
  let release; const barrier = new Promise(resolve => { release = resolve; });
  await page.route('**/stations/9414290/report?*', async route => {
    await barrier; await route.fulfill({ status: 503, json: { error: 'Old station failed' } }).catch(() => {});
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click(); await reveal(page, station(page, '9099064')); await station(page, '9099064').click();
  await expect(chart(page)).toHaveText('Duluth, MN'); release();
  await expect(page.locator('#report-status')).not.toContainText('Old station failed');
});

test('NOAA outage offers a usable retry', async ({ page }) => {
  let fail = true;
  await page.route('**/stations/9414290/report?*', route => fail ? route.fulfill({ status: 503, json: { error: 'NOAA is temporarily unavailable.' } }) : route.continue());
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(page.locator('#report-status')).toContainText('temporarily unavailable');
  await expect(page.locator('#noaa-station-link')).toHaveAttribute('href', /id=9414290$/);
  fail = false; await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Retry station data' })); await page.getByRole('button', {includeHidden:true,  name: 'Retry station data' }).click();
  await expect(chart(page)).toHaveText('San Francisco, CA');
});

test('prediction-only locations render without pretending to have live observations', async ({ page }) => {
  await page.goto('/'); await reveal(page, page.getByLabel('Show stations', { exact: true })); await page.getByLabel('Show stations', { exact: true }).selectOption('tidepredictions');
  await reveal(page, station(page, 'TWC0331')); await station(page, 'TWC0331').click(); await expect(chart(page)).toHaveText('Prediction Harbor, CA');
  await expect(page.locator('.latest-reading')).toHaveText('No water-level observation available.');
  expect(await page.evaluate(() => chart_graph_partial.series.map(s => s.name))).toEqual(['Predicted high/low events']);
  expect(await page.evaluate(() => chart_graph_partial.series[0].type)).toBe('scatter');
  await expect(page.locator('#weather-charts')).toBeHidden();
  await reveal(page, page.getByText('View measurements as a table', { exact: true })); await page.getByText('View measurements as a table', { exact: true }).click();
  await expect(page.locator('#measurement-rows')).toContainText('Predicted water level');
  await expect(page.locator('#measurement-rows')).toContainText('High');
});

test('every enabled weather product has history, while disabled sensors have no graph', async ({ page }) => {
  await page.goto('/');
  for (const id of ['9414290', '9099064']) {
    await reveal(page, station(page, id)); await station(page, id).click();
    await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
    for (const product of ['wind', 'air_temperature', 'air_pressure', 'humidity']) {
      await reveal(page, page.locator(`#weather-${product} .highcharts-container`)); await expect(page.locator(`#weather-${product} .highcharts-container`)).toBeVisible();
    }
    await expect(page.locator('#weather-water_temperature')).toHaveCount(0);
    const wind = await page.evaluate(() => {
      const c = Highcharts.charts.find(c => c?.renderTo.id === 'weather-wind');
      return { names: c.series.map(s => s.name), gusts: c.series[1].getColumn('y'),
        direction: c.series[2].getColumn('y'), directionType: c.series[2].type };
    });
    expect(wind).toEqual({ names: ['Wind speed', 'Wind gust', 'Wind direction'],
      gusts: [14, null, 14], direction: [180, 180], directionType: 'scatter' });
  }
});

test('wind gusts and direction remain graphed when sustained speed is missing', async ({ page }) => {
  await page.route('**/stations/9414290/report?*', async route => {
    const response = await route.fetch(); const payload = await response.json();
    payload.weather_series.wind.forEach(point => { point.value = null; });
    delete payload.weather.wind;
    await route.fulfill({ response, json: payload });
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await reveal(page, page.locator('#weather-wind .highcharts-container')); await expect(page.locator('#weather-wind .highcharts-container')).toBeVisible();
  expect(await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'weather-wind').series[1].getColumn('y')))
    .toEqual([14, null, 14]);
});

test('history, units, and time update existing charts without navigation or scrolling', async ({ page }) => {
  let hold = false, release; const barrier = new Promise(resolve => { release = resolve; });
  let reports = 0, navigations = 0;
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations++; });
  await page.route('**/stations/9414290/report?*', async route => {
    reports++; if (hold) await barrier; await route.continue();
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  await reveal(page, page.locator('#history-hours')); await page.locator('#history-hours').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ y: scrollY, water: chart_graph_partial.index,
    wind: Highcharts.charts.find(c => c?.renderTo.id === 'weather-wind').index,
    height: document.getElementById('station-charts').offsetHeight }));
  const initialNavigations = navigations;
  hold = true;
  await reveal(page, page.getByRole('combobox', {name:'History',  exact: true })); await page.getByRole('combobox', {name:'History',  exact: true }).selectOption('72');
  await expect(page.locator('#report-status')).toContainText('Updating station charts');
  expect(await page.evaluate(() => document.getElementById('station-charts').offsetHeight)).toBe(before.height);
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThan(2);
  release(); hold = false;
  await expect(page.locator('#graph-partial .highcharts-subtitle')).toContainText('Past 72 hours');
  await expect(page.locator('#weather-wind .highcharts-subtitle')).toContainText('Past 72 hours');
  await reveal(page, page.getByLabel('Units', { exact: true })); await page.getByLabel('Units', { exact: true }).selectOption('metric');
  await expect(page.locator('#weather-air_temperature')).toContainText('°C');
  await expect(page.locator('#weather-wind')).toContainText('m/s');
  const previousReports = reports;
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).selectOption('utc');
  expect(await page.evaluate(() => chart_graph_partial.options.time.timezone)).toBe('UTC');
  expect(await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'weather-wind').options.time.timezone)).toBe('UTC');
  expect(await page.evaluate(() => chart_graph_partial.index)).toBe(before.water);
  expect(await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'weather-wind').index)).toBe(before.wind);
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThan(2);
  expect(navigations).toBe(initialNavigations); expect(reports).toBe(previousReports);
});

test('live refresh preserves chart zoom, hidden series, table state and page position', async ({page}) => {
  await page.clock.install();
  let reports = 0, contexts = 0, nearby = 0;
  page.on('request', request => {
    if (request.url().includes('/report?')) reports++;
    if (request.url().includes('/context?')) contexts++;
    if (request.url().includes('/nearby?')) nearby++;
  });
  await page.goto('/?station=9414290');
  await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  await page.locator('#observations-table').evaluate(node => {node.open = true;});
  await reveal(page, page.getByRole('combobox', {name:'History', exact:true})); await page.getByRole('combobox', {name:'History', exact:true}).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => {
    const charts = Highcharts.charts.filter(Boolean);
    charts.forEach(chart => {
      const axis = chart.xAxis[0], {dataMin, dataMax} = axis.getExtremes();
      if (dataMax > dataMin) {axis.update({minRange: 0}, false); axis.setExtremes(dataMin + 60000, dataMax - 60000, true, false);}
    });
    chart_graph_partial.yAxis[0].setExtremes(.1, .2, true, false);
    chart_graph_partial.series[1].setVisible(false);
    Highcharts.charts.find(c=>c?.renderTo.id==='weather-wind').series.find(s=>s.options.id==='gust').setVisible(false);
    return {scroll:scrollY, charts:charts.map(c=>({id:c.renderTo.id,index:c.index,min:c.xAxis[0].userMin,max:c.xAxis[0].userMax,yMin:c.yAxis[0].userMin,yMax:c.yAxis[0].userMax,
      visible:c.series.map(s=>s.visible)}))};
  });
  await page.clock.fastForward(6 * 60000);
  await expect.poll(()=>reports).toBe(2); await expect.poll(()=>contexts).toBe(2); await expect.poll(()=>nearby).toBe(2);
  await expect(page.locator('#station-charts')).not.toHaveAttribute('aria-busy','true');
  await expect(page.locator('#station-context')).not.toContainText('Loading optional');
  const after = await page.evaluate(()=>({scroll:scrollY,charts:Highcharts.charts.filter(Boolean).map(c=>({id:c.renderTo.id,index:c.index,
    min:c.xAxis[0].userMin,max:c.xAxis[0].userMax,yMin:c.yAxis[0].userMin,yMax:c.yAxis[0].userMax,visible:c.series.map(s=>s.visible)}))}));
  expect(after).toEqual(before);
  await expect(page.locator('#observations-table')).toHaveJSProperty('open',true);
  await expect(page.getByLabel('Live updates', {exact:true})).toBeChecked();
});

test('live updates pause, skip hidden/offline tabs and catch up once on return', async ({page,context}) => {
  await page.clock.install();
  await page.addInitScript(()=>Object.defineProperty(document,'hidden',{get:()=>Boolean(window.testHidden),configurable:true}));
  let reports=0; page.on('request',r=>{if(r.url().includes('/report?')) reports++;});
  await page.goto('/?station=9099064'); await expect(chart(page)).toHaveText('Duluth, MN');
  await reveal(page, page.getByLabel('Live updates',{exact:true})); await page.getByLabel('Live updates',{exact:true}).uncheck(); await page.clock.fastForward(6*60000);
  expect(reports).toBe(1); await expect(page.locator('#live-update-status')).toContainText('paused');
  await page.evaluate(()=>{window.testHidden=true;document.dispatchEvent(new Event('visibilitychange'));});
  await reveal(page, page.getByLabel('Live updates',{exact:true})); await page.getByLabel('Live updates',{exact:true}).check(); await page.clock.fastForward(6*60000); expect(reports).toBe(1);
  await context.setOffline(true);
  await page.evaluate(()=>{window.testHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
  await page.clock.fastForward(6*60000); expect(reports).toBe(1);
  await context.setOffline(false); await expect.poll(()=>reports).toBe(2);
  await expect(page.locator('#station-charts')).not.toHaveAttribute('aria-busy','true');
  await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('online'));});
  expect(reports).toBe(2);
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Close station details'})); await page.getByRole('button', {includeHidden:true, name:'Close station details'}).click(); await page.clock.fastForward(12*60000); expect(reports).toBe(2);
});

test('a failed automatic refresh retains charts and retries at the normal cadence', async ({page}) => {
  await page.clock.install(); let reports=0,fail=false;
  await page.route('**/stations/9414290/report?*',route=>{reports++;return fail?route.fulfill({status:503,json:{error:'NOAA unavailable.'}}):route.continue();});
  await page.goto('/?station=9414290'); await expect(chart(page)).toHaveText('San Francisco, CA');
  const index=await page.evaluate(()=>chart_graph_partial.index); fail=true;
  await page.clock.fastForward(6*60000); await expect(page.locator('#report-status')).toContainText('Previous charts are still displayed');
  expect(await page.evaluate(()=>chart_graph_partial.index)).toBe(index); expect(reports).toBe(2);
  await page.clock.fastForward(60000); expect(reports).toBe(2);
  fail=false; await page.clock.fastForward(5*60000); await expect.poll(()=>reports).toBe(3);
  await expect(page.locator('#report-status')).toHaveText('Station data loaded.');
});

test('partial automatic failures retain failed streams while accepting fresh successful data', async ({page}) => {
  await page.clock.install(); let partial=false;
  await page.route('**/stations/9414290/report?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(partial){
      payload.failed_products=['observations','weather_series.wind'];
      payload.observations=[]; payload.latest=null;payload.stale=true;
      payload.weather_series.wind=[];delete payload.weather.wind;
      payload.weather_series.air_temperature.forEach(p=>{if(p.value!==null)p.value+=5;});
      payload.warnings=[{product:'water_level',message:'Temporary upstream failure'},{product:'wind',message:'Temporary upstream failure'}];
    }
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290'); await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  const before=await page.evaluate(()=>({water:chart_graph_partial.series[0].getColumn('y'),latest:document.querySelector('.latest-reading').textContent,
    wind:Highcharts.charts.find(c=>c?.renderTo.id==='weather-wind').index,
    temp:Highcharts.charts.find(c=>c?.renderTo.id==='weather-air_temperature').series[0].getColumn('y')}));
  await page.getByRole('tab',{name:'Weather',exact:true}).click();
  partial=true; await page.clock.fastForward(6*60000);
  await expect(page.locator('#report-warnings')).toContainText('Previous data for those products remain displayed');
  await expect(page.locator('#report-warnings')).toBeVisible();
  await page.getByRole('tab',{name:'Tides',exact:true}).click();
  await expect(page.locator('#report-warnings')).toBeVisible();
  expect(await page.evaluate(()=>chart_graph_partial.series[0].getColumn('y'))).toEqual(before.water);
  await expect(page.locator('.latest-reading')).toHaveText(before.latest);
  expect(await page.evaluate(()=>Highcharts.charts.find(c=>c?.renderTo.id==='weather-wind').index)).toBe(before.wind);
  expect(await page.evaluate(()=>Highcharts.charts.find(c=>c?.renderTo.id==='weather-air_temperature').series[0].getColumn('y'))).toEqual(before.temp.map(v=>v===null?null:v+5));
});

test('a legitimate empty product response clears its previous plot during automatic refresh', async ({page}) => {
  await page.clock.install();let empty=false;
  await page.route('**/stations/9414290/report?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(empty){payload.weather_series.air_temperature=[];delete payload.weather.air_temperature;payload.failed_products=[];payload.warnings=[];}
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290');await reveal(page, page.locator('#weather-air_temperature')); await expect(page.locator('#weather-air_temperature')).toBeVisible();
  empty=true;await page.clock.fastForward(6*60000);await expect(page.locator('#weather-air_temperature')).toHaveCount(0);
  await reveal(page, page.locator('#weather-wind')); await expect(page.locator('#weather-wind')).toBeVisible();
  await expect(page.locator('#report-warnings')).not.toContainText('Previous data for those products');
});

test('automatic optional-product failures keep the previous plots and offer retry', async ({page}) => {
  await page.clock.install(); let fail=false;
  await page.route('**/stations/9414290/context?*',route=>fail?route.fulfill({status:503,json:{error:'Forecast temporarily unavailable.'}}):route.continue());
  await page.goto('/?station=9414290'); await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  const index=await page.evaluate(()=>Highcharts.charts.find(c=>c?.renderTo.id==='forecast-water-level').index); fail=true;
  await page.clock.fastForward(6*60000);
  await expect(page.locator('#station-context')).toContainText('Previous data remain displayed');
  expect(await page.evaluate(()=>Highcharts.charts.find(c=>c?.renderTo.id==='forecast-water-level').index)).toBe(index);
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Retry additional products',exact:true})); await expect(page.getByRole('button', {includeHidden:true, name:'Retry additional products',exact:true})).toBeVisible();
});

test('partial optional failures retain prior forecast and buoy plots with explicit feedback', async ({page}) => {
  await page.clock.install();let fail=false;
  await page.route('**/stations/9414290/context?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(fail){payload.forecast=[];payload.failed_products=['forecast'];payload.warnings=['Water-level forecast temporarily unavailable.'];}
    await route.fulfill({response,json:payload});
  });
  await page.route('**/stations/9414290/nearby?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(fail){payload.failed_buoys=payload.buoys.map(b=>b.id);payload.buoys=[];payload.warnings=['46026 temporarily unavailable.'];}
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290');await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  await reveal(page, page.locator('#buoy-46026 > summary')); await page.locator('#buoy-46026 > summary').click();await reveal(page, page.locator('#buoy-46026-wave_height .highcharts-container')); await expect(page.locator('#buoy-46026-wave_height .highcharts-container')).toBeVisible();
  const before=await page.evaluate(()=>Highcharts.charts.filter(c=>c&&['forecast-water-level','buoy-46026-wave_height'].includes(c.renderTo.id)).map(c=>({id:c.renderTo.id,index:c.index})));
  fail=true;await page.clock.fastForward(6*60000);
  await expect(page.locator('#buoy-46026 > summary')).toContainText('Previous data (refresh failed)');
  await expect(page.locator('#station-context')).toContainText('Previous data remain displayed');
  expect(await page.evaluate(()=>Highcharts.charts.filter(c=>c&&['forecast-water-level','buoy-46026-wave_height'].includes(c.renderTo.id)).map(c=>({id:c.renderTo.id,index:c.index})))).toEqual(before);
  await expect(page.locator('#buoy-46026')).toHaveJSProperty('open',true);
});

test('successful empty optional products clear old forecast and buoy plots', async ({page}) => {
  await page.clock.install();let empty=false;
  await page.route('**/stations/9414290/context?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(empty){payload.forecast=[];payload.failed_products=[];}
    await route.fulfill({response,json:payload});
  });
  await page.route('**/stations/9414290/nearby?*',async route=>{
    const response=await route.fetch(),payload=await response.json();
    if(empty){payload.buoys=[];payload.failed_buoys=[];}
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290');await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  await reveal(page, page.locator('#buoy-46026')); await expect(page.locator('#buoy-46026')).toBeVisible();empty=true;await page.clock.fastForward(6*60000);
  await expect(page.locator('#forecast-water-level')).toHaveCount(0);await expect(page.locator('#buoy-46026')).toHaveCount(0);
});

test('a delayed automatic response cannot replace a newer selected station', async ({page}) => {
  await page.clock.install(); let count=0,release; const barrier=new Promise(resolve=>{release=resolve;});
  await page.route('**/stations/9414290/report?*',async route=>{count++;if(count===2) await barrier;await route.continue().catch(()=>{});});
  await page.goto('/?station=9414290'); await expect(chart(page)).toHaveText('San Francisco, CA');
  await page.clock.fastForward(6*60000); await expect.poll(()=>count).toBe(2);
  await reveal(page, station(page,'9099064')); await station(page,'9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  release(); await expect(page.locator('#station-heading')).toHaveText('Duluth, MN');
  await expect(page).toHaveURL(/station=9099064/);
});

test('station local time updates all charts and shared links without fetching or scrolling', async ({ page }) => {
  let reports = 0;
  page.on('request', request => { if (request.url().includes('/report?')) reports++; });
  await page.goto('/?station=9414290&zone=station');
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.locator('#station-summary')).toContainText('Times: America/Los_Angeles');
  await expect(page.locator('#catalog-status')).toContainText(' UTC');
  const catalog = await page.locator('#catalog-status').innerText();
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ y: scrollY, water: chart_graph_partial.index }));
  const count = reports;
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).selectOption('utc');
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).selectOption('station');
  const zones = await page.evaluate(() => Highcharts.charts.filter(Boolean).map(c => c.options.time.timezone));
  expect(zones.length).toBeGreaterThanOrEqual(5); expect(zones.every(z => z === 'America/Los_Angeles')).toBe(true);
  expect(await page.evaluate(() => chart_graph_partial.index)).toBe(before.water);
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThan(2);
  expect(reports).toBe(count); await expect(page).toHaveURL(/zone=station/);
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  await expect(page.locator('#station-summary')).toContainText('Times: America/Chicago');
  await expect(page.locator('#catalog-status')).toHaveText(catalog);
});

test('missing station time-zone metadata is explicit and does not break shared reports', async ({ page }) => {
  await page.route('**/stations/9414290/report?*', async route => {
    const response = await route.fetch(); const payload = await response.json();
    payload.station_timezone = null; await route.fulfill({ response, json: payload });
  });
  await page.goto('/?station=9414290&zone=station'); await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.locator('#display-zone option[value="station"]')).toBeDisabled();
  await expect(page.locator('#display-zone option[value="station"]')).toHaveText('Station local time unavailable (UTC)');
  await expect(page.locator('#station-summary')).toContainText('Times: UTC');
  await reveal(page, page.getByLabel('Time', { exact: true })); await page.getByLabel('Time', { exact: true }).selectOption('local');
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
});

test('a failed history refresh preserves the existing graphs and scroll position', async ({ page }) => {
  let fail = false;
  await page.route('**/stations/9414290/report?*', route => fail ?
    route.fulfill({ status: 503, json: { error: 'NOAA unavailable.' } }) : route.continue());
  await page.goto('/'); await reveal(page, station(page, '9414290')); await station(page, '9414290').click();
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  await reveal(page, page.locator('#history-hours')); await page.locator('#history-hours').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ y: scrollY, chart: chart_graph_partial.index }));
  fail = true; await reveal(page, page.getByRole('combobox', {name:'History',  exact: true })); await page.getByRole('combobox', {name:'History',  exact: true }).selectOption('24');
  await expect(page.locator('#report-status')).toContainText('Previous charts are still displayed');
  expect(await page.evaluate(() => chart_graph_partial.index)).toBe(before.chart);
  await expect(page.locator('#weather-charts .highcharts-container')).toHaveCount(4);
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThan(2);
});

test('station list still works if the Maps SDK fails to load', async ({ page }) => {
  await page.route('https://maps.googleapis.com/**', route => route.abort());
  await page.goto('/'); await expect(page.locator('#map-status')).toContainText('map is unavailable');
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
});

for (const control of ['Find stations near me', 'Center on your location']) {
  test(`${control} sorts nearby stations and centers the map without scrolling`, async ({ context, page }) => {
    await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 46.8, longitude: -92.1 });
    await page.goto('/');
    const button = page.getByRole('button', {includeHidden:true,  name: control, exact: true });
    await reveal(page, button); await button.scrollIntoViewIfNeeded();
    const scroll = await page.evaluate(() => window.scrollY);
    await reveal(page, button); await button.click();
    await expect(page.locator('#location-status')).toContainText('sorted by distance');
    await expect(page.locator('#map-location-status')).toContainText('sorted by distance');
    await expect(page.locator('#station-results button').first()).toHaveAttribute('data-station-id', '9099064');
    await expect(page.locator('#full_map')).toHaveAttribute('data-center', JSON.stringify({ lat: 46.8, lng: -92.1 }));
    await expect(page.locator('#full_map')).toHaveAttribute('data-zoom', '8');
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
    await expect(button).toBeEnabled();
  });
}

for (const state of ['pending', 'completed', 'newer station selection', 'pending newer station selection']) {
  const completed = ['completed', 'newer station selection'].includes(state);
  const newerSelection = state.includes('station selection');
  test(`delayed map respects ${state}`, async ({page}) => {
    let release; const barrier = new Promise(resolve => {release = resolve;});
    await page.route('https://maps.googleapis.com/**', async route => {
      await barrier; await route.fulfill({path: path.join(__dirname, 'maps-fixture.js'), contentType: 'application/javascript'});
    });
    await page.addInitScript(() => Object.defineProperty(navigator, 'geolocation', {value: {
      getCurrentPosition(success, failure) {window.finishLocation = success; window.failLocation = failure;}
    }}));
    await page.goto('/', {waitUntil: 'domcontentloaded'}); await reveal(page, station(page, '9414290')); await expect(station(page, '9414290')).toBeVisible();
    await reveal(page, page.getByRole('button', {includeHidden:true, name: 'Find stations near me', exact: true})); await page.getByRole('button', {includeHidden:true, name: 'Find stations near me', exact: true}).click();
    if (completed) await page.evaluate(() => window.finishLocation({coords: {latitude: 46.8, longitude: -92.1}}));
    if (newerSelection) {await reveal(page, station(page, '9414290')); await station(page, '9414290').click();}
    release();
    const control = page.getByRole('button', {includeHidden:true, name: 'Center on your location', exact: true});
    await reveal(page, control); await expect(control).toBeVisible();
    if (state === 'pending newer station selection') {
      await expect(control).toBeDisabled();
      await page.evaluate(() => window.finishLocation({coords: {latitude: 46.8, longitude: -92.1}}));
    }
    if (completed || newerSelection) {
      await expect(control).toBeEnabled();
      await expect(page.locator('#map-location-status')).toContainText(state === 'pending newer station selection' ? 'Keeping your selected station' : 'sorted by distance');
      const expectedCenter = newerSelection ? {lat: 37.8063, lng: -122.4659} : {lat: 46.8, lng: -92.1};
      await expect(page.locator('#full_map')).toHaveAttribute('data-center', JSON.stringify(expectedCenter));
      if (newerSelection) await expect(page.getByRole('dialog')).toContainText('San Francisco, CA');
      await expect(page.locator('#full_map')).toHaveAttribute('data-zoom', '8');
    } else {
      await expect(control).toBeDisabled();
      await expect(page.locator('#map-location-status')).toContainText('Requesting location');
      await page.evaluate(() => window.failLocation({code: 1}));
      await expect(control).toBeEnabled();
      await expect(page.locator('#map-location-status')).toContainText('was declined');
    }
  });
}

test('location requests identify this origin and wait for the existing browser permission flow', async ({ page }) => {
  await page.addInitScript(() => {
    window.locationRequests = [];
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition(success, error, options) {
        window.locationRequests.push({ origin: location.origin, options }); window.locationFailure = error;
      }
    } });
  });
  await page.goto('/'); await reveal(page, station(page, '9414290')); await expect(station(page, '9414290')).toBeVisible();
  await expect(page.locator('#location-origin')).toHaveText('127.0.0.1:3467');
  await expect(page.getByRole('button', {includeHidden:true,  name: 'Find stations near me' })).toHaveAttribute('aria-describedby', 'location-details');
  expect(await page.evaluate(() => window.locationRequests)).toEqual([]);
  await page.getByRole('button', {name:'Close station list',exact:true}).click();
  await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Center on your location', exact: true })); await page.getByRole('button', {includeHidden:true,  name: 'Center on your location', exact: true }).click();
  await expect(page.locator('#map-location-status')).toContainText('Requesting location');
  await expect(page.locator('#map-locate')).toBeDisabled();
  await expect(page.locator('#location-status')).toContainText('Requesting location for 127.0.0.1:3467');
  await expect(page.locator('#locate')).toBeDisabled();
  await page.evaluate(() => document.querySelector('#locate').dispatchEvent(new MouseEvent('click')));
  expect(await page.evaluate(() => window.locationRequests)).toEqual([{ origin: 'http://127.0.0.1:3467',
    options: { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 } }]);
  await page.evaluate(() => window.locationFailure({ code: 1 }));
  await expect(page.locator('#location-status')).toContainText('Location access for 127.0.0.1:3467 was declined');
  await expect(page.locator('#map-location-status')).toContainText('was declined');
  await expect(page.locator('#map-locate')).toBeEnabled();
  await expect(page.locator('#locate')).toBeEnabled();
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
});

for (const [code, message] of [[2, 'could not be determined'], [3, 'timed out']]) {
  test(`location failure ${code} allows retry and keeps station search usable`, async ({ page }) => {
    await page.addInitScript(code => Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(success, error) { error({ code }); }
    } }), code);
    await page.goto('/'); await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Find stations near me' })); await page.getByRole('button', {includeHidden:true,  name: 'Find stations near me' }).click();
    await expect(page.locator('#location-status')).toContainText(message);
    await expect(page.locator('#map-location-status')).toContainText(message);
    await expect(page.locator('#map-locate')).toBeEnabled();
    await expect(page.locator('#locate')).toBeEnabled();
    await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  });
}

test('browsers without a location API retain search and explain the limitation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'geolocation', { value: undefined }));
  await page.goto('/'); await reveal(page, page.getByRole('button', {includeHidden:true,  name: 'Find stations near me' })); await page.getByRole('button', {includeHidden:true,  name: 'Find stations near me' }).click();
  await expect(page.locator('#location-status')).toContainText('unavailable in this browser or connection');
  await expect(page.locator('#map-location-status')).toContainText('unavailable in this browser or connection');
  await expect(page.locator('#locate')).toBeEnabled();
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
});

async function addCommonProductsToDuluth(page) {
  await page.route('**/stations.json', async route => {
    const response=await route.fetch(),payload=await response.json();
    payload.stations.find(s=>s.station_id==='9099064').additional_products=['one_minute_water_level','ofs_water_level','flood_outlook'];
    await route.fulfill({response,json:payload});
  });
}

test('default highlights distinguish specialized sensors from common additional products', async ({page}) => {
  await addCommonProductsToDuluth(page); await page.goto('/');
  await expect(page.getByLabel('Highlight product',{exact:true})).toHaveValue('specialized');
  await expect(page.locator('#product-status')).toContainText('1 of 2');
  await expect(station(page,'9414290')).toHaveClass(/extra-products/);
  await expect(station(page,'9099064')).not.toHaveClass(/extra-products/);
  await expect(page.locator('#full_map img[src*="purple_marker"]')).toHaveCount(1);
  await expect(page.locator('#full_map img[src*="orange_marker"]')).toHaveCount(1);
});

for (const advanced of [false,true]) {
  test(`${advanced?'advanced':'legacy'} markers update colors for the chosen product and filter matches`, async ({page}) => {
    if(advanced) await page.addInitScript(()=>{window.useAdvancedMarkersFixture=true;});
    await addCommonProductsToDuluth(page); await page.goto('/');
    const pinImage = name => page.locator('#full_map').getByRole('button',{name,exact:true}).locator('img');
    await expect(pinImage('San Francisco, CA 9414290')).toHaveAttribute('src',/purple_marker/);
    await expect(pinImage('Duluth, MN 9099064')).toHaveAttribute('src',/orange_marker/);
    const purple=()=>page.locator(advanced?'.individual-pin.extra-pin':'#full_map img[src*="purple_marker"]');
    await expect(purple()).toHaveCount(1);
    await reveal(page, page.getByLabel('Highlight product',{exact:true})); await page.getByLabel('Highlight product',{exact:true}).selectOption('ofs_water_level');
    await expect(purple()).toHaveCount(2); await expect(page.locator('#highlight-legend')).toHaveText('Purple pin = water-level forecast.');
    await expect(pinImage('Duluth, MN 9099064')).toHaveAttribute('src',/purple_marker/);
    await reveal(page, page.getByLabel('Highlight product',{exact:true})); await page.getByLabel('Highlight product',{exact:true}).selectOption('visibility');
    await expect(purple()).toHaveCount(1);
    await page.getByRole('button',{name:'Close filters',exact:true}).click();
    await reveal(page, page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true}).click();
    await expect(page.locator('#result-count')).toHaveText('1 matching locations');
    await reveal(page, station(page,'9414290')); await expect(station(page,'9414290')).toBeVisible(); await expect(station(page,'9099064')).toHaveCount(0);
    await reveal(page, page.getByLabel('Highlight product',{exact:true})); await page.getByLabel('Highlight product',{exact:true}).selectOption('air_gap');
    await expect(page.locator('#result-count')).toHaveText('0 matching locations'); await expect(purple()).toHaveCount(0);
    await page.getByRole('button',{name:'Close filters',exact:true}).click();
    await reveal(page, page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true}).click();
    await expect(page.locator('#result-count')).toHaveText('2 matching locations'); await expect(purple()).toHaveCount(0);
    await reveal(page, page.getByLabel('Highlight product',{exact:true})); await page.getByLabel('Highlight product',{exact:true}).selectOption('any'); await expect(purple()).toHaveCount(2);
  });
}

test('shared station links retain product highlighting and matching-only mode', async ({page}) => {
  await page.goto('/?station=9414290&product=visibility&layer=additional');
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.getByLabel('Highlight product',{exact:true})).toHaveValue('visibility');
  await expect(page.getByLabel('Show stations',{exact:true})).toHaveValue('additional');
  await expect(page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#result-count')).toHaveText('1 matching locations');
  await reveal(page, page.getByLabel('Time',{exact:true})); await page.getByLabel('Time',{exact:true}).selectOption('utc');
  await expect(page).toHaveURL(/product=visibility/); await expect(page).toHaveURL(/layer=additional/);
});

test('stations with additional products have purple markers, labels and a discovery filter', async ({ page }) => {
  await page.goto('/'); await expect(page.locator('#result-count')).toContainText('2 matching');
  await expect(station(page, '9414290')).toHaveClass(/extra-products/);
  await expect(station(page, '9414290')).toContainText('Additional:');
  await expect(page.locator('.map-legend')).toContainText('Purple pin = specialized sensors');
  await reveal(page, page.locator('#full_map img[src*="purple_marker"]')); await expect(page.locator('#full_map img[src*="purple_marker"]')).toBeVisible();
  await reveal(page, page.getByLabel('Show stations', {exact: true})); await page.getByLabel('Show stations', {exact: true}).selectOption('additional');
  await expect(page.locator('#result-count')).toHaveText('1 matching locations');
  await expect(station(page, '9099064')).toHaveCount(0);
});

test('future planning and 30-day history update in place and retain shareable settings', async ({ page }) => {
  await page.goto('/?station=9414290'); await reveal(page, page.locator('#future-tides .highcharts-container')); await expect(page.locator('#future-tides .highcharts-container')).toBeVisible();
  const control = page.getByRole('combobox', {name:'History', exact: true}); await reveal(page, control); await control.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ y: scrollY, chart: chart_graph_partial.index }));
  await reveal(page, control); await control.selectOption('720');
  await expect(page.locator('#graph-partial .highcharts-subtitle')).toContainText('Past 720 hours');
  await reveal(page, page.getByLabel('Plan ahead', {exact: true})); await page.getByLabel('Plan ahead', {exact: true}).selectOption('720');
  await expect(page.locator('#planning-intro')).toContainText('next 30 days');
  await expect(page).toHaveURL(/future_hours=720/);
  expect(await page.evaluate(() => chart_graph_partial.index)).toBe(before.chart);
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThan(2);
  await reveal(page, page.getByLabel('Plan ahead', {exact: true})); await page.getByLabel('Plan ahead', {exact: true}).selectOption('0');
  await expect(page.locator('#future-tides')).toHaveCount(0);
});

test('observed-minus-predicted graph keeps zero differences and null gaps', async ({ page }) => {
  await page.goto('/?station=9414290');
  await reveal(page, page.locator('#tide-difference .highcharts-container')); await expect(page.locator('#tide-difference .highcharts-container')).toBeVisible();
  expect(await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'tide-difference').series[0].getColumn('y'))).toEqual([0, null, 0]);
  await reveal(page, page.getByLabel('Show stations', {exact: true})); await page.getByLabel('Show stations', {exact: true}).selectOption('tidepredictions');
  await reveal(page, station(page, 'TWC0331')); await station(page, 'TWC0331').click();
  await expect(page.locator('#departure-note')).toContainText('requires matching');
  await expect(page.locator('#tide-difference')).toHaveCount(0);
});

test('forecast, one-minute observations and flood outlooks are labelled as distinct NOAA products', async ({ page }) => {
  await page.goto('/?station=9414290');
  await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  await reveal(page, page.locator('#one-minute-water-level .highcharts-container')); await expect(page.locator('#one-minute-water-level .highcharts-container')).toBeVisible();
  await expect(page.locator('#flood-outlook')).toContainText('12.5%');
  await expect(page.locator('#flood-outlook')).toContainText('above MLLW');
  await expect(page.locator('#context-intro')).toContainText('Model guidance');
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click();
  await expect(page.locator('#context-intro')).toContainText('No water-level model forecast');
  await expect(page.locator('#forecast-water-level')).toHaveCount(0);
});

test('nearby buoy charts show instrument identity, distance and converted measurements', async ({ page }) => {
  await page.goto('/?station=9414290');
  await expect(page.locator('#buoy-46026 > summary')).toContainText('Offshore test buoy');
  await expect(page.locator('#buoy-46026 > summary')).toContainText('km away');
  await reveal(page, page.locator('#buoy-46026 > summary')); await page.locator('#buoy-46026 > summary').click();
  await reveal(page, page.locator('#buoy-46026-wave_height .highcharts-container')); await expect(page.locator('#buoy-46026-wave_height .highcharts-container')).toBeVisible();
  const value = await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'buoy-46026-wave_height').series[0].getColumn('y')[0]);
  expect(value).toBeCloseTo(8.2021, 3);
  await reveal(page, page.getByLabel('Units', {exact: true})); await page.getByLabel('Units', {exact: true}).selectOption('metric');
  await expect.poll(() => page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'buoy-46026-wave_height')?.yAxis[0].axisTitle.textStr)).toBe('m');
});

test('failed optional products leave the main report usable and can be retried independently', async ({ page }) => {
  let fail = true, mainRequests = 0;
  page.on('request', r => {if (r.url().includes('/report?')) mainRequests++;});
  await page.route('**/stations/9414290/context?*', route => fail ? route.fulfill({status: 503, json: {error: 'Forecast service unavailable'}}) : route.continue());
  await page.goto('/?station=9414290');
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.locator('#context-intro')).toContainText('Forecast service unavailable');
  fail = false; const count = mainRequests;
  await reveal(page, page.getByRole('button', {includeHidden:true, name: 'Retry additional products'})); await page.getByRole('button', {includeHidden:true, name: 'Retry additional products'}).click();
  await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  expect(mainRequests).toBe(count);
});

test('extra station sensor histories retain their own units and conditional graphs', async ({ page }) => {
  await page.route('**/stations/9414290/report?*', async route => {
    const response = await route.fetch(), payload = await response.json();
    for (const [product, value] of [['conductivity', 42], ['salinity', 32], ['specific_gravity', 1.02], ['visibility', 4], ['air_gap', 60]]) {
      payload.weather_series[product] = payload.observations.map(p => ({...p, value}));
      payload.weather[product] = payload.weather_series[product].at(-1);
    }
    await route.fulfill({response, json: payload});
  });
  await page.goto('/?station=9414290');
  await expect(page.locator('#weather-conductivity')).toContainText('mS/cm');
  await expect(page.locator('#weather-salinity')).toContainText('PSU');
  await expect(page.locator('#weather-visibility')).toContainText('nmi');
  await expect(page.locator('#weather-air_gap')).toContainText('ft');
  await expect(page.locator('#weather-specific_gravity')).not.toContainText('°F');
});


test('overlap selection preserves purple products and the one-click discovery filter', async ({page}) => {
  await page.goto('/'); await reveal(page, page.getByRole('region',{name:'Map',exact:true})); await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
  await page.evaluate(() => fixtureMap.setZoom(0));
  await reveal(page, page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true})); await page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true}).click();
  const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
  await expect(picker.locator('.spread-station.extra-products')).toHaveCount(1);
  await picker.getByRole('button',{name:'Close overlapping stations',exact:true}).click();
  const toggle=page.getByRole('button', {includeHidden:true, name:'Show matching stations only',exact:true});
  await reveal(page, toggle); await toggle.click(); await expect(picker).toHaveCount(0); await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#result-count')).toHaveText('1 matching locations');
  await reveal(page, page.locator('#full_map img[src*="purple_marker"]')); await expect(page.locator('#full_map img[src*="purple_marker"]')).toBeVisible();
  await reveal(page, toggle); await toggle.click(); await expect(page.locator('#result-count')).toHaveText('2 matching locations');
});

test('new graph tables expose measurements and follow the selected time zone', async ({page}) => {
  await page.goto('/?station=9414290');
  await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  await reveal(page, page.locator('#forecast-water-level-data > summary')); await page.locator('#forecast-water-level-data > summary').click();
  await expect(page.locator('#forecast-water-level-data tbody')).toContainText('NOAA OFS model guidance');
  await expect(page.locator('#forecast-water-level-data tbody')).toContainText('ft, MLLW');
  await reveal(page, page.getByLabel('Time', {exact: true})); await page.getByLabel('Time', {exact: true}).selectOption('utc');
  await expect(page.locator('#forecast-water-level-data caption')).toContainText('Times: UTC');
});

test('an obsolete optional response cannot paint the newly selected station', async ({page}) => {
  let release; const barrier = new Promise(resolve => {release = resolve;});
  let finished; const done = new Promise(resolve => {finished = resolve;});
  await page.route('**/stations/9414290/context?*', async route => {
    await barrier;
    await route.fulfill({json: {station_id: '9414290', units: 'english', datum: 'MLLW', fetched_at: new Date().toISOString(),
      forecast: [{time: new Date().toISOString(), timestamp: Date.now(), value: 99}], flood_outlook: [], products: [], warnings: []}});
    finished();
  });
  await page.goto('/?station=9414290'); await expect(chart(page)).toHaveText('San Francisco, CA');
  await reveal(page, station(page, '9099064')); await station(page, '9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  await expect(page.locator('#context-intro')).toContainText('No water-level model forecast');
  release(); await done;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator('#forecast-water-level')).toHaveCount(0);
  await expect(page.locator('#station-summary')).toContainText('IGLD');
});

test('hourly forecasts form a line while a missing forecast hour remains a gap', async ({page}) => {
  await page.route('**/stations/9414290/context?*', async route => {
    const response = await route.fetch(), payload = await response.json();
    const start = Date.now();
    payload.forecast = [0, 1, 3].map(hour => ({timestamp: start + hour * 3600000, value: hour}));
    await route.fulfill({response, json: payload});
  });
  await page.goto('/?station=9414290');
  await reveal(page, page.locator('#forecast-water-level .highcharts-container')); await expect(page.locator('#forecast-water-level .highcharts-container')).toBeVisible();
  expect(await page.evaluate(() => Highcharts.charts.find(c => c?.renderTo.id === 'forecast-water-level').series[0].getColumn('y'))).toEqual([0, 1, null, 3]);
  await reveal(page, page.locator('#forecast-water-level-data > summary')); await page.locator('#forecast-water-level-data > summary').click();
  await expect(page.locator('#forecast-water-level-data tbody tr')).toHaveCount(4);
});

test('optional rerenders preserve expanded table pages, calendar and keyboard focus', async ({page}) => {
  await page.route('**/stations/9414290/context?*', async route => {
    const response = await route.fetch(), payload = await response.json();
    const start = Date.now();
    payload.one_minute = Array.from({length: 1200}, (_, i) => ({timestamp: start + i * 60000, value: i}));
    await route.fulfill({response, json: payload});
  });
  await page.goto('/?station=9414290');
  const details = page.locator('#one-minute-water-level-data');
  await reveal(page, details.locator('summary')); await details.locator('summary').click();
  const more = details.getByRole('button', {includeHidden:true, name: 'Show more chart data'});
  await reveal(page, more); await more.focus(); await page.keyboard.press('Enter');
  await expect(more).toBeFocused();
  await expect(details.locator('tbody tr')).toHaveCount(1000);
  const calendar = page.locator('#planning-events details');
  await reveal(page, calendar.locator('summary')); await calendar.locator('summary').click();
  await reveal(page, page.getByLabel('Time', {exact: true})); await page.getByLabel('Time', {exact: true}).selectOption('utc');
  await expect(details.locator('tbody tr')).toHaveCount(1000);
  await expect(calendar).toHaveAttribute('open', '');
  await reveal(page, page.locator('#buoy-46026 > summary')); await page.locator('#buoy-46026 > summary').click();
  await expect(calendar).toHaveAttribute('open', '');
  await expect(details.locator('tbody tr')).toHaveCount(1000);
  await reveal(page, more); await more.focus(); await page.keyboard.press('Enter');
  await expect(details.locator('tbody tr')).toHaveCount(1200);
  await expect(details.locator('summary')).toBeFocused();
});

test('a failed units refresh clears stale flood context and product links', async ({page}) => {
  await page.route('**/stations/9414290/context?*', route => route.request().url().includes('units=metric') ?
    route.fulfill({status: 503, json: {error: 'Context unavailable'}}) : route.continue());
  await page.goto('/?station=9414290');
  await expect(page.locator('#flood-outlook')).toContainText('12.5%');
  await reveal(page, page.getByLabel('Units', {exact: true})); await page.getByLabel('Units', {exact: true}).selectOption('metric');
  await expect(page.locator('#context-intro')).toContainText('Context unavailable');
  await expect(page.locator('#flood-outlook')).toHaveCount(0);
  await expect(page.locator('#noaa-extra-products')).toHaveCount(0);
  await expect(chart(page)).toHaveText('San Francisco, CA');
});

test('main measurement pagination restores final-page focus and resets on station selection', async ({page}) => {
  await page.route('**/stations/*/report?*', async route => {
    const response = await route.fetch(), payload = await response.json();
    const start = Date.now() - 2200 * 60000;
    payload.observations = Array.from({length:2200}, (_, i) => ({...payload.observations[0], timestamp:start+i*60000, time:new Date(start+i*60000).toISOString(), value:i/100}));
    payload.predictions=[]; payload.future_predictions=[]; payload.differences=[]; payload.weather_series={}; payload.weather={};
    await route.fulfill({response,json:payload});
  });
  await page.goto('/?station=9414290'); await expect(chart(page)).toHaveText('San Francisco, CA');
  const summary=page.locator('#observations-table > summary'), more=page.locator('#more-measurements');
  await reveal(page, summary); await summary.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#observations-table')).toHaveAttribute('open','');
  await expect(page.locator('#measurement-rows tr')).toHaveCount(1000);
  await reveal(page, more); await more.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#measurement-rows tr')).toHaveCount(2000); await expect(more).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#measurement-rows tr')).toHaveCount(2200); await expect(summary).toBeFocused();
  await reveal(page, station(page,'9099064')); await station(page,'9099064').click(); await expect(chart(page)).toHaveText('Duluth, MN');
  await expect(page.locator('#observations-table')).not.toHaveAttribute('open','');
  await reveal(page, summary); await summary.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#observations-table')).toHaveAttribute('open','');
  await expect(page.locator('#measurement-rows tr')).toHaveCount(1000);
});


test('NOAA product disclosures and link focus survive unrelated optional renders', async ({page}) => {
  let release; const barrier = new Promise(resolve => {release=resolve;});
  await page.route('**/stations/9414290/nearby?*', async route => {await barrier; await route.continue();});
  await page.goto('/?station=9414290');
  const details=page.locator('#noaa-extra-products details');
  await reveal(page, details.locator('summary')); await details.locator('summary').click();
  const link=details.getByRole('link',{includeHidden:true}).first(); await reveal(page, link); await link.focus();
  release(); await expect(page.locator('#buoy-46026 > summary')).toBeAttached();
  await expect(details).toHaveAttribute('open',''); await expect(link).toBeFocused();
  await reveal(page, page.locator('#buoy-46026 > summary')); await page.locator('#buoy-46026 > summary').click();
  await expect(details).toHaveAttribute('open','');
  await reveal(page, link); await link.focus(); await reveal(page, page.getByLabel('Time',{exact:true})); await page.getByLabel('Time',{exact:true}).selectOption('utc');
  await expect(details).toHaveAttribute('open','');
});


test('overlapping stations can be searched and closed with Escape without changing zoom', async ({page}) => {
  await page.goto('/'); await reveal(page, page.getByRole('region',{name:'Map',exact:true})); await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
  await page.evaluate(() => fixtureMap.setZoom(0));
  const pin=page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true});
  await reveal(page, pin); await pin.focus(); await page.keyboard.press('Enter');
  const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
  await expect(picker.locator('.spread-station').first()).toBeFocused();
  await picker.getByRole('searchbox',{name:'Search overlapping stations'}).fill('9099064');
  await expect(picker.locator('.spread-station')).toHaveCount(1);
  await expect(picker.locator('.spread-station')).toContainText('Duluth, MN');
  await page.keyboard.press('Escape'); await expect(picker).toHaveCount(0); await expect(pin).toBeFocused();
  await expect(page.locator('#full_map')).toHaveAttribute('data-zoom','0');
  await pin.press('Enter'); await reveal(page, picker); await expect(picker).toBeVisible();
  await page.setViewportSize({width:700,height:500});
  await expect(picker).toHaveCount(0); await expect(pin).toBeFocused();
  await pin.press('Enter'); await reveal(page, picker); await expect(picker).toBeVisible();
  const search=page.getByLabel('Find a station',{exact:true}); await reveal(page, search); await search.focus();
  await expect(picker).toHaveCount(0); await expect(search).toBeFocused();
});

test('dense overlapping stations have bounded radial pages and search reaches every station', async ({page}) => {
  await page.route('**/stations.json',async route=>{
    const response=await route.fetch(), payload=await response.json();
    const base=payload.stations.find(s=>s.station_id==='9414290');
    payload.stations=Array.from({length:25},(_,i)=>({...base,station_id:String(9414290+i),station_name:`Harbor ${i}`,latitude:base.latitude,longitude:base.longitude}));
    await route.fulfill({response,json:payload});
  });
  await page.goto('/'); await expect(page.locator('#result-count')).toContainText('25 matching');
  await reveal(page, page.locator('#full_map').getByRole('button', {includeHidden:true, name:'Harbor 0, CA 9414290',exact:true})); await page.locator('#full_map').getByRole('button', {includeHidden:true, name:'Harbor 0, CA 9414290',exact:true}).click();
  const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
  await expect(picker.locator('.spread-station')).toHaveCount(6);
  await expect(picker.getByRole('status')).toHaveText('1–6 of 25');
  await reveal(page, picker.getByRole('button', {includeHidden:true, name:'Next',exact:true})); await picker.getByRole('button', {includeHidden:true, name:'Next',exact:true}).click();
  await expect(picker.getByRole('status')).toHaveText('7–12 of 25');
  await expect(picker.locator('.spread-station').first()).toBeFocused();
  const boxes=await picker.locator('.spread-station').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};}));
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)expect(boxes[i].x+boxes[i].w<=boxes[j].x||boxes[j].x+boxes[j].w<=boxes[i].x||boxes[i].y+boxes[i].h<=boxes[j].y||boxes[j].y+boxes[j].h<=boxes[i].y).toBe(true);
  await picker.getByRole('searchbox',{name:'Search overlapping stations'}).fill('Harbor 24');
  await expect(picker.locator('.spread-station')).toHaveCount(1); await expect(picker.locator('.spread-station')).toContainText('Harbor 24, CA');
  await page.evaluate(()=>fixtureMap.setCenter({lat:40,lng:-120})); await expect(picker).toHaveCount(0);
});

for(const advanced of [false,true])test(`large ${advanced?'advanced':'legacy'} catalogs draw representative real pins and keep every overlap selectable`,async({page})=>{
  await page.addInitScript(()=>{window.delayMarkerProjection=true;});
  if(advanced)await page.addInitScript(()=>{window.useAdvancedMarkersFixture=true;});
  await page.route('**/stations.json',async route=>{
    const response=await route.fetch(),payload=await response.json(),base=payload.stations.find(s=>s.station_id==='9414290');
    payload.stations=[...Array.from({length:4999},(_,i)=>({...base,station_id:String(9600000+i),station_name:`Harbor ${i}`})),base];
    await route.fulfill({response,json:payload});
  });
  await page.goto('/');await expect(page.locator('#result-count')).toHaveText('5000 matching locations');
  await expect(page.locator('#full_map button:not(#map-locate)')).toHaveCount(0);
  await page.evaluate(()=>{window.delayMarkerProjection=false;fixtureOverlay.draw();});
  const pin=page.locator('#full_map').getByRole('button',{name:'Harbor 0, CA 9600000',exact:true});
  await expect(pin).toBeVisible();await expect(page.locator('#full_map button:not(#map-locate)')).toHaveCount(1);
  await pin.click();const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
  await expect(picker.getByRole('status')).toHaveText('1–6 of 5000');
  await picker.getByRole('searchbox',{name:'Search overlapping stations'}).fill('San Francisco, CA 9414290');
  await expect(picker.locator('.spread-station')).toHaveCount(1);await picker.locator('.spread-station').click();
  await expect(chart(page)).toHaveText('San Francisco, CA');await expect(page.locator('#full_map')).toHaveAttribute('data-zoom','3');
  await expect(page.locator('#full_map').getByRole('button',{name:'San Francisco, CA 9414290',exact:true})).toBeVisible();
  await reveal(page,page.locator('#close-station'));await page.locator('#close-station').click();
  await expect(page.locator('#full_map button:not(#map-locate)')).toHaveCount(1);
  await page.locator('#station-search').fill('San Francisco, CA');
  await expect(page.locator('#result-count')).toHaveText('1 matching locations');
  await expect(station(page,'9414290')).toBeVisible();
});


test('an isolated individual pin opens its report and restores focus without zooming', async ({page}) => {
  await page.goto('/');
  const pin=page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true});
  await reveal(page, pin); await pin.focus(); await page.keyboard.press('Enter');
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.locator('.station-spread')).toHaveCount(0);
  await expect(page.locator('#full_map')).toHaveAttribute('data-zoom','3');
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Close station details'})); await page.getByRole('button', {includeHidden:true, name:'Close station details'}).click(); await expect(pin).toBeFocused();
});

test('overlapping pins across the date line remain selectable at the current zoom', async ({page}) => {
  await page.route('**/stations.json',async route=>{
    const response=await route.fetch(), payload=await response.json();
    payload.stations=payload.stations.slice(0,2).map((s,i)=>({...s,latitude:37,longitude:i ? -179.9 : 179.9}));
    await route.fulfill({response,json:payload});
  });
  await page.goto('/'); await expect(page.locator('#result-count')).toContainText('2 matching');
  await page.evaluate(()=>{fixtureMap.setCenter({lat:37,lng:180});fixtureMap.setZoom(8);});
  await reveal(page, page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true})); await page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true}).click();
  await expect(page.locator('.spread-station')).toHaveCount(2);
  await expect(page.locator('#full_map')).toHaveAttribute('data-zoom','8');
});


test('the radial picker stays within the viewport on tall maps and short screens', async ({page}) => {
  await page.setViewportSize({width:390,height:350});
  await page.goto('/'); await reveal(page, page.getByRole('region',{name:'Map',exact:true})); await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
  await page.evaluate(()=>fixtureMap.setZoom(0));
  const pin=page.locator('#full_map').getByRole('button', {includeHidden:true, name:'San Francisco, CA 9414290',exact:true});
  await reveal(page, pin); await pin.focus();
  const before=await page.evaluate(()=>scrollY);
  await page.keyboard.press('Enter');
  const picker=page.getByRole('dialog',{name:'Choose an overlapping station'});
  await reveal(page, picker); await expect(picker).toBeVisible();
  const boxes=await picker.locator('input, button').evaluateAll(nodes=>nodes.filter(n=>!n.disabled).map(n=>{const b=n.getBoundingClientRect();return{top:b.top,bottom:b.bottom,left:b.left,right:b.right};}));
  for(const box of boxes){expect(box.top).toBeGreaterThanOrEqual(0);expect(box.bottom).toBeLessThanOrEqual(350);expect(box.left).toBeGreaterThanOrEqual(0);expect(box.right).toBeLessThanOrEqual(390);}
  expect(await page.evaluate(()=>scrollY)).toBe(before);
});


test('five overlapping station choices have separate touch targets on short screens', async ({page}) => {
  await page.setViewportSize({width:390,height:350});
  await page.route('**/stations.json',async route=>{
    const response=await route.fetch(), payload=await response.json();
    const base=payload.stations.find(s=>s.station_id==='9414290');
    payload.stations=Array.from({length:5},(_,i)=>({...base,station_id:String(9414290+i),station_name:`Harbor ${i}`}));
    await route.fulfill({response,json:payload});
  });
  await page.goto('/'); await expect(page.locator('#result-count')).toContainText('5 matching');
  // Open by keyboard: the fixed fixture pin can sit under the map legend on this tiny viewport.
  // This scenario tests the five picker touch targets; separate scenarios retain actual pin clicks.
  const pin=page.locator('#full_map').getByRole('button',{name:'Harbor 0, CA 9414290',exact:true});
  await pin.focus();await pin.press('Enter');
  const choices=page.locator('.spread-station'); await expect(choices).toHaveCount(5);
  const boxes=await choices.evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};}));
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)expect(boxes[i].x+boxes[i].w<=boxes[j].x||boxes[j].x+boxes[j].w<=boxes[i].x||boxes[i].y+boxes[i].h<=boxes[j].y||boxes[j].y+boxes[j].h<=boxes[i].y).toBe(true);
});

const openHistory = async (page, first='2020-01-01', last='2020-01-02') => {
  await page.goto('/?station=9414290'); await expect(chart(page)).toHaveText('San Francisco, CA');
  await page.getByRole('tab',{name:'History',exact:true}).click();
  await page.getByLabel('Start date (UTC)',{exact:true}).fill(first);
  await page.getByLabel('End date (UTC)',{exact:true}).fill(last);
};
const loadHistory = async page => {
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).click();
  await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
};

test('historical dates load fixed-day charts without reloading, moving the map or scrolling', async ({page}) => {
  let navigations=0;page.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===page.mainFrame())navigations++;});
  await openHistory(page);const center=await page.locator('#full_map').getAttribute('data-center');
  const original=await page.evaluate(()=>chart_graph_partial.index);
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).scrollIntoViewIfNeeded();
  const scroll=await page.evaluate(()=>scrollY);await loadHistory(page);
  await expect(page.locator('#history-caption')).toContainText('2020-01-01 to 2020-01-02 · six minute · MLLW');
  expect(await page.evaluate(()=>scrollY)).toBe(scroll);expect(navigations).toBe(1);
  expect(await page.evaluate(()=>chart_graph_partial.index)).toBe(original);
  await expect(page.locator('#full_map')).toHaveAttribute('data-center',center);
  expect(await page.locator('#history-chart').evaluate(el=>Highcharts.charts.find(c=>c?.renderTo===el).series[0].options.data.some(p=>p[1]===null))).toBe(true);
  await reveal(page, page.locator('#history-table > summary')); await page.locator('#history-table > summary').click();
  await expect(page.locator('#history-rows')).toContainText('Missing');
  await expect(page).toHaveURL(/begin_date=2020-01-01/);
});

test('hourly historical CSV exports all loaded rows and safe metadata, including nulls and negative numbers', async ({page}) => {
  await openHistory(page,'2020-01-01','2020-03-31');
  await page.route('**/stations/9414290/history?*',async route=>{
    const response=await route.fetch(),data=await response.json();
    data.station.station_name='=HYPERLINK("https://example.invalid")';
    data.observations=Array.from({length:601},(_,i)=>({timestamp:Date.UTC(2020,0,1)+i*3600000,time:new Date(Date.UTC(2020,0,1)+i*3600000).toISOString(),value:i===0?-1:i===1?null:0,quality:'v',flags:'0,0'}));
    data.predictions=[];data.differences=[];await route.fulfill({json:data});
  });
  await loadHistory(page);await expect(page.locator('#history-caption')).toContainText('hourly');
  await reveal(page, page.locator('#history-table > summary')); await page.locator('#history-table > summary').click();await expect(page.locator('#history-rows tr')).toHaveCount(500);
  const downloaded=page.waitForEvent('download');await reveal(page, page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true}).click();
  const download=await downloaded;expect(download.suggestedFilename()).toContain('2020-01-01-2020-03-31-hourly.csv');
  const csv=await require('node:fs/promises').readFile(await download.path(),'utf8');
  expect(csv.split('\r\n').filter(Boolean)).toHaveLength(602);
  expect(csv).toContain('"time_utc_or_month"');expect(csv).toContain('"datum"');
  expect(csv).toContain('"\'=HYPERLINK(""https://example.invalid"")"');
  expect(csv).toContain('"2020-01-01T00:00:00.000Z","-1","v","0,0"');
  expect(csv).toContain('"2020-01-01T01:00:00.000Z","","v","0,0"');
});

test('monthly historical means retain month labels across time zones and omit invented predictions', async ({page}) => {
  await openHistory(page,'2020-01-15','2021-12-15');await loadHistory(page);
  await expect(page.locator('#history-chart .highcharts-title')).toHaveText('Monthly mean water level (MSL)');
  await expect(page.locator('#history-status')).toContainText('no tide predictions or departure calculation');
  await expect(page.locator('#history-difference-chart .highcharts-container')).toHaveCount(0);
  await reveal(page, page.locator('#history-table > summary')); await page.locator('#history-table > summary').click();await expect(page.locator('#history-rows')).toContainText('2020-01');
  await reveal(page, page.getByLabel('Time',{exact:true})); await page.getByLabel('Time',{exact:true}).selectOption('station');
  await expect(page.locator('#history-rows')).toContainText('2020-01');
  await expect(page.locator('#history-caption')).toContainText('Calendar months (no time zone conversion)');
  const options=await page.locator('#history-chart').evaluate(el=>Highcharts.charts.find(c=>c?.renderTo===el).series[0].options.data);
  expect(options.map(p=>p[1])).toEqual([0,null,3.25]);
});

test('invalid historical ranges retain prior charts and prevent exporting mismatched dates', async ({page}) => {
  await openHistory(page);await loadHistory(page);
  await page.getByLabel('End date (UTC)',{exact:true}).fill('2020-03-31');
  await expect(page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})).toBeDisabled();
  await reveal(page, page.getByLabel('Historical resolution',{exact:true})); await page.getByLabel('Historical resolution',{exact:true}).selectOption('six_minute');
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).click();
  await expect(page.locator('#history-status')).toContainText('up to 30 days');
  await expect(page.locator('#history-status')).toContainText('Previous historical charts remain');
  await expect(page.locator('#history-caption')).toContainText('2020-01-01 to 2020-01-02');
  await expect(page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})).toBeDisabled();
});

test('historical requests are cancelled when another station is selected', async ({page}) => {
  let release;const barrier=new Promise(resolve=>{release=resolve;});
  await openHistory(page);
  await page.route('**/stations/9414290/history?*',async route=>{await barrier;await route.continue().catch(()=>{});});
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).click();
  await reveal(page, station(page,'9099064')); await station(page,'9099064').click();await expect(chart(page)).toHaveText('Duluth, MN');release();
  await expect(page.locator('#history-caption')).not.toContainText('San Francisco');
  await expect(page.locator('#history-results')).toHaveAttribute('aria-busy','false');
});

test('shared historical dates reload and unit changes refresh only the historical data once', async ({page}) => {
  let requests=0;page.on('request',r=>{if(r.url().includes('/history?'))requests++;});
  await page.goto('/?station=9414290&begin_date=2020-01-01&end_date=2020-03-31&resolution=auto');
  await expect(page.locator('#history-status')).toContainText('Historical data loaded.');expect(requests).toBe(1);
  await reveal(page, page.getByLabel('Time',{exact:true})); await page.getByLabel('Time',{exact:true}).selectOption('utc');expect(requests).toBe(1);
  await reveal(page, page.getByLabel('Units',{exact:true})); await page.getByLabel('Units',{exact:true}).selectOption('metric');
  await expect(page.locator('#history-caption')).toContainText('MLLW · m ·');expect(requests).toBe(2);
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Refresh now',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Refresh now',exact:true}).click();
  await expect(page.locator('#station-charts')).not.toHaveAttribute('aria-busy','true');expect(requests).toBe(2);
});

test('empty and unavailable historical data give clear feedback without breaking current conditions', async ({page}) => {
  await openHistory(page);
  await page.route('**/history?*',route=>route.fulfill({status:503,json:{error:'NOAA is temporarily unavailable.'}}));
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).click();
  await expect(page.locator('#history-status')).toContainText('temporarily unavailable');
  await expect(chart(page)).toHaveText('San Francisco, CA');
  await expect(page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})).toBeDisabled();
  await page.unroute('**/history?*');await page.route('**/history?*',async route=>{
    const response=await route.fetch(),data=await response.json();data.observations=[];data.predictions=[];data.differences=[];await route.fulfill({json:data});
  });
  await reveal(page, page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true})); await page.getByRole('button', {includeHidden:true, name:'Load historical data',exact:true}).click();
  await expect(page.locator('#history-status')).toContainText('No historical values');
  await expect(page.locator('#history-chart .highcharts-container')).toHaveCount(0);
});

test('pending historical requests restart in new units and reject the older unit response', async ({page}) => {
  let release,english=0,metric=0;const barrier=new Promise(resolve=>{release=resolve;});
  await page.route('**/stations/9414290/history?*',async route=>{
    const units=new URL(route.request().url()).searchParams.get('units');
    if(units==='english'){english++;await barrier;}
    else metric++;
    await route.continue().catch(()=>{});
  });
  await page.goto('/?station=9414290&begin_date=2020-01-01&end_date=2020-03-31');
  await expect.poll(()=>english).toBe(1);
  await reveal(page, page.getByLabel('Units',{exact:true})); await page.getByLabel('Units',{exact:true}).selectOption('metric');await expect.poll(()=>metric).toBe(1);
  await expect(page.locator('#history-caption')).toContainText('MLLW · m ·');release();
  await expect(page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})).toBeEnabled();
  await expect(page.locator('#history-caption')).not.toContainText('MLLW · ft ·');
});

test('historical browsing and CSV remain available when current NOAA conditions fail', async ({page}) => {
  await page.route('**/stations/*/report?*',route=>route.fulfill({status:503,json:{error:'Current conditions unavailable.'}}));
  await page.goto('/?station=9414290&begin_date=2020-01-01&end_date=2020-03-31');
  await expect(page.locator('#report-status')).toContainText('Current conditions unavailable.');
  await expect(page.locator('#history-status')).toContainText('Historical data loaded.');
  await expect(page.getByRole('button', {includeHidden:true, name:'Export historical CSV',exact:true})).toBeEnabled();
  await reveal(page, page.getByLabel('Units',{exact:true})); await page.getByLabel('Units',{exact:true}).selectOption('metric');
  await expect(page.locator('#history-caption')).toContainText('MLLW · m ·');
});

test('location success before Maps is ready does not resurrect an expired map notice', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = success => success({coords:{latitude:37.8,longitude:-122.4}});
    let callback;
    Object.defineProperty(window,'initMap',{configurable:true,set(value){callback=value;},get(){return ()=>{window.startDeferredMap=callback;};}});
  });
  await page.goto('/');
  await expect(page.locator('#result-count')).toHaveText('2 matching locations');
  const locate=page.locator('#locate');await reveal(page,locate);await locate.click();
  await expect(page.locator('#location-status')).toContainText('sorted by distance');
  await page.clock.fastForward(6000);
  await page.evaluate(()=>window.startDeferredMap());
  await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible();
  await expect(page.locator('#map-location-status')).toBeHidden();
  await expect(page.locator('#location-status')).toContainText('sorted by distance');
});

test('location notice expiry resumes after focus leaves and never hides a replacement error', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=success=>success({coords:{latitude:37.8,longitude:-122.4}});});
  await page.goto('/');
  await page.locator('#map-locate').click();
  const notice=page.locator('#map-location-status');await expect(notice).toContainText('sorted by distance');await notice.focus();
  await page.clock.fastForward(6000);await expect(notice).toBeVisible();
  await page.locator('#station-search').focus();await expect(notice).toBeHidden();
  await page.locator('#map-locate').click();await notice.focus();await page.clock.fastForward(6000);
  await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=(_success,error)=>error({code:1});});
  await page.locator('#map-locate').click();await expect(notice).toContainText('was declined');
  await page.clock.fastForward(6000);await expect(notice).toBeVisible();await expect(notice).toContainText('was declined');
});
