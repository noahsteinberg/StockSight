import { test, expect } from '@playwright/test';

test('old model destinations now lead to useful research pages', async ({ page }) => {
  await page.goto('/#/predictions?symbol=AAPL&model=1');
  await expect(page.getByRole('heading', { name: 'Stock recommendations', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#\/recommendations\?symbol=AAPL$/);
  await page.goto('/#/performance');
  await expect(page.getByRole('heading', { name: 'Data & methodology', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#\/methodology$/);
});

test('legacy 5-session links still open the actual historical examples', async ({ page }) => {
  await page.goto('/#/predictions?symbol=AAPL&horizon=5');
  await expect(page).toHaveURL(/#\/analysis\?symbol=AAPL&horizon=5&patterns=1$/);
  await expect(page.getByRole('img', { name: /historical paths over 5 stored sessions/ })).toBeVisible();
});
