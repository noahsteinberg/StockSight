import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAccount } from './auth-context.js';
import GoogleIcon from './GoogleIcon.jsx';
import './AuthPage.css';

export default function AccountDialog({ initialMode, hosted, authenticate, close }) {
  const account = useAccount();
  const [register, setRegister] = useState(initialMode === 'register');
  const [error, setError] = useState('');
  const dialog = useRef(null);
  const title = register ? 'Create account' : 'Sign in';
  const busy = account.pending;

  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      requestAnimationFrame(() => {
        if (document.querySelector('dialog[open]')) return;
        const target = opener?.isConnected && !opener.disabled && opener !== document.body
          ? opener : document.querySelector('.account-controls button');
        target?.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => {
    dialog.current.querySelector('input')?.focus();
  }, [register]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const message = await authenticate(register, fields);
    if (message) setError(message);
  }

  return <dialog className="ss-auth account-dialog" ref={dialog} aria-labelledby="account-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="auth-card">
      <button type="button" aria-label="Close" className="dialog-close" onClick={close}>×</button>
      <h2 id="account-title">{register ? 'Create an account' : title}</h2>
      {(error || account.error) && <p role="alert" className="auth-status auth-error">{error || account.error}</p>}
      <form onSubmit={submit} aria-busy={busy}>
        {register && <div className="auth-field">
          <label htmlFor="account-name">Name</label>
          <input id="account-name" name="name" autoComplete="name" required maxLength={80} disabled={busy}/>
        </div>}
        <div className="auth-field">
          <label htmlFor="account-email">Email</label>
          <input id="account-email" name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy}/>
        </div>
        <div className="auth-field">
          <label htmlFor="account-password">Password</label>
          <input key={title} id="account-password" name="password" type="password" maxLength={128}
            autoComplete={register ? 'new-password' : 'current-password'} required disabled={busy}
            minLength={register ? 15 : 1} aria-describedby={register ? 'password-rule' : undefined}/>
          {register && <p id="password-rule" className="auth-hint">Use at least 15 characters.</p>}
        </div>
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Please wait…' : title}</button>
      </form>
      <button type="button" className="mode-link" disabled={busy}
        onClick={() => { setRegister(!register); setError(''); }}>
        {register ? 'Already registered? Sign in' : 'Create account'}
      </button>
      {hosted && <>
        <div className="preview-divider">or</div>
        <button className="secondary" type="button" disabled={busy} onClick={() => account.loginHosted('google')}>
          <GoogleIcon/>Continue with Google
        </button>
        <button type="button" className="mode-link" disabled={busy} onClick={() => account.loginHosted('password')}>
          Sign in with an existing Auth0 account
        </button>
      </>}
    </div>
  </dialog>;
}
