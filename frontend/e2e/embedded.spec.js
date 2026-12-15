import { test, expect } from '@playwright/test';

for (const mode of ['login', 'signup']) {
  test(`old ${mode} links open the native dialog and never post passwords to Auth0`, async ({ page }) => {
    const embedded = [];
    page.on('request', req => {
      if (/co\/authenticate|dbconnections\/signup/.test(req.url())) embedded.push(req.url());
    });
    const signup = mode === 'signup';
    const path = signup ? '/api/auth/register' : '/api/auth/login';
    const username = 'Route' + Date.now();
    const password = 'test-only route passphrase';
    await page.goto('/#/' + mode);
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByLabel(signup ? 'Username' : 'Username or email', { exact: true }).fill(username);
    await modal.getByLabel('Password').fill(password);
    const result = page.waitForResponse(r => r.url().endsWith(path));
    await modal.locator('button[type=submit]').click();
    expect((await result).status()).toBe(signup ? 201 : 401);
    if (signup) {
      await expect(page.locator('.account-controls')).toContainText(username);
    } else {
      await expect(modal.getByRole('alert')).toContainText('Invalid username');
      await page.keyboard.press('Escape');
    }
    await expect(modal).toHaveCount(0);
    await expect(page).toHaveURL(/#\/dashboard$/);
    expect(embedded).toEqual([]);
  });
}

test('reset email is sent through Auth0 with a non-enumerating confirmation', async ({ page }) => {
  let payload;
  await page.route('https://e2e.auth0.test/dbconnections/change_password', route => {
    payload = route.request().postDataJSON();
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Request accepted.' });
  });
  await page.goto('/#/reset-password');
  await page.getByLabel('Recovery email').fill('synthetic@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If an account has this recovery email');
  expect(payload.email).toBe('synthetic@example.com');
});

test('password accounts can request recovery and sign out from Settings', async ({ page, request }) => {
  await page.route('https://e2e.auth0.test/dbconnections/change_password', route => {
    expect(route.request().postDataJSON()).toMatchObject({
      email: 'synthetic@example.com', connection: 'Username-Password-Authentication',
    });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Request accepted.' });
  });
  await page.goto('/#/login');
  await page.getByRole('button', { name: 'Sign in with an existing Auth0 account' }).click();
  await expect(page.locator('.account-controls')).toContainText('Alice Example');
  await page.getByRole('link', { name: 'Settings' }).click();
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account.getByText('Alice Example', { exact: true })).toBeVisible();
  await expect(account.getByText('StockSight password', { exact: true })).toBeVisible();
  await page.reload();
  await account.getByText('Reset password', { exact: true }).click();
  await account.getByLabel('Recovery email', { exact: true }).fill('synthetic@example.com');
  await account.getByRole('button', { name: 'Send password reset email' }).click();
  await expect(account.getByRole('status')).toContainText('If the address matches an account');
  await account.getByRole('button', { name: 'Sign out' }).click();
  await expect(account.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect((await request.get('/api/watchlist')).status()).toBe(401);
});

test('Google accounts see their sign-in method without a StockSight password reset', async ({ page }) => {
  await page.route('**/api/me', route => route.fulfill({ json: {
    id: '1', sub: 'google-oauth2|synthetic-user',
    csrf_token: 'synthetic-csrf-token', expires_at: new Date(Date.now() + 300000).toISOString(),
  } }));
  await page.route('**/api/watchlist', route => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/me/preferences', route => route.fulfill({ json: {
    saved: false, purpose: null, sectors: [], horizon: null, default_range: null, updated_at: null,
  } }));
  await page.goto('/#/settings');
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account.getByText('Google', { exact: true })).toBeVisible();
  await expect(account.getByText('Reset password', { exact: true })).toHaveCount(0);
});

test('unsolicited fragment tokens fail closed and are removed from the URL', async ({ page }) => {
  let created = false;
  await page.route('**/api/auth/session', route => {
    if (route.request().method() === 'POST') created = true;
    return route.continue();
  });
  await page.goto('/#access_token=invalid&id_token=invalid&state=untrusted');
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Sign-in could not be verified');
  expect(page.url()).toMatch(/#\/dashboard$/);
  expect(created).toBe(false);
});

test('provider callback errors offer Auth0 recovery without exposing provider details', async ({ page }) => {
  await page.goto('/#error=server_error&error_description=private-provider-details&state=failed-transaction');
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Password sign-in is temporarily unavailable. Try again or continue on Auth0.');
  await expect(page.getByRole('dialog').getByRole('alert')).not.toContainText('private-provider-details');
  await expect(page.getByRole('button', { name: 'Sign in with an existing Auth0 account' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  expect(page.url()).toMatch(/#\/dashboard$/);
});

for (const recovery of [false, true]) {
  test(`hosted password login uses PKCE from ${recovery ? 'recovery' : 'the native dialog'}`, async ({ page }) => {
    let authorization;
    await page.route('https://e2e.auth0.test/authorize**', route => {
      authorization = new URL(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<p>Hosted test challenge</p>' });
    });
    if (recovery) {
      await page.route('https://e2e.auth0.test/dbconnections/change_password', route => route.fulfill({
        status: 401, json: { code: 'requires_verification' },
      }));
      await page.goto('http://127.0.0.1:5176/#/reset-password');
      await page.getByLabel('Recovery email').fill('synthetic@example.com');
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.getByRole('alert')).toContainText('Forgot password');
      await page.getByRole('button', { name: 'Continue on Auth0' }).click();
    } else {
      await page.goto('http://127.0.0.1:5176/#/login');
      await page.getByRole('button', { name: 'Sign in with an existing Auth0 account' }).click();
    }
    await expect(page.getByText('Hosted test challenge')).toBeVisible();
    expect(authorization.searchParams.get('connection')).toBe('Username-Password-Authentication');
    expect(authorization.searchParams.get('prompt')).toBe('login');
    expect(authorization.searchParams.get('response_type')).toBe('code');
    expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorization.searchParams.get('state')).toBeTruthy();
    expect(authorization.searchParams.has('password')).toBe(false);
  });
}

test('dedicated verification page is separate from the app and ignores untrusted parents', async ({ page }) => {
  await page.goto('/cross-origin-verification.html');
  await expect(page.getByRole('status')).toContainText('used automatically');
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await page.route('**/verification-harness', route => route.fulfill({ contentType: 'text/html', body: `<p role="status">No verifier messages</p><script>addEventListener('message', () => document.querySelector('p').textContent = 'Unexpected verifier message');</script><iframe src="/cross-origin-verification.html#origin=http%3A%2F%2F127.0.0.1%3A5175"></iframe>` }));
  await page.goto('/verification-harness');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('status')).toHaveText('No verifier messages');
  await expect(page.frameLocator('iframe').getByRole('status')).toContainText('used automatically');
});

test('configured Auth0 parent can complete the SDK verifier handshake', async ({ page }) => {
  // Keep both synthetic frames on HTTPS. Loading a localhost HTTP iframe from
  // an HTTPS provider would test mixed-content protection instead of the SDK.
  await page.route('https://app.stocksight.test/**', async route => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `http://127.0.0.1:5175${url.pathname}${url.search}` });
    return route.fulfill({ response });
  });
  await page.route('https://e2e.auth0.test/verification-harness', route => route.fulfill({ contentType: 'text/html', body: `
    <p role="status">Waiting</p>
    <iframe src="https://app.stocksight.test/cross-origin-verification.html#origin=https%3A%2F%2Fe2e.auth0.test"></iframe>
    <script>
      addEventListener('message', event => {
        if (event.origin !== 'https://app.stocksight.test') return;
        if (event.data.type === 'ready') event.source.postMessage({ type: 'co_verifier_request', request: { id: 'nonexistent-synthetic-id' } }, event.origin);
        if (event.data.type === 'co_verifier_response' && event.data.response.verifier === '') document.querySelector('p').textContent = 'Verified handshake';
      });
    </script>` }));
  await page.goto('https://e2e.auth0.test/verification-harness');
  await expect(page.getByRole('status')).toHaveText('Verified handshake');
});

test('account links fit phone and desktop widths', async ({ page }) => {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['login', 'signup', 'reset-password']) {
      await page.goto('/#/' + route);
      const panel = route === 'reset-password' ? page.locator('.ss-auth') : page.getByRole('dialog');
      await expect(panel).toBeVisible();
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (route !== 'reset-password') await page.keyboard.press('Escape');
    }
  }
});

test('account navigation replaces the current form and restores the page', async ({ page }) => {
  await page.goto('/#/login');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAttribute('data-direct', 'true');
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await page.goto('/#/reset-password');
  await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#account-title')).toHaveCount(1);
  await page.getByText('Back to sign in').click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('.ss-page')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const opener = page.locator('.account-controls').getByText('Sign in', { exact: true });
  await opener.click();
  await expect(dialog).toHaveAttribute('data-direct', 'false');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
});

test('compact signup keeps the heading clear and all sign-in options reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/#/signup');
  const dialog = page.getByRole('dialog');
  const heading = await dialog.getByRole('heading').boundingBox();
  const close = await dialog.getByRole('button', { name: 'Close' }).boundingBox();
  expect(heading.x + heading.width).toBeLessThanOrEqual(close.x);
  const hosted = dialog.getByText('Sign in with an existing Auth0 account');
  await expect(hosted).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 400 });
  await hosted.scrollIntoViewIfNeeded();
  await expect(hosted).toBeInViewport({ ratio: 1 });
  await dialog.getByText('Already registered? Sign in').click();
  await expect(dialog.getByLabel('Username or email')).toBeFocused();
  await expect(dialog.getByRole('heading')).toBeInViewport();
});
