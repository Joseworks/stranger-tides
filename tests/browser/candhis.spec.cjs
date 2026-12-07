const {test, expect} = require('@playwright/test');
const path = require('node:path');
const pageUrl = '/?network=france&station=ronim-3&units=metric&zone=station';
const wavePath = '**/stations/ronim-3/nearby?*';
const source = 'https://candhis.cerema.fr/_public_/campagne.php?Y2FtcD0wMjkxMQ==';

test.beforeEach(async ({page}) => {
  await page.route('https://maps.googleapis.com/**', route => route.fulfill({
    path: path.join(__dirname, 'maps-fixture.js'), contentType: 'application/javascript'
  }));
});

test('Brest opens on tides and loads the attributed CANDHIS wave charts on demand', async ({page}, info) => {
  const buoyRequests = [];
  page.on('request', request => { if (request.url().includes('/ronim-3/nearby?')) buoyRequests.push(request.url()); });
  await page.goto(pageUrl);
  await expect(page.locator('#graph-partial .highcharts-container')).toBeVisible();
  expect(buoyRequests).toHaveLength(0);
  const identity = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole('tab', {name: 'Waves', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Les Pierres Noires (02911)'})).toBeVisible();
  await expect(page.locator('#candhis-heights .highcharts-legend-item')).toHaveText(['Significant wave height', 'Maximum wave height']);
  await expect(page.locator('#candhis-significant_wave_period .highcharts-container')).toBeVisible();
  await expect(page.locator('#candhis-wave_direction .highcharts-container')).toBeVisible();
  await expect(page.locator('#candhis-water_temperature .highcharts-container')).toBeVisible();
  await expect(page.locator('#nearby-buoys')).toContainText('SHOM · LOPS MARC Ifremer · DIRM NAMO');
  await expect(page.getByRole('link', {name: 'View observations at CANDHIS'})).toHaveAttribute('href', source);
  await expect(page.getByRole('link', {name: 'Open Licence 2.0', exact: true})).toBeVisible();
  expect(buoyRequests).toHaveLength(1);
  await page.locator('#candhis-heights-data summary').click();
  await expect(page.locator('#candhis-heights-data table')).toContainText('0.3048 m');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(identity);
  await page.screenshot({path: info.outputPath('candhis-brest.png')});
});

test('the source link stays available while access is pending and a failed request can be retried', async ({page}) => {
  let first = true;
  await page.route(wavePath, route => {
    if (first) {
      first = false;
      return route.fulfill({status: 503, json: {error: 'CANDHIS wave observations are temporarily unavailable.'}});
    }
    return route.fulfill({json: {status: 'awaiting_access', buoys: [{id: '02911', name: 'Les Pierres Noires',
      credit: 'CANDHIS / Cerema · SHOM · LOPS MARC Ifremer · DIRM NAMO', licence_url: 'https://www.data.gouv.fr/datasets/licence-ouverte-2-0',
      source_url: source}]}});
  });
  await page.setViewportSize({width: 320, height: 720});
  await page.goto(pageUrl + '&tab=weather');
  await expect(page.getByRole('tab', {name: 'Waves', exact: true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByText('CANDHIS wave observations are temporarily unavailable.', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Retry buoy data'}).click();
  await expect(page.getByText('Live wave charts are awaiting CANDHIS access.', {exact: true})).toBeVisible();
  await expect(page.getByRole('link', {name: 'View observations at CANDHIS'})).toHaveAttribute('href', source);
  await expect(page.locator('#nearby-buoys .highcharts-container')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
