import { test, expect } from '@playwright/test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';
import process from 'node:process';

async function mockSuccessfulPasswordLogin(page, request, onPasswordLogin) {
  const proof = await (await request.get('/api/test/identity?user=alice')).json();
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  await page.route('https://e2e.auth0.test/.well-known/jwks.json', route => route.fulfill({ json: { keys: [{ ...jwk, kid: 'provider-test-key', use: 'sig', alg: 'RS256' }] } }));
  await page.route('https://e2e.auth0.test/co/authenticate', route => {
    onPasswordLogin(route.request().postDataJSON());
    return route.fulfill({ json: { login_ticket: 'synthetic-ticket', co_id: 'synthetic-co', co_verifier: 'synthetic-verifier' } });
  });
  await page.route('https://e2e.auth0.test/authorize**', route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('response_type')).toBe('token id_token');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('nonce')).toBeTruthy();
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'provider-test-key', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      iss: 'https://e2e.auth0.test/', aud: 'test-only-client', sub: 'auth0|alice',
      iat: now, exp: now + 300, nonce: url.searchParams.get('nonce'), preferred_username: 'test-username',
      at_hash: createHash('sha256').update(proof.access_token).digest().subarray(0, 16).toString('base64url'),
    })).toString('base64url');
    const signature = sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
    const fragment = new URLSearchParams({ access_token: proof.access_token, id_token: `${header}.${payload}.${signature}`, state: url.searchParams.get('state'), token_type: 'Bearer', expires_in: '300' });
    return route.fulfill({ status: 302, headers: { location: `${url.searchParams.get('redirect_uri')}/#${fragment}` }, body: '' });
  });
  return proof.access_token;
}

for (const mode of ['login', 'signup']) {
  test(`${mode} establishes the existing HttpOnly app session and opens the dashboard`, async ({ page, request }) => {
    const username = 'test-username';
    const password = 'Synthetic-only!789';
    const events = [];
    await page.route('https://e2e.auth0.test/dbconnections/signup', route => {
      const payload = route.request().postDataJSON();
      expect(payload).toMatchObject({ username, password, connection: 'Username-Password-Authentication' });
      expect(payload).not.toHaveProperty('email');
      expect(payload).not.toHaveProperty('client_secret');
      events.push('signup');
      return route.fulfill({ status: 200, json: { username } });
    });
    const accessToken = await mockSuccessfulPasswordLogin(page, request, payload => {
      expect(payload).toMatchObject({ username, password, realm: 'Username-Password-Authentication' });
      events.push('login');
    });
    await page.goto(`/#/${mode}`);
    await page.getByLabel(mode === 'signup' ? 'Username' : 'Username or email', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: mode === 'signup' ? 'Create account' : 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(events).toEqual(mode === 'signup' ? ['signup', 'login'] : ['login']);
    expect(page.url()).toMatch(/#\/dashboard$/);
    const cookie = (await page.context().cookies()).find(cookie => cookie.name === 'stocksight_session');
    expect(cookie.httpOnly).toBe(true);
    const stored = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' '));
    expect(stored.includes(accessToken)).toBe(false);
    expect(stored.includes(password)).toBe(false);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
}

// Actual Auth0.js, with the remote Auth0 HTTP boundary intercepted. No real users.
test('successful signup with a blocked auto-login offers recovery without another signup', async ({ page }) => {
  let signupCount = 0, loginCount = 0;
  await page.route('https://e2e.auth0.test/dbconnections/signup', route => {
    signupCount++;
    return route.fulfill({ status: 200, json: { username: 'test-username' } });
  });
  await page.route('https://e2e.auth0.test/co/authenticate', route => {
    loginCount++;
    return route.fulfill({ status: 403, json: { error: 'requires_verification' } });
  });
  await page.goto('/#/signup');
  await page.getByLabel('Username', { exact: true }).fill('test-username');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('finish verifying your sign-in');
  await expect(page.getByRole('status')).toContainText('Account created');
  await expect(page.getByRole('button', { name: 'Create account', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue on Auth0' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Log in', exact: true })).toHaveAttribute('href', '#/login');
  expect(signupCount).toBe(1);
  expect(loginCount).toBe(1);
  expect((await page.context().cookies()).some(cookie => cookie.name === 'stocksight_session')).toBe(false);
});

for (const { label, status = 400, response, message } of [
  {
    label: 'a confirmed duplicate username',
    response: { code: 'username_exists' },
    message: 'That username is already taken. Choose a different one or log in.',
  },
  {
    label: 'a generic signup rejection',
    response: { code: 'invalid_signup' },
    message: 'Try a different username, or log in if you already have an account.',
  },
  {
    label: 'a generic email rejection',
    response: { code: 'invalid_signup', data: { identifierType: 'email' } },
    message: 'Try a different email address, or log in if you already have an account.',
  },
  {
    label: 'an Auth0 outage',
    status: 503,
    response: {},
    message: 'Account creation is temporarily unavailable. Try again in a moment.',
  },
]) {
  test(`signup guides recovery after ${label} without starting auto-login`, async ({ page }) => {
    let startedLogin = false;
    await page.route('https://e2e.auth0.test/co/authenticate', route => {
      startedLogin = true;
      return route.abort();
    });
    await page.route('https://e2e.auth0.test/dbconnections/signup', route => route.fulfill({
      status, json: response,
    }));
    await page.goto('/#/signup');
    await page.getByLabel('Username', { exact: true }).fill('test-username');
    await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page.getByLabel('Username', { exact: true })).toHaveValue('test-username');
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Create account', exact: true })).toBeEnabled();
    expect(startedLogin).toBe(false);
  });
}

test('password login uses cross-origin Auth0 and safely displays rejection', async ({ page }) => {
  let payload;
  await page.route('https://e2e.auth0.test/co/authenticate', route => {
    payload = route.request().postDataJSON();
    return route.fulfill({ status: 403, json: { error: 'invalid_user_password', error_description: 'DO NOT DISPLAY RAW PROVIDER DETAILS' } });
  });
  await page.goto('/#/login');
  await page.getByLabel('Username or email', { exact: true }).fill('synthetic@example.com');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Check your username or email and your password');
  await expect(page.getByRole('alert')).not.toContainText('DO NOT DISPLAY');
  expect(payload.realm).toBe('Username-Password-Authentication');
  expect(payload.username).toBe('synthetic@example.com');
  expect(payload).not.toHaveProperty('client_secret');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  await expect(page.getByRole('button', { name: 'Continue with Auth0 sign-in' })).toHaveCount(0);
});

test('sign-in rejects a whitespace-only identifier before calling Auth0', async ({ page }) => {
  let requests = 0;
  await page.route('https://e2e.auth0.test/co/authenticate', route => {
    requests++;
    return route.abort();
  });
  await page.goto('/#/login');
  const identifier = page.getByLabel('Username or email', { exact: true });
  await identifier.fill('   ');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter your username or email.');
  await expect(identifier).toBeFocused();
  expect(requests).toBe(0);
});

test('reset email is sent through Auth0 with a non-enumerating confirmation', async ({ page }) => {
  let payload;
  await page.route('https://e2e.auth0.test/dbconnections/change_password', route => {
    payload = route.request().postDataJSON();
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Request accepted.' });
  });
  await page.goto('/#/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Recovery email').fill('synthetic@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If an account has this recovery email');
  expect(payload.email).toBe('synthetic@example.com');
});

test('password accounts can request recovery and sign out from Settings', async ({ page, request }) => {
  await mockSuccessfulPasswordLogin(page, request, () => {});
  await page.route('https://e2e.auth0.test/dbconnections/change_password', route => {
    expect(route.request().postDataJSON()).toMatchObject({
      email: 'synthetic@example.com', connection: 'Username-Password-Authentication',
    });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Request accepted.' });
  });
  await page.goto('/#/login');
  await page.getByLabel('Username or email', { exact: true }).fill('test-username');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account.getByText('test-username', { exact: true })).toBeVisible();
  await expect(account.getByText('StockSight password', { exact: true })).toBeVisible();
  await page.reload();
  await account.getByText('Reset password', { exact: true }).click();
  await account.getByLabel('Recovery email', { exact: true }).fill('synthetic@example.com');
  await account.getByRole('button', { name: 'Send password reset email' }).click();
  await expect(account.getByRole('status')).toContainText('If the address matches an account');
  await account.getByRole('button', { name: 'Sign out' }).click();
  await expect(account.getByRole('link', { name: 'Sign in' })).toBeVisible();
  expect((await request.get('/api/watchlist')).status()).toBe(401);
});

test('Google accounts see their sign-in method without a StockSight password reset', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: {
    authenticated: true, user: { id: 1, sub: 'google-oauth2|synthetic-user' },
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
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Sign-in could not be verified');
  expect(page.url()).toMatch(/#\/login$/);
  expect(created).toBe(false);
});

test('provider callback errors offer Auth0 recovery without exposing provider details', async ({ page }) => {
  await page.goto('/#error=server_error&error_description=private-provider-details&state=failed-transaction');
  await expect(page.getByRole('alert')).toHaveText('Password sign-in is temporarily unavailable. Try again or continue on Auth0.');
  await expect(page.getByRole('alert')).not.toContainText('private-provider-details');
  await expect(page.getByRole('button', { name: 'Continue on Auth0' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  expect(page.url()).toMatch(/#\/login$/);
});

test('password verification sends the user to the hosted database connection with PKCE', async ({ page }) => {
  await page.route('https://e2e.auth0.test/co/authenticate', route => route.fulfill({
    status: 403, json: { error: 'mfa_registration_required' },
  }));
  let authorization;
  await page.route('https://e2e.auth0.test/authorize**', route => {
    authorization = new URL(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<p>Hosted test challenge</p>' });
  });
  await page.goto('http://127.0.0.1:5176/#/login');
  const hosted = page.getByRole('button', { name: 'Continue on Auth0' });
  await expect(hosted).toBeHidden();
  await page.getByText('Trouble signing in?').click();
  await expect(hosted).toBeVisible();
  await page.getByText('Trouble signing in?').click();
  await page.getByLabel('Username or email', { exact: true }).fill('test-username');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('finish verifying your sign-in');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await hosted.click();
  await expect(page.getByText('Hosted test challenge')).toBeVisible();
  expect(authorization.searchParams.get('connection')).toBe('Username-Password-Authentication');
  expect(authorization.searchParams.get('prompt')).toBe('login');
  expect(authorization.searchParams.get('response_type')).toBe('code');
  expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
  expect(authorization.searchParams.get('state')).toBeTruthy();
  expect(authorization.searchParams.has('password')).toBe(false);
});

for (const signup of [true, false]) {
  test(`blocked ${signup ? 'signup' : 'reset'} offers the matching hosted Auth0 path`, async ({ page }) => {
    const endpoint = signup ? 'signup' : 'change_password';
    await page.route(`https://e2e.auth0.test/dbconnections/${endpoint}`, route => route.fulfill({
      status: 401, json: { code: 'requires_verification' },
    }));
    let authorization;
    await page.route('https://e2e.auth0.test/authorize**', route => {
      authorization = new URL(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<p>Hosted test challenge</p>' });
    });
    await page.goto(`http://127.0.0.1:5176/#/${signup ? 'signup' : 'reset-password'}`);
    if (signup) {
      await page.getByLabel('Username', { exact: true }).fill('test-username');
      await expect(page.getByLabel('Recovery email (optional)')).toHaveAccessibleDescription('Add an email so you can reset your password later.');
      await page.getByLabel('Password', { exact: true }).fill('Synthetic-only!789');
    } else {
      await expect(page.getByText(/ask a StockSight administrator/)).toBeVisible();
      await page.getByLabel('Recovery email', { exact: true }).fill('synthetic@example.com');
    }
    await page.getByRole('button', { name: signup ? 'Create account' : 'Send reset link', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText(signup ? 'create your account' : 'choose Forgot password');
    await page.getByRole('button', { name: 'Continue on Auth0' }).click();
    await expect(page.getByText('Hosted test challenge')).toBeVisible();
    expect(authorization.searchParams.get('connection')).toBe('Username-Password-Authentication');
    expect(authorization.searchParams.get('screen_hint')).toBe(signup ? 'signup' : null);
    expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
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

test('local account routes fit desktop and mobile without animation', async ({ page }) => {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['login', 'signup', 'reset-password']) {
      await page.goto(`/#/${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await page.locator('.ss-chart').first().evaluate(el => getComputedStyle(el).animationName)).toBe('none');
      if (process.env.STOCKSIGHT_VISUAL_QA === '1' && ((width === 1440 && route === 'login') || (width === 390 && route === 'signup'))) {
        await expect(page.getByRole('button', { name: route === 'login' ? 'Continue' : 'Create account', exact: true })).toBeEnabled();
        await page.screenshot({ path: `../.local-data/embedded-${route}-${width}.png`, fullPage: true });
      }
    }
  }
});
