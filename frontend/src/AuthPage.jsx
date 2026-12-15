import { useEffect, useRef, useState } from 'react';
import { useAccount } from './auth-context.js';
import { AuthVerificationError } from './embedded-auth.js';
import StockBackdrop from './StockBackdrop.jsx';
import './AuthPage.css';

export default function AuthPage() {
  const account = useAccount();
  const heading = useRef(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [needsHostedVerification, setNeedsHostedVerification] = useState(false);
  const [notice, setNotice] = useState('');
  const submitting = useRef(false);
  const mounted = useRef(false);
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
    if (busy || unavailable || submitting.current) return;
    const email = new FormData(event.currentTarget).get('email').trim();
    submitting.current = true;
    setPending(true);
    setError('');
    setNotice('');
    setNeedsHostedVerification(false);
    try {
      await account.resetPassword(email);
      if (mounted.current) setNotice('If an account has this recovery email, Auth0 will send a password reset link.');
    } catch (error) {
      if (mounted.current) {
        const challenge = error instanceof AuthVerificationError;
        setNeedsHostedVerification(challenge);
        setError(challenge ? 'Auth0 needs to verify this request. Continue on Auth0 and choose Forgot password.' : 'Could not send the reset email. Try again in a moment.');
      }
    } finally {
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
            <h1 id="account-title" ref={heading} tabIndex="-1">Reset password</h1>
            <p className="subtitle">Enter your Auth0 recovery email. If you signed up without one, ask a StockSight administrator for help.</p>
            {unavailable && <p className="auth-status" role="status">Sign-in is not configured for this environment.</p>}
            {account.isLoading && <p className="auth-status" role="status">Checking your session…</p>}
            {(error || account.error) &&
              <p className="auth-status auth-error" role="alert">{error || account.error}</p>
            }
            {needsHostedVerification && <button className="secondary auth-verify" type="button" disabled={busy || unavailable} onClick={() => continueHosted('password')}>Continue on Auth0</button>}
            {notice && <p className="auth-status" role="status">{notice}</p>}
            <form onSubmit={submit} aria-busy={Boolean(busy)}>
              <div className="auth-field">
                <label htmlFor="email">Recovery email</label>
                <input id="email" name="email" type="email" autoComplete="email" required maxLength="254" disabled={busy || unavailable}/>
              </div>
              <button className="primary" type="submit" disabled={busy || unavailable}>{busy ? 'Please wait…' : 'Send reset link'}</button>
            </form>
            <p className="switch"><a href="#/login">Back to sign in</a></p>
          </div>
        </section>
      </main>
      <footer className="ss-footer"><p>For education and research. Not financial advice.</p><a className="ss-back" href="#/analysis">Back to stock analysis</a></footer>
    </div>
  </div>;
}
