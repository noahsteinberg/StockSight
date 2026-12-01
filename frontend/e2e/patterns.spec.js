import { test, expect } from '@playwright/test';

const panel = page => page.getByRole('region', { name: 'Historical Pattern Explorer' });
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'wait' });
});
async function open(page) {
  await page.goto('/#/analysis?symbol=AAPL');
  await page.getByRole('link', { name: '21-session analysis', exact: false }).click();
  await expect(panel(page)).toContainText('12 matched periods');
}

test('Analysis links to one patterns page with horizon and inspectable examples', async ({ page }) => {
  await open(page);
  await expect(page).toHaveURL(/predictions.*horizon=21/);
  const five = panel(page).getByRole('button', { name: '5 sessions', exact: true });
  await five.click();
  await expect(five).toHaveAttribute('aria-pressed', 'true');
  await expect(five).toBeFocused();
  await expect(panel(page).getByRole('img')).toHaveAttribute('aria-label', /5 stored sessions/);
  await panel(page).locator('.pattern-examples summary').click();
  await panel(page).locator('tbody button').first().click();
  await expect(panel(page).getByRole('button', { name: 'Clear highlight' })).toBeVisible();
  await expect(panel(page).locator('tr[data-highlighted=true]')).toHaveCount(1);
  await page.reload();
  await expect(panel(page).getByRole('img')).toHaveAttribute('aria-label', /5 stored sessions/);
  await page.goto('/#/predictions?symbol=AAPL&horizon=21');
  await expect(page).toHaveURL(/predictions.*horizon=21/);
  await expect(panel(page).getByRole('img')).toHaveAttribute('aria-label', /21 stored sessions/);
});

test('replay hides current patterns; an unavailable horizon offers an explicit switch', async ({ page }) => {
  await page.goto('/#/analysis?symbol=AAPL');
  await page.getByRole('button', { name: 'Historical replay', exact: true }).click();
  await page.getByRole('button', { name: 'Start replay', exact: true }).click();
  await expect(page.locator('.analysis-patterns')).toHaveCount(0);
  await page.getByRole('button', { name: 'Exit replay', exact: true }).click();
  await page.route('**/api/stocks/*/patterns?*', async route => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ json: { ...body, status: 'unavailable', reason: 'insufficient_history',
      matched_count: 0, summary: null, points: [], matches: [] } });
  });
  await page.goto('/#/analysis?symbol=AAPL&horizon=21&patterns=1');
  await expect(panel(page)).toContainText('too few stored sessions');
  const nextHorizon = page.waitForResponse(response => response.url().includes('/patterns?horizon_sessions=5'));
  await panel(page).getByRole('button', { name: 'Try 5 sessions' }).click();
  await nextHorizon;
  await expect(page).toHaveURL(/horizon=5/);
});

test('storage errors retry and mismatched snapshots hide results', async ({ page }) => {
  let failing = true;
  await page.route('**/api/stocks/*/patterns?*', route => failing
    ? route.fulfill({ status: 503, json: {} }) : route.continue());
  await page.goto('/#/analysis?symbol=AAPL&patterns=1');
  await expect(panel(page).getByRole('alert')).toContainText('temporarily unavailable');
  failing = false;
  await panel(page).getByRole('button', { name: 'Retry patterns' }).click();
  await expect(panel(page)).toContainText('12 matched periods');
  await page.unroute('**/api/stocks/*/patterns?*');
  await page.route('**/api/stocks/*/patterns?*', async route => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), snapshot_id: 'changed-test-only' } });
  });
  await panel(page).getByRole('button', { name: 'Refresh matches' }).click();
  await expect(panel(page).getByRole('alert')).toContainText('stored history changed');
  await expect(panel(page).locator('.pattern-summary')).toHaveCount(0);
  await page.unroute('**/api/stocks/*/patterns?*');
  await panel(page).getByRole('button', { name: 'Refresh history and matches' }).click();
  await expect(panel(page)).toContainText('12 matched periods');
});

test('recommendation search leads to a stock historical-pattern view', async ({ page }) => {
  await page.goto('/#/recommendations');
  await page.getByLabel('Filter by ticker or company').fill('Apple');
  await page.getByRole('button', { name: 'Apply search' }).click();
  await expect(page.locator('.recommendation-candidate')).toHaveCount(1);
  await page.getByRole('link', { name: '5-session examples for AAPL', exact: true }).click();
  await expect(page.getByRole('img', { name: /historical paths over 5 stored sessions/ })).toBeVisible();
});

test('a changed pattern revision requires refreshing its stored snapshot', async ({ page }) => {
  await open(page);
  await page.route('**/api/stocks/*/patterns?*', async route => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ json: { ...body, snapshot_id: 'changed' } });
  });
  await panel(page).getByRole('button', { name: 'Refresh matches' }).click();
  await expect(panel(page).getByRole('alert')).toContainText('stored history changed');
  await page.unroute('**/api/stocks/*/patterns?*');
  await page.getByRole('button', { name: 'Refresh history and matches', exact: true }).click();
  await expect(panel(page)).toContainText('12 matched periods');
});

test('hovering the chart reads one period beside the median and ranges; keys and clicks highlight it', async ({ page }) => {
  await open(page);
  const chart = panel(page).getByRole('img');
  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  await page.mouse.move(box.x + box.width * .6, box.y + box.height * .4);
  const tooltip = panel(page).locator('.pattern-tooltip');
  await expect(tooltip).toContainText('sessions later');
  await expect(tooltip).toContainText('Median');
  await expect(tooltip).toContainText('Middle half');
  await expect(tooltip).toContainText('All 12 periods');
  await expect(panel(page).locator('.pattern-path.is-active')).toHaveCount(1);
  await page.mouse.click(box.x + box.width * .6, box.y + box.height * .4);
  await expect(panel(page).getByRole('button', { name: 'Clear highlight' })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(panel(page).getByRole('button', { name: 'Clear highlight' })).toBeVisible();
  await panel(page).getByRole('button', { name: 'Clear highlight' }).click();
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tooltip).toContainText('20 sessions later');
  await page.keyboard.press('Home');
  await expect(tooltip).toContainText('At the setup');
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
});

test('phone layout keeps patterns and examples inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page);
  await panel(page).locator('.pattern-examples summary').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
