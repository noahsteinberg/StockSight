import { useEffect, useRef, useState } from 'react';
import { useAccount } from './auth-context.js';
import { AuthVerificationError } from './embedded-auth.js';
import StockBackdrop from './StockBackdrop.jsx';
import GoogleIcon from './GoogleIcon.jsx';
import './AuthPage.css';

export default function AuthPage({ mode }) {
  const account = useAccount();
  const heading = useRef(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [needsHostedVerification, setNeedsHostedVerification] = useState(false);
  const [notice, setNotice] = useState('');
  const [created, setCreated] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(false);
  const signup = mode === 'signup';
  const reset = mode === 'reset-password';
  const title = reset ? 'Reset password' : signup ? 'Create an account' : 'Log in';
  const busy = pending || account.pending || account.isLoading;
  const unavailable = !account.hosted;

  useEffect(() => {
    mounted.current = true;
    heading.current?.focus();
    return () => { mounted.current = false; };
  }, []);

  function continueHosted(method) {
    setError('');
    return account.loginHosted(method);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || unavailable || created || submitting.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = String(fields.get('username') ?? '').trim();
    if (!reset && !username) {
      setError(signup ? 'Enter a username.' : 'Enter your username or email.');
      setNeedsHostedVerification(false);
      form.elements.username.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    setError('');
    setNeedsHostedVerification(false);
    setNotice('');
    setShowPassword(false);
    try {
      if (reset) {
        await account.resetPassword(String(fields.get('email')).trim());
        if (mounted.current) setNotice('If an account has this recovery email, Auth0 will send a password reset link.');
      } else if (signup) {
        const password = fields.get('password');
        await account.signup({ username, password, email: String(fields.get('email') || '').trim() });
        form.elements.password.value = '';
        fields.delete('password');
        if (!mounted.current) return;
        setCreated(true);
        await account.loginWithPassword(username, password);
      } else {
        await account.loginWithPassword(username, fields.get('password'));
      }
    } catch (error) {
      if (mounted.current) {
        const needsVerification = error instanceof AuthVerificationError;
        setNeedsHostedVerification(needsVerification);
        if (reset && needsVerification) {
          setError('Auth0 needs to verify this request. Continue on Auth0 and choose Forgot password.');
        } else {
          setError(error instanceof Error && error.message ? error.message : 'Could not finish. Try again.');
        }
      }
    } finally {
      // Do not retain passwords after either success or failure.
      if (form.elements.password) form.elements.password.value = '';
      fields.delete('password');
      submitting.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return <div className="ss-page">
    <div className="ss-shell">
      <StockBackdrop />
      <main className="ss-main" id="main">
        <a className="ss-header" href="#/dashboard" aria-label="StockSight home">
          <svg className="ss-logo" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 23V9M5 23h22M10 19l6-7 5 3 7-9"/></svg>
          <span className="ss-brand">StockSight</span>
        </a>
        <section className="ss-auth" aria-labelledby="account-title">
          <div className="auth-card">
            <h1 id="account-title" ref={heading} tabIndex="-1">{title}</h1>
            <p className="subtitle">{reset ? 'Enter your recovery email. If you signed up without one, ask a StockSight administrator for help.' : 'Continue to StockSight.'}</p>
            {unavailable && <p className="auth-status" role="status">Sign-in is not configured for this environment.</p>}
            {account.isLoading && <p className="auth-status" role="status">Checking your session…</p>}
            {(error || account.error) &&
              <p className="auth-status auth-error" role="alert">{error || account.error}</p>
            }
            {needsHostedVerification && <button className="secondary auth-verify" type="button" disabled={busy || unavailable} onClick={() => continueHosted(signup ? 'signup' : 'password')}>Continue on Auth0</button>}
            {notice && <p className="auth-status" role="status">{notice}</p>}
            {created && <p className="auth-status" role="status">
              {busy ? 'Account created. Signing you in…' : <>Account created. <a href="#/login">Log in</a> to continue.</>}
            </p>}
            {!created && <form onSubmit={submit} aria-busy={Boolean(busy)}>
              {!reset && <div className="auth-field">
                <label htmlFor="username">{signup ? 'Username' : 'Username or email'}</label>
                <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" required maxLength={signup ? 128 : 254} disabled={busy || unavailable}/>
              </div>}
              {(signup || reset) && <div className="auth-field">
                <label htmlFor="email">{reset ? 'Recovery email' : 'Recovery email (optional)'}</label>
                <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" aria-describedby={signup ? 'recovery-email-hint' : undefined} required={reset} maxLength="254" placeholder="you@example.com" disabled={busy || unavailable}/>
                {signup && <p className="auth-hint" id="recovery-email-hint">Add an email so you can reset your password later.</p>}
              </div>}
              {!reset && <div className="auth-field">
                <label htmlFor="password">Password</label>
                <div className="password-control">
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} required maxLength="128" placeholder="Enter your password" disabled={busy || unavailable}/>
                  <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} disabled={busy || unavailable} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</button>
                </div>
              </div>}
              {!signup && !reset && <a className="auth-help" href="#/reset-password">Forgot password?</a>}
              <button className="primary" type="submit" disabled={busy || unavailable}>{busy ? 'Please wait…' : reset ? 'Send reset link' : signup ? 'Create account' : 'Continue'}</button>
            </form>}
            {!reset && !created && <>
              <p className="switch">{signup ? <>Already have an account? <a href="#/login">Log in</a></> : <>New to StockSight? <a href="#/signup">Create an account</a></>}</p>
              <div className="preview-divider">or</div>
              <button className="secondary" type="button" disabled={busy || unavailable} onClick={() => continueHosted('google')}><GoogleIcon/>Continue with Google</button>
            </>}
            {(!signup || (created && !busy)) && !reset && !unavailable && <details className="auth-recovery" open={Boolean(error || account.error)}>
              <summary>Trouble signing in?</summary>
              <p>Use Auth0 if your browser blocks password sign-in or your account needs verification.</p>
              <button className="secondary" type="button" disabled={busy} onClick={() => continueHosted('password')}>Continue on Auth0</button>
            </details>}
            {reset && <p className="switch"><a href="#/login">Back to log in</a></p>}
          </div>
        </section>
      </main>
      <footer className="ss-footer"><p>For education and research. Not financial advice.</p><a className="ss-back" href="#/analysis">Back to stock analysis</a></footer>
    </div>
  </div>;
}
