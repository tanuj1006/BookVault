'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import { BackIcon, LockIcon } from '@/components/Icons';
import BookGrid from '@/components/BookGrid';
import { api, errorText } from '@/lib/client';
import { GENRES } from '@/lib/genres';
import type { Profile } from '@/lib/types';

const TABS = [
  { id: 'shelf', label: 'Books' },
  { id: 'reading', label: 'Reading' },
  { id: 'read', label: 'Read' },
  { id: 'wishlist', label: 'Wishlist' },
] as const;

export default function UserPage() {
  const { username } = useParams<{ username: string }>();
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('shelf');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [genre, setGenre] = useState('');

  const load = useCallback(async () => {
    try {
      setP(await api<Profile>(`/api/users/${encodeURIComponent(username)}`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [username]);

  useEffect(() => {
    load();
  }, [load]);

  async function follow() {
    if (!p) return;
    setBusy(true);
    try {
      await api(`/api/users/${p.user.username}/follow`, { method: p.relation === 'none' ? 'POST' : 'DELETE' });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    const url = `${location.origin}/u/${p?.user.username}`;
    if (navigator.share) await navigator.share({ title: `@${p?.user.username} on BookVault`, url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
    }
  }

  if (!p) {
    return (
      <div className="page">
        <Link href="/feed" className="btn btn-secondary"><BackIcon size={18} /> Friends</Link>
        <p className={error ? 'error' : 'note'} style={{ marginTop: 16 }}>{error ?? 'Loading…'}</p>
      </div>
    );
  }

  const inTab = p.books.filter((b) => (tab === 'shelf' ? b.status !== 'wishlist' : b.status === tab));
  const genres = GENRES.filter((g) => inTab.some((b) => b.categories[0] === g));
  const shown = genre ? inTab.filter((b) => b.categories.includes(genre)) : inTab;
  const followLabel = p.relation === 'following' ? 'Following' : p.relation === 'requested' ? 'Requested' : p.followsMe ? 'Follow back' : 'Follow';

  return (
    <div className="page">
      <header className="lib-head">
        <Link href="/feed" className="icon-btn" aria-label="Back to friends"><BackIcon size={20} /></Link>
        <Avatar name={p.user.name} username={p.user.username} size={52} />
        <div className="lib-head-text">
          <h1 className="lib-title">{p.user.name ? `${p.user.name}'s library` : `@${p.user.username}`}</h1>
          <div className="lib-sub">
            @{p.user.username} · {p.counts.books} {p.counts.books === 1 ? 'book' : 'books'} · {p.counts.followers} followers
            {p.followsMe && !p.isMe && ' · Follows you'}
          </div>
        </div>
      </header>
      {p.user.bio && <p className="bio"><span className="bio-text">{p.user.bio}</span></p>}

      <div className="profile-actions">
        {p.isMe ? (
          <Link href="/settings" className="btn btn-secondary">Edit profile</Link>
        ) : (
          p.user.privacy !== 'private' && (
            <button className={`btn ${p.relation === 'none' ? 'btn-primary' : 'btn-secondary'}`} onClick={follow} disabled={busy}>
              {followLabel}
            </button>
          )
        )}
        <button className="btn btn-secondary" onClick={share}>{copied ? 'Link copied' : 'Share profile'}</button>
      </div>

      {error && <p className="error">{error}</p>}

      {!p.isMe && p.canView && p.inCommon > 0 && (
        <p className="banner banner-ok">You both own {p.inCommon} {p.inCommon === 1 ? 'book' : 'books'}.</p>
      )}

      {!p.canView ? (
        <div className="empty card">
          <LockIcon size={36} />
          <h2>{p.user.privacy === 'private' ? 'This library is private' : 'Follow to see this library'}</h2>
          <p className="note">
            {p.user.privacy === 'private'
              ? `@${p.user.username} keeps their books to themselves.`
              : p.relation === 'requested'
                ? `Your request is waiting for @${p.user.username} to approve it.`
                : `When @${p.user.username} approves your request, you'll see their books here.`}
          </p>
        </div>
      ) : (
        <>
          <div className="shelf-tools">
            <div className="segmented fit" role="tablist" aria-label="Books">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setGenre(''); }}>
                  {t.label}<span className="count-small">{p.books.filter((b) => (t.id === 'shelf' ? b.status !== 'wishlist' : b.status === t.id)).length}</span>
                </button>
              ))}
            </div>
            {genres.length > 1 && (
              <>
                <label htmlFor="genre" className="sr-only">Genre</label>
                <select id="genre" className="select-pill" value={genre} onChange={(e) => setGenre(e.target.value)}>
                  <option value="">Every genre</option>
                  {genres.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="note" style={{ padding: '24px 4px' }}>Nothing here yet.</p>
          ) : (
            <BookGrid books={shown} badge={(b) => (b.status === 'reading' ? (b.progress ? `${b.progress}%` : 'Reading') : null)} />
          )}
        </>
      )}
    </div>
  );
}
