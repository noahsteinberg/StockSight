// Only the Auth0 browser SDK handles login transactions/state/nonce validation.
// Keep recovery and verification for redirects initiated by older clients.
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
  if (operation === 'reset') {
    return 'Could not send the reset email. Try again in a moment.';
  }
  if (code === 'password_leaked') return 'This password was found in a data breach. Reset your password before signing in.';
  if (['mfa_required', 'mfa_registration_required', 'requires_verification'].includes(code)) return 'Continue on Auth0 to finish verifying your sign-in.';
  if (code === 'blocked_user') return 'This account is blocked. Use password recovery or contact support.';
  if (['unauthorized_client', 'unsupported_credential_type', 'server_error'].includes(code)) return 'Password sign-in is temporarily unavailable. Try again or continue on Auth0.';
  if (code === 'invalid_token') return 'Sign-in could not be verified. Please enter your details and try again.';
  if (['access_denied', 'invalid_grant', 'invalid_password', 'invalid_user_password'].includes(code)) return 'Check your username or email and your password, then try again.';
  return 'The old sign-in link could not finish. Choose Sign in with an existing Auth0 account below.';
}

export class AuthFlowError extends Error {}
export class AuthVerificationError extends Error {}

function accountRequestError(error, operation) {
  const message = authMessage(error, operation);
  const code = error?.code || error?.error;
  return code === 'requires_verification' ? new AuthVerificationError(message) : new Error(message);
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
