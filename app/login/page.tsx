'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckIcon } from '@/components/Icons';
import { PRIVACY_LABEL, type Privacy } from '@/lib/types';

function LoginForm() {
  const params = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [privacy, setPrivacy] = useState<Privacy>('followers');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState<{ ok: boolean; reason: string | null } | null>(null);

  // Live "is this username free?" check while signing up.
  useEffect(() => {
    if (mode !== 'signup' || username.trim().length < 3) {
      setAvailable(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/auth/signup?username=${encodeURIComponent(username)}`);
        const b = await r.json();
        setAvailable({ ok: b.available, reason: b.reason });
      } catch {
        setAvailable(null);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [username, mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'login' ? { username, password } : { username, name, password, privacy }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error ?? `Something went wrong (${r.status})`);
      const next = params.get('next');
      location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
    } catch (err) {
      setError(err instanceof TypeError ? "Can't reach the BookVault server." : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-inner">
        <div className="login-fan" aria-hidden="true">
          <div className="fan-left" />
          <div className="fan-right" />
          <div className="fan-mid"><b>Every book, in its place</b><span>BookVault</span></div>
        </div>
        <h1 className="login-title">BookVault</h1>
        <p className="login-line">Know every book you own and where it lives.</p>

        <form className="card login-card" onSubmit={submit}>
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(null); }}>Log in</button>
            <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => { setMode('signup'); setError(null); }}>Create account</button>
          </div>

          <div className="field">
            <label htmlFor="username">{mode === 'login' ? 'Username' : 'Username (friends find you with this)'}</label>
            <div className="input input-affix">
              <span aria-hidden="true">@</span>
              <input id="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required
                value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))} />
              {mode === 'signup' && available?.ok && <span className="ok" aria-label="Available"><CheckIcon size={18} /></span>}
            </div>
            {mode === 'signup' && available && (
              <span className={available.ok ? 'hint-ok' : 'error'}>{available.ok ? 'Available.' : available.reason}</span>
            )}
          </div>

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor="name">Name</label>
              <input id="name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}

          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" className="input" type="password" required minLength={mode === 'signup' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
            {mode === 'signup' && <span className="note">At least 8 characters.</span>}
          </div>

          {mode === 'signup' && (
            <div className="field">
              <span className="label">Who can see my library</span>
              <div className="chips">
                {(Object.keys(PRIVACY_LABEL) as Privacy[]).map((p) => (
                  <button type="button" key={p} className="chip" aria-pressed={privacy === p} onClick={() => setPrivacy(p)}>
                    {PRIVACY_LABEL[p].label}
                  </button>
                ))}
              </div>
              <span className="note">{PRIVACY_LABEL[privacy].sub}. Where your books are kept is never shown to anyone.</span>
            </div>
          )}

          {error && <p className="error" role="alert">{error}</p>}

          <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create my library'}
          </button>
        </form>

        {mode === 'login' && <p className="login-foot">Forgot it? Ask whoever runs your BookVault to reset it.</p>}
      </div>
    </div>
  );
}
export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
