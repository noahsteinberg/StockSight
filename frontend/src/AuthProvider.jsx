import { Auth0Provider, useAuth0 } from '@auth0/auth0-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthFlowError, completeEmbeddedLogin, embeddedCallback, passwordConnection, resetPassword } from './embedded-auth.js';
import AccountDialog from './AccountDialog.jsx';
import { AccountContext } from './auth-context.js';

const domain = import.meta.env.VITE_AUTH0_DOMAIN?.trim();
const clientId = import.meta.env.VITE_AUTH0_CLIENT_ID?.trim();
const audience = import.meta.env.VITE_AUTH0_AUDIENCE?.trim();
const configured = Boolean(domain && clientId && audience);
const guest = { status: 'guest', authenticated: false };

async function sessionRequest(options = {}) {
  const restoring = !options.method;
  const response = await fetch(restoring ? '/api/me' : '/api/auth/session', { credentials: 'same-origin', cache: 'no-store', ...options });
  if (restoring && response.status === 401) return guest;
  if (!response.ok) throw new Error('Could not restore your session. Sign in again.');
  const data = await response.json();
  if (restoring) {
    const { csrf_token, expires_at, ...user } = data;
    return { authenticated: true, status: 'authenticated', user, csrf_token, expires_at };
  }
  return { ...data, status: data.authenticated ? 'authenticated' : 'guest' };
}

function HostedSession({ children }) {
  const sdk = useAuth0();
  return <Session sdk={sdk}>{children}</Session>;
}

function Session({ children, sdk = {} }) {
  const { isAuthenticated: sdkAuthenticated, isLoading: sdkLoading, user: sdkUser,
    error: sdkError, loginWithRedirect, logout, getAccessTokenSilently } = sdk;
  const [dialog, setDialog] = useState(null);
  const generation = useRef(0);
  const submitting = useRef(false);
  const [session, setSession] = useState({ status: 'loading', authenticated: false });
  const sessionUserId = session.user?.id;
  const sessionSubject = session.user?.sub;
  const [callback, setCallback] = useState(() => {
    if (!configured) return false;
    const params = new URLSearchParams(window.location.search);
    return params.has('state') && (params.has('code') || params.has('error'));
  });
  const [expired, setExpired] = useState(false);
  const [action, setAction] = useState(null);
  const [actionError, setActionError] = useState('');
  const exchange = useRef(null);
  const restoration = useRef(null);

  useEffect(() => {
    let active = true;
    const version = generation.current;
    if (!restoration.current) {
      restoration.current = (async () => {
        if (embeddedCallback()) {
          const hash = window.location.hash;
          // Strip credentials from the address bar before any asynchronous work.
          window.history.replaceState({}, document.title, '/#/login');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
          const next = await completeEmbeddedLogin(hash);
          window.location.hash = '/dashboard';
          return next;
        }
        return sessionRequest({ signal: AbortSignal.timeout(10000) });
      })();
    }
    restoration.current.then(data => {
      if (active && generation.current === version) {
        setSession(data);
        if (data.authenticated) setDialog(null);
      }
    }).catch(error => {
      if (active && generation.current === version) setSession({ ...guest, status: 'error', error: error instanceof AuthFlowError ? error.message : 'Could not restore your session. Sign in again.' });
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!sdkAuthenticated || !sdkUser?.sub || expired || action || session.status === 'loading' || session.status === 'error') return;
    if (session.authenticated && (!callback || session.user.sub === sdkUser.sub)) return;
    let active = true;
    const version = generation.current;
    if (!exchange.current) {
      exchange.current = (async () => {
        const token = await getAccessTokenSilently();
        if (generation.current !== version) return guest;
        return sessionRequest({ method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      })();
    }
    exchange.current.then(data => {
      if (active && generation.current === version) {
        setSession(data);
        if (data.authenticated) setDialog(null);
      }
    }).catch(() => {
      if (active && generation.current === version) setSession({ ...guest, status: 'error', error: 'Could not restore your session. Sign in again.' });
    });
    return () => { active = false; };
  }, [sdkAuthenticated, sdkUser?.sub, expired, action, callback, session.status, session.authenticated, session.user?.sub, getAccessTokenSilently]);

  useEffect(() => {
    if (!session.authenticated) return;
    const timer = setTimeout(() => {
      generation.current++;
      setExpired(true);
      setSession(guest);
      setActionError('Your session expired. Sign in again.');
    }, Math.max(0, new Date(session.expires_at).getTime() - Date.now()));
    return () => clearTimeout(timer);
  }, [session.authenticated, session.expires_at]);

  useEffect(() => {
    if (!session.authenticated || action) return;
    let active = true;
    let latest = 0;
    const version = generation.current;
    async function recheck() {
      if (document.visibilityState === 'hidden') return;
      try {
        const attempt = ++latest;
        const next = await sessionRequest();
        if (!active || latest !== attempt || generation.current !== version) return;
        if (!next.authenticated) {
          setExpired(true);
          setSession(guest);
          setActionError('Your session ended. Sign in again.');
        } else if (next.user.id !== sessionUserId || next.csrf_token !== session.csrf_token) {
          setSession(next);
        }
      } catch { /* A transient outage must not manufacture a new identity. */ }
    }
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      active = false;
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [session.authenticated, sessionUserId, session.csrf_token, action]);
  const loginHosted = useCallback(async (method) => {
    generation.current++;
    setAction('login');
    setActionError('');
    setExpired(false);
    exchange.current = null;
    setSession(guest);
    try {
      const authorizationParams = method === 'google' ? { connection: 'google-oauth2' } : {
        connection: passwordConnection,
        prompt: 'login',
      };
      await loginWithRedirect({ authorizationParams, appState: { returnTo: window.location.hash } });
    } catch {
      setActionError('Could not sign in. Try again.');
    } finally { setAction(null); }
  }, [loginWithRedirect]);
  useEffect(() => {
    function dismissOnNavigation() {
      setDialog(current => current?.hash === window.location.hash ? current : null);
    }
    window.addEventListener('hashchange', dismissOnNavigation);
    return () => window.removeEventListener('hashchange', dismissOnNavigation);
  }, []);

  const login = useCallback((signup = false, { direct = false } = {}) => {
    setActionError('');
    setDialog({ mode: signup ? 'register' : 'login', direct, hash: window.location.hash });
  }, []);
  const authenticate = useCallback(async (register, fields) => {
    if (submitting.current) return;
    submitting.current = true;
    setCallback(false);
    setSession(guest);
    setExpired(true);
    const version = ++generation.current;
    setAction('native');
    setActionError('');
    try {
      const response = await fetch(register ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
        signal: AbortSignal.timeout(20000),
      });
      const data = await response.json();
      if (!response.ok) {
        const message = typeof data.detail === 'string' ? data.detail : data.detail?.message;
        return message || 'Unable to sign in. Please try again.';
      }
      if (version !== generation.current) return;
      setSession({ ...data, status: 'authenticated' });
      setExpired(false);
      setDialog(null);
    } catch {
      return 'Unable to reach StockSight. Check your connection and try again.';
    } finally {
      submitting.current = false;
      setAction(null);
    }
  }, []);
  const signOut = useCallback(async () => {
    generation.current++;
    exchange.current = null;
    setAction('logout');
    setActionError('');
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'X-CSRF-Token': session.csrf_token, 'X-Session-User': sessionUserId },
      });
      if (!response.ok) throw new Error('Session revocation failed');
      setExpired(true);
      setSession(guest);
      if (sessionSubject?.startsWith('native|') || !logout) return;
      try { await logout({ logoutParams: { returnTo: window.location.origin } }); }
      catch { setActionError('Signed out of StockSight. Auth0 sign-out did not finish.'); }
    } catch {
      setActionError('Could not sign out. Try again.');
    } finally { setAction(null); }
  }, [logout, session.csrf_token, sessionUserId, sessionSubject]);
  const currentSession = useRef(null);
  useEffect(() => { currentSession.current = session.csrf_token; }, [session.csrf_token]);
  const authorizedFetch = useCallback(async (path, options = {}) => {
    if (!path.startsWith('/api/') || !session.authenticated) throw new Error('Your session expired. Sign in again.');
    const response = await fetch(path, {
      ...options, credentials: 'same-origin', cache: 'no-store',
      headers: { ...options.headers, 'X-CSRF-Token': session.csrf_token, 'X-Session-User': sessionUserId },
    });
    if (response.status === 401 && currentSession.current === session.csrf_token) {
      setExpired(true);
      setSession(guest);
      setActionError('Your session expired or your account changed. Sign in again.');
    }
    return response;
  }, [session.authenticated, session.csrf_token, sessionUserId]);
  const authenticated = session.authenticated && action !== 'logout'
    && (!callback || (!sdkLoading && sdkAuthenticated && sdkUser?.sub === session.user.sub));
  const restoring = session.status === 'loading' || (callback && sdkLoading)
    || (sdkAuthenticated && !session.authenticated && !expired && !action && session.status !== 'error');
  const displayUser = useMemo(() => !authenticated ? undefined :
    sdkUser?.sub === sessionSubject ? sdkUser : session.profile || session.user,
  [authenticated, sdkUser, session.profile, sessionSubject, session.user]);
  const value = useMemo(() => ({
    configured: true, hosted: configured, dialogOpen: Boolean(dialog), isAuthenticated: Boolean(authenticated), isLoading: Boolean(restoring),
    user: displayUser, login, loginHosted, resetPassword, logout: signOut, authorizedFetch,
    pending: Boolean(action), error: actionError || session.error || (!authenticated && sdkError ? 'Sign-in did not finish. Try again.' : ''),
  }), [dialog, authenticated, restoring, displayUser, login, loginHosted, signOut, authorizedFetch, action, actionError, session.error, sdkError]);
  return <AccountContext.Provider value={value}>
    {children}
    {dialog && !authenticated && <AccountDialog key={dialog.mode} initialMode={dialog.mode} direct={dialog.direct} hosted={configured}
      authenticate={authenticate} close={() => setDialog(null)} />}
  </AccountContext.Provider>;
}

export default function AuthProvider({ children }) {
  if (!configured) return <Session>{children}</Session>;
  return (
    <Auth0Provider domain={domain} clientId={clientId} cacheLocation="memory"
      authorizationParams={{ redirect_uri: window.location.origin, audience, scope: 'openid profile email' }}
      onRedirectCallback={state => {
        const hash = state?.returnTo;
        window.history.replaceState({}, document.title, hash?.startsWith('#/') ? '/' + hash : '/#/dashboard');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }}>
      <HostedSession>{children}</HostedSession>
    </Auth0Provider>
  );
}
