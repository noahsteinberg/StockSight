import { test, expect } from '@playwright/test';
import { recommendationFixture, comparisonFixture } from '../tests/recommendation-fixture.js';

test('Analysis links open Predictions with the stock, horizon, graphs and reload state', async ({ page }) => {
  await page.goto('/#/analysis?symbol=AAPL');
  await page.getByRole('link', { name: '5-session analysis ↗', exact: true }).click();
  await expect(page).toHaveURL(/#\/predictions\?symbol=AAPL&horizon=5$/);
  await expect(page.getByRole('heading', { name: 'Historical patterns for AAPL', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /historical paths over 5 stored sessions/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Historical patterns', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '21 sessions', exact: true }).click();
  await expect(page).toHaveURL(/horizon=21$/);
  await expect(page.getByRole('img', { name: /historical paths over 21 stored sessions/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: /historical paths over 21 stored sessions/ })).toBeVisible();
  const picker = page.getByLabel('Choose a stock', { exact: true });
  const view = page.getByRole('button', { name: 'View patterns', exact: true });
  await expect(view).toBeDisabled();
  await picker.fill('  aapl  ');
  await expect(view).toBeDisabled();
  await picker.press('Enter');
  await expect(page).toHaveURL(/symbol=AAPL&horizon=21$/);
  await picker.fill('');
  await expect(view).toBeDisabled();
  await picker.fill('bad ticker!');
  await expect(view).toBeDisabled();
  await picker.fill('MSFT');
  await expect(view).toBeEnabled();
  await page.getByRole('button', { name: 'View patterns', exact: true }).click();
  await expect(page).toHaveURL(/symbol=MSFT&horizon=21$/);
  await expect(page.getByRole('alert')).toContainText('unavailable');
  await expect(view).toBeDisabled();
  await page.getByLabel('Choose a stock', { exact: true }).fill('Apple');
  await page.getByRole('option').filter({ hasText: 'AAPL' }).click();
  await expect(page.getByRole('img', { name: /historical paths over 21 stored sessions/ })).toBeVisible();
});

test('recommendation text, controls and table stay inside padded panels at narrow and wide widths', async ({ page }) => {
  await page.route('**/api/compare?*', route => route.fulfill({ json: comparisonFixture() }));
  await page.route('**/api/recommendations?*', route => {
    const body = recommendationFixture({ method: new URL(route.request().url()).searchParams.get('method') });
    body.items[0].name = 'A company with a deliberately long descriptive name that must wrap inside the stock column';
    return route.fulfill({ json: body });
  });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#/compare?symbols=AAPL,MSFT');
    const panel = page.getByRole('region', { name: 'Which stock stands out?' });
    await expect(panel.locator('.recommendation-verdict')).toBeVisible();
    for (const method of ['momentum', 'variability']) {
      const select = panel.getByLabel('Recommend by');
      await select.selectOption(method);
      const dimensions = await select.evaluate(el => {
        const style = getComputedStyle(el);
        const context = document.createElement('canvas').getContext('2d');
        context.font = style.font;
        return { available: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), text: context.measureText(el.selectedOptions[0].text).width };
      });
      expect(dimensions.available).toBeGreaterThanOrEqual(dimensions.text);
    }
    expect(await panel.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(16);
    const box = await panel.boundingBox();
    for (const selector of ['.recommendation-heading', '.recommendation-context', '.recommendation-controls', '.recommendation-compare-table']) {
      const content = await panel.locator(selector).boundingBox();
      expect(content.x).toBeGreaterThanOrEqual(box.x + 15);
      expect(content.x + content.width).toBeLessThanOrEqual(box.x + box.width - 15);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
