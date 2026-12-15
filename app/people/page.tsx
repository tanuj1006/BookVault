'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import { BackIcon, SearchIcon } from '@/components/Icons';
import { api, errorText, useMe } from '@/lib/client';
import type { PublicUser } from '@/lib/types';

type Lists = { requests: PublicUser[]; followers: PublicUser[]; following: PublicUser[]; requested: PublicUser[] };
type Tab = 'followers' | 'following' | 'requests';
type Sheet = { kind: 'remove' | 'unfollow'; user: PublicUser } | null;

const EMPTY: Record<Tab, { title: string; text: string }> = {
  followers: { title: 'Followers', text: "You'll see everyone who follows you here." },
  following: { title: 'Following', text: "When you follow people, you'll see them here." },
  requests: { title: 'Follow requests', text: 'When people ask to follow you, you can approve them here.' },
};

function PeopleInner() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = (['followers', 'following', 'requests'].includes(params.get('tab') ?? '') ? params.get('tab') : 'followers') as Tab;
  const { data: me } = useMe();
  const [lists, setLists] = useState<Lists | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);

  const load = useCallback(async () => {
    try {
      setLists(await api<Lists>('/api/follows'));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // Close the sheet with Escape.
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  async function run(username: string, fn: () => Promise<unknown>) {
    setBusy(username);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  const answer = (action: 'accept' | 'decline' | 'remove', username: string) =>
    run(username, () => api('/api/follows', { method: 'POST', json: { action, username } }));
  const follow = (username: string) => run(username, () => api(`/api/users/${username}/follow`, { method: 'POST' }));
  const unfollow = (username: string) => run(username, () => api(`/api/users/${username}/follow`, { method: 'DELETE' }));

  const followingIds = new Set(lists?.following.map((u) => u.id));
  const requestedIds = new Set(lists?.requested.map((u) => u.id));
  // Following tab also lists requests you've sent that are still waiting.
  const rows: PublicUser[] = !lists ? [] : tab === 'following' ? [...lists.following, ...lists.requested] : lists[tab];
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((u) => u.username.includes(needle) || u.name.toLowerCase().includes(needle)) : rows;

  const setTab = (t: Tab) => {
    setQ('');
    router.replace(`/people?tab=${t}`, { scroll: false });
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'followers', label: `${lists?.followers.length ?? me?.counts.followers ?? 0} followers` },
    { id: 'following', label: `${lists?.following.length ?? me?.counts.following ?? 0} following` },
  ];
  if ((lists?.requests.length ?? 0) > 0 || tab === 'requests') tabs.push({ id: 'requests', label: `Requests${lists?.requests.length ? ` ${lists.requests.length}` : ''}` });

  return (
    <div className="page page-narrow people-page">
      <header className="people-top">
        <button type="button" className="icon-btn" onClick={() => (history.length > 1 ? router.back() : router.push('/'))} aria-label="Back">
          <BackIcon size={20} />
        </button>
        <h1>{me ? `@${me.me.username}` : ''}</h1>
        <span className="icon-btn-space" />
      </header>

      <div className="people-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {rows.length > 0 && (
        <div className="search-pill people-search">
          <SearchIcon size={18} />
          <label htmlFor="people-q" className="sr-only">Search</label>
          <input id="people-q" className="input" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {!lists ? (
        <p className="note people-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="people-empty">
          <span className="people-empty-ring" aria-hidden>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><circle cx="17.5" cy="9" r="2.5" /><path d="M16.5 14.6c2.5.2 4.3 2 5 4.9" /></svg>
          </span>
          <h2>{EMPTY[tab].title}</h2>
          <p className="note">{EMPTY[tab].text}</p>
          {tab !== 'requests' && <Link href="/feed" className="btn btn-primary">Find friends</Link>}
        </div>
      ) : shown.length === 0 ? (
        <p className="note people-empty">No one matches “{q}”.</p>
      ) : (
        <ul className="people-list">
          {shown.map((u) => {
            const pending = tab === 'following' && requestedIds.has(u.id);
            const followBack = tab === 'followers' && !followingIds.has(u.id) && !requestedIds.has(u.id) && u.privacy !== 'private';
            const waiting = busy === u.username;
            return (
              <li key={u.id} className="people-row">
                <div className="people-who">
                  <Link href={`/u/${u.username}`} tabIndex={-1} aria-hidden>
                    <Avatar name={u.name} username={u.username} size={52} />
                  </Link>
                  <span className="people-text">
                    <strong>
                      <Link href={`/u/${u.username}`}>{u.username}</Link>
                      {followBack && (
                        <>
                          {' · '}
                          <button type="button" className="people-inline" disabled={waiting} onClick={() => follow(u.username)}
                            aria-label={`Follow ${u.username} back`}>
                            Follow
                          </button>
                        </>
                      )}
                    </strong>
                    <Link href={`/u/${u.username}`} tabIndex={-1}>{u.name}</Link>
                  </span>
                </div>
                {tab === 'requests' ? (
                  <span className="people-actions">
                    <button type="button" className="pbtn pbtn-main" disabled={waiting} onClick={() => answer('accept', u.username)}>Confirm</button>
                    <button type="button" className="pbtn" disabled={waiting} onClick={() => answer('decline', u.username)}>Delete</button>
                  </span>
                ) : tab === 'followers' ? (
                  <button type="button" className="pbtn" disabled={waiting} onClick={() => setSheet({ kind: 'remove', user: u })}>Remove</button>
                ) : (
                  <button type="button" className="pbtn" disabled={waiting} onClick={() => (pending ? unfollow(u.username) : setSheet({ kind: 'unfollow', user: u }))}>
                    {pending ? 'Requested' : 'Following'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-h" onClick={(e) => e.stopPropagation()}>
            <span className="sheet-grip" aria-hidden />
            <Avatar name={sheet.user.name} username={sheet.user.username} size={72} />
            <h2 id="sheet-h">{sheet.kind === 'remove' ? 'Remove follower?' : `Unfollow @${sheet.user.username}?`}</h2>
            <p className="note">
              {sheet.kind === 'remove'
                ? `BookVault won't tell @${sheet.user.username} they were removed. They'll stop seeing your shelf if it's for approved followers only.`
                : sheet.user.privacy === 'public'
                  ? 'You can follow them again any time.'
                  : "Their shelf is for approved followers, so you'd need to ask again to see it."}
            </p>
            <button type="button" className="sheet-btn sheet-danger" autoFocus
              onClick={() => { const u = sheet.user.username; const k = sheet.kind; setSheet(null); if (k === 'remove') answer('remove', u); else unfollow(u); }}>
              {sheet.kind === 'remove' ? 'Remove' : 'Unfollow'}
            </button>
            <button type="button" className="sheet-btn" onClick={() => setSheet(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<div className="page"><p className="note">Loading…</p></div>}>
      <PeopleInner />
    </Suspense>
  );
}
