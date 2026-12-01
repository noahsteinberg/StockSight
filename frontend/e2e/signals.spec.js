import { test, expect } from '@playwright/test';

test('Predictions restores historical analysis and performance still redirects', async ({ page }) => {
  await page.goto('/#/predictions?symbol=AAPL&model=1');
  await expect(page.getByRole('heading', { name: 'Historical patterns for AAPL', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /historical paths over 21 stored sessions/ })).toBeVisible();
  await page.goto('/#/performance');
  await expect(page.getByRole('heading', { name: 'Data & methodology', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#\/methodology$/);
});

test('legacy 5-session links still open the actual historical examples', async ({ page }) => {
  await page.goto('/#/predictions?symbol=AAPL&horizon=5');
  await expect(page).toHaveURL(/#\/predictions\?symbol=AAPL&horizon=5$/);
  await expect(page.getByRole('img', { name: /historical paths over 5 stored sessions/ })).toBeVisible();
});
