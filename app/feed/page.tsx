'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import Cover from '@/components/Cover';
import { SearchIcon, StarIcon } from '@/components/Icons';
import { api, coverSrc, errorText, timeAgo } from '@/lib/client';
import type { FeedItem, PublicUser } from '@/lib/types';

type Found = PublicUser & { relation: 'none' | 'requested' | 'following'; books: number };

function FindPeople() {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.replace(/^@/, '').length < 2) {
      setFound(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setFound((await api<{ users: Found[] }>(`/api/users?q=${encodeURIComponent(term)}`)).users);
      } catch {
        setFound([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="section">
      <div className="search-pill">
        <SearchIcon size={18} />
        <label htmlFor="people" className="sr-only">Find people by @username or name</label>
        <input id="people" className="input" type="search" placeholder="Find friends by @username or name" autoCapitalize="none"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {found && (
        <div className="people card" style={{ padding: 8, gap: 2 }}>
          {found.length === 0 && <p className="note">No one found. Check the spelling of their @username.</p>}
          {found.map((u) => (
            <Link key={u.id} href={`/u/${u.username}`} className="person">
              <Avatar name={u.name} username={u.username} size={44} />
              <span className="person-text">
                <strong>@{u.username}</strong>
                <span>{u.name} · {u.books} books</span>
              </span>
              <span className="person-rel">{u.relation === 'following' ? 'Following' : u.relation === 'requested' ? 'Requested' : 'View'}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Post({ item }: { item: FeedItem & { haveIt?: boolean } }) {
  const [state, setState] = useState<'idle' | 'busy' | 'added' | 'error'>(item.haveIt ? 'added' : 'idle');
  const b = item.book;

  async function wish() {
    setState('busy');
    try {
      await api(`/api/books/${b.id}/copy`, { method: 'POST' });
      setState('added');
    } catch {
      setState('error');
    }
  }

  return (
    <article className="post">
      <header className="post-head">
        <Link href={`/u/${item.user.username}`}><Avatar name={item.user.name} username={item.user.username} size={36} /></Link>
        <div>
          <Link href={`/u/${item.user.username}`}><strong style={{ fontWeight: 800 }}>{item.user.name || item.user.username}</strong></Link>{' '}
          {item.kind === 'finished' ? 'finished a book' : 'added a book'}
        </div>
        <span className="note" style={{ fontSize: 'calc(12px * var(--fs))' }}>{timeAgo(item.at)}</span>
      </header>
      <Link href={`/book/${b.id}`} className="post-body">
        <div className="post-cover"><Cover title={b.title} authors={b.authors} src={coverSrc(b)} /></div>
        <div className="post-text">
          <strong>{b.title}</strong>
          <span className="note">{b.authors.join(', ')}</span>
          {item.kind === 'finished' && !!b.rating && (
            <span className="stars stars-static" role="img" aria-label={`${b.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} size={16} filled={n <= b.rating!} />)}
            </span>
          )}
          {b.notes && <span className="post-quote">“{b.notes.slice(0, 160)}{b.notes.length > 160 ? '…' : ''}”</span>}
        </div>
      </Link>
      <div className="post-actions">
        <button className="btn btn-primary" onClick={wish} disabled={state === 'busy' || state === 'added'}>
          {state === 'added' ? 'On your shelf or wishlist' : state === 'error' ? 'Try again' : '+ Wishlist'}
        </button>
      </div>
    </article>
  );
}

export default function FeedPage() {
  const [data, setData] = useState<{ friends: PublicUser[]; items: FeedItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ friends: PublicUser[]; items: FeedItem[] }>('/api/feed')
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, []);

  return (
    <div className="page page-narrow">
      <div className="page-head"><h1>Friends</h1></div>

      <div className="friends-row" aria-label="People you follow">
        <button type="button" className="friend" style={{ border: 0, background: 'none', padding: 0 }} onClick={() => document.getElementById('people')?.focus()}>
          <span className="friend-add" aria-hidden="true">+</span>
          <span>Find</span>
        </button>
        {data?.friends.map((u) => (
          <Link key={u.id} href={`/u/${u.username}`} className="friend">
            <span className="friend-ring"><Avatar name={u.name} username={u.username} size={52} /></span>
            <span>{u.name?.split(' ')[0] || u.username}</span>
          </Link>
        ))}
      </div>

      <FindPeople />

      {error && <p className="banner">{error}</p>}
      {!data && !error && <p className="note">Loading…</p>}

      {data && data.items.length === 0 && (
        <div className="empty card" style={{ marginTop: 12 }}>
          <h2>{data.friends.length ? 'Nothing new yet' : 'Follow friends to see their books'}</h2>
          <p className="note">
            Ask friends for their @username, or share yours from{' '}
            <Link href="/settings#share" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>Settings</Link>.
          </p>
        </div>
      )}

      <div className="feed">
        {data?.items.map((item) => <Post key={item.id} item={item} />)}
      </div>
    </div>
  );
}
