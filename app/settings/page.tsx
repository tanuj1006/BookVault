'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import AppearanceCard from '@/components/AppearanceCard';
import Avatar from '@/components/Avatar';
import { ShareIcon } from '@/components/Icons';
import { api, errorText, logout, useMe } from '@/lib/client';
import { PRIVACY_LABEL, type Me, type Privacy, type PublicUser } from '@/lib/types';

type Lists = { requests: PublicUser[]; followers: PublicUser[]; following: PublicUser[]; requested: PublicUser[] };

export default function SettingsPage() {
  const { data, setData, reload } = useMe();
  const [form, setForm] = useState({ name: '', bio: '' });
  const [lists, setLists] = useState<Lists | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (data) setForm({ name: data.me.name, bio: data.me.bio ?? '' });
  }, [data?.me.name, data?.me.bio]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadLists = useCallback(async () => {
    try {
      setLists(await api<Lists>('/api/follows'));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    loadLists();
  }, [loadLists]);

  async function save(patch: Partial<Me> & { currentPassword?: string; newPassword?: string }, done = 'Saved') {
    setError(null);
    setMsg(null);
    try {
      const r = await api<{ me: Me }>('/api/me', { method: 'PATCH', json: patch });
      if (data) setData({ ...data, me: r.me });
      setMsg(done);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }

  if (!data) return <div className="page"><p className="note">Loading…</p></div>;
  const me = data.me;
  const link = typeof window === 'undefined' ? '' : `${location.origin}/u/${me.username}`;

  async function share() {
    if (navigator.share) await navigator.share({ title: `@${me.username} on BookVault`, url: link }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(link);
      setCopied(true);
    }
  }

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>Profile</h1>
        <button className="btn btn-secondary" onClick={logout}>Log out</button>
      </div>
      {msg && <p className="banner banner-ok" role="status">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <section className="card settings-card" id="share">
        <div className="share-head">
          <Avatar name={me.name} username={me.username} size={64} />
          <div style={{ minWidth: 0 }}>
            <h2>@{me.username}</h2>
            <p className="note">Friends find you by this username, or with your link.</p>
          </div>
        </div>
        <div className="searchbar">
          <label htmlFor="link" className="sr-only">Your profile link</label>
          <input id="link" className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="btn btn-primary" onClick={share}><ShareIcon size={18} /> {copied ? 'Copied' : 'Share'}</button>
        </div>
        <p className="note">Until BookVault is online (the hosting step), this link only works on your home Wi-Fi.</p>
      </section>

      <AppearanceCard />

      <section className="card settings-card">
        <h2>About you</h2>
        <div className="field">
          <label htmlFor="name">Name</label>
          <input id="name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="bio">Bio</label>
          <textarea id="bio" className="input" style={{ minHeight: 80 }} maxLength={160} placeholder="What you like to read"
            value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </div>
        <button className="btn btn-primary" onClick={() => save({ name: form.name, bio: form.bio })}>Save</button>
      </section>

      <section className="card settings-card">
        <h2>Who can see my shelf</h2>
        <div className="options">
          {(Object.keys(PRIVACY_LABEL) as Privacy[]).map((p) => (
            <label key={p} className={`option${me.privacy === p ? ' is-on' : ''}`}>
              <input type="radio" name="privacy" checked={me.privacy === p} onChange={() => save({ privacy: p }, 'Privacy updated')} />
              <span><strong>{PRIVACY_LABEL[p].label}</strong><span className="note">{PRIVACY_LABEL[p].sub}</span></span>
            </label>
          ))}
        </div>
        <h3>What others see</h3>
        <label className="switch-row">
          <span>Ratings</span>
          <input type="checkbox" role="switch" checked={me.showRatings} onChange={(e) => save({ showRatings: e.target.checked })} />
        </label>
        <label className="switch-row">
          <span>Notes and quotes</span>
          <input type="checkbox" role="switch" checked={me.showNotes} onChange={(e) => save({ showNotes: e.target.checked })} />
        </label>
        <p className="note">Room and shelf locations, and who you lent books to, are never shown to anyone.</p>
      </section>

      <section className="card settings-card" id="people">
        <h2>People</h2>
        <div className="people-links">
          {lists && lists.requests.length > 0 && (
            <Link href="/people?tab=requests" className="people-link">Follow requests <span className="count">{lists.requests.length}</span></Link>
          )}
          <Link href="/people?tab=followers" className="people-link">Followers <b>{lists?.followers.length ?? data.counts.followers}</b></Link>
          <Link href="/people?tab=following" className="people-link">Following <b>{lists?.following.length ?? data.counts.following}</b></Link>
        </div>
      </section>

      <section className="card settings-card">
        <h2>Change password</h2>
        <div className="row-2">
          <div className="field">
            <label htmlFor="pw-cur">Current password</label>
            <input id="pw-cur" className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="pw-new">New password</label>
            <input id="pw-new" className="input" type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </div>
        </div>
        <button className="btn btn-secondary" disabled={!pw.current || pw.next.length < 8}
          onClick={async () => { if (await save({ currentPassword: pw.current, newPassword: pw.next }, 'Password changed')) setPw({ current: '', next: '' }); }}>
          Change password
        </button>
      </section>

      <section className="card settings-card">
        <h2>Your data</h2>
        <div className="form-actions">
          <a className="btn btn-secondary" href="/api/export?format=csv" download>Download CSV</a>
          <a className="btn btn-secondary" href="/api/export?format=json" download>Download backup</a>
        </div>
      </section>
    </div>
  );
}
