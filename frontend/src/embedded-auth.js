// Only the Auth0 browser SDK handles login transactions/state/nonce validation.
// Passwords go directly to Auth0; StockSight receives only a verified API token.
const domain = import.meta.env.VITE_AUTH0_DOMAIN?.trim();
const clientID = import.meta.env.VITE_AUTH0_CLIENT_ID?.trim();
const audience = import.meta.env.VITE_AUTH0_AUDIENCE?.trim();
export const passwordConnection = import.meta.env.VITE_AUTH0_DATABASE_CONNECTION?.trim() || 'Username-Password-Authentication';
let client;

export async function webAuth() {
  if (!client) client = import('auth0-js').then(({ default: auth0 }) => new auth0.WebAuth({
    domain, clientID, audience, redirectUri: window.location.origin,
    responseType: 'token id_token', scope: 'openid profile email',
  }));
  return client;
}

export function embeddedCallback(hash = window.location.hash) {
  if (hash.startsWith('#/')) return false;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.has('access_token') || params.has('id_token') || (params.has('error') && params.has('state'));
}

export function authMessage(error, operation = 'login') {
  const code = error?.code || error?.error;
  if (['too_many_attempts', 'too_many_requests'].includes(code)) return 'Too many attempts. Wait a few minutes before trying again.';
  if (operation === 'signup') {
    const identifier = error?.data?.identifierType;
    if (code === 'username_exists' || (code === 'user_exists' && identifier === 'username')) {
      return 'That username is already taken. Choose a different one or log in.';
    }
    if (code === 'user_exists' && identifier === 'email') {
      return 'That email address is already in use. Try a different email address or log in.';
    }
    if (code === 'invalid_signup' || code === 'user_exists') {
      const field = identifier === 'email' ? 'email address' : 'username';
      return `Try a different ${field}, or log in if you already have an account.`;
    }
    if (code === 'password_dictionary_error') return 'This password is too common. Try a longer phrase made of unrelated words.';
    if (code === 'password_no_user_info_error') return 'Choose a password without your username or email.';
    if (['password_strength_error', 'invalid_password'].includes(code)) return 'Try a longer password or a phrase made of unrelated words.';
    if (code === 'requires_verification') return 'Auth0 needs to verify this request. Continue on Auth0 to create your account.';
    if (['unauthorized_client', 'unsupported_credential_type', 'server_error'].includes(code)) return 'Account creation is temporarily unavailable. Try again in a moment.';
    return 'Could not create the account. Check your details and password, or try signing in if you already have an account.';
  }
  if (operation === 'reset') {
    return 'Could not send the reset email. Try again in a moment.';
  }
  if (code === 'password_leaked') return 'This password was found in a data breach. Reset your password before signing in.';
  if (['mfa_required', 'mfa_registration_required', 'requires_verification'].includes(code)) return 'Continue on Auth0 to finish verifying your sign-in.';
  if (code === 'blocked_user') return 'This account is blocked. Use password recovery or contact support.';
  if (['unauthorized_client', 'unsupported_credential_type', 'server_error'].includes(code)) return 'Password sign-in is temporarily unavailable. Try again or continue on Auth0.';
  if (code === 'invalid_token') return 'Sign-in could not be verified. Please enter your details and try again.';
  if (['access_denied', 'invalid_grant', 'invalid_password', 'invalid_user_password'].includes(code)) return 'Check your username or email and your password, then try again.';
  return 'Your browser could not complete password sign-in. Try again or continue on Auth0.';
}

export class AuthFlowError extends Error {}
export class AuthVerificationError extends Error {}

function accountRequestError(error, operation) {
  const message = authMessage(error, operation);
  const code = error?.code || error?.error;
  return code === 'requires_verification' ? new AuthVerificationError(message) : new Error(message);
}

export async function passwordLogin(username, password) {
  const auth = await webAuth();
  return new Promise((resolve, reject) => {
    // Successful cross-origin login navigates to the callback. Never use ROPG.
    auth.login({ realm: passwordConnection, username, password }, error => error ? reject(new Error(authMessage(error))) : resolve());
  });
}

export async function signup({ username, password, email }) {
  // The tenant permits username-only accounts. Auth0.js's older signup wrapper
  // requires email, so use Auth0's public signup endpoint for flexible identifiers.
  const response = await fetch(`https://${domain}/dbconnections/signup`, {
    method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientID, connection: passwordConnection, username, password, ...(email ? { email } : {}) }),
  }).catch(() => { throw new Error('Could not confirm that your account was created. Try logging in first, or try creating the account again.'); });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw accountRequestError(response.status >= 500 ? { code: 'server_error' } : error, 'signup');
  }
}

export async function resetPassword(email) {
  const auth = await webAuth();
  return new Promise((resolve, reject) => auth.changePassword({ connection: passwordConnection, email }, error =>
    error ? reject(accountRequestError(error, 'reset')) : resolve()));
}

export async function completeEmbeddedLogin(hash) {
  const auth = await webAuth();
  const result = await new Promise((resolve, reject) => auth.parseHash({ hash }, (error, result) => {
    if (error) reject(new AuthFlowError(authMessage(error)));
    else if (!result?.accessToken) reject(new AuthFlowError('Sign-in could not be verified. Please try again.'));
    else resolve(result);
  }));
  // The backend independently verifies signature, issuer, audience and expiry.
  // Tokens never enter application storage or a user-controlled identity field.
  const response = await fetch('/api/auth/session', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${result.accessToken}` },
  });
  if (!response.ok) throw new AuthFlowError('Your login was verified, but StockSight could not start your session. Please try again.');
  const session = await response.json();
  if (!session.authenticated) throw new Error('Sign-in could not be verified. Start again.');
  const claims = result.idTokenPayload;
  const profile = claims && claims.sub === session.user?.sub
    ? { sub: claims.sub, preferred_username: claims.preferred_username, name: claims.name }
    : undefined;
  return { ...session, status: 'authenticated', profile };
}
