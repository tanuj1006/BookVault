'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book, Me } from './types';
import { isGenre } from './genres';

/** fetch() for our API: JSON in/out, and a trip to the login page if the session has ended. */
export async function api<T = any>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const r = await fetch(url, {
    cache: 'no-store',
    ...rest,
    headers: json !== undefined ? { 'Content-Type': 'application/json', ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (r.status === 401 && !location.pathname.startsWith('/login')) {
    location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    throw new Error('Please log in.');
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Something went wrong (${r.status})`);
  return body as T;
}

export const errorText = (e: unknown) =>
  e instanceof TypeError ? "Can't reach the BookVault server. Is it running on your PC?" : (e as Error).message;

export function useBooks() {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setBooks((await api<{ books: Book[] }>('/api/books')).books);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { books, error, reload };
}

/**
 * Fills in missing genres in the background, once per visit: tidies saved labels and looks up books
 * that have no genre. Calls `done` when anything changed so the page can show the new genres.
 */
export function useGenreFill(books: Book[] | null, done: () => void) {
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!books || started.current || sessionStorage.getItem('bv-genres-filled')) return;
    const needs = books.some((b) => !b.genreCheckedAt && !b.categories.length) || books.some((b) => b.categories.some((c) => !isGenre(c)));
    if (!needs) return;
    started.current = true;
    sessionStorage.setItem('bv-genres-filled', '1');
    (async () => {
      setBusy(true);
      try {
        for (let i = 0; i < 10; i++) {
          const r = await api<{ filled: number; remaining: number }>('/api/books/genres', { method: 'POST' });
          done();
          if (!r.remaining) break;
        }
      } catch {
        sessionStorage.removeItem('bv-genres-filled'); // try again next visit
      } finally {
        setBusy(false);
      }
    })();
  }, [books, done]);
  return busy;
}

export interface MeResponse {
  me: Me;
  counts: { books: number; followers: number; following: number; requests: number };
}

export function useMe(skip = false) {
  const [data, setData] = useState<MeResponse | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await api<MeResponse>('/api/me'));
    } catch {
      /* handled by api() */
    }
  }, []);
  useEffect(() => {
    if (!skip) reload();
  }, [reload, skip]);
  return { data, reload, setData };
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login';
}

export const coverSrc = (b: Pick<Book, 'id' | 'coverFile'>) =>
  b.coverFile ? `/api/books/${b.id}/cover?v=${encodeURIComponent(b.coverFile)}` : undefined;

export const placeLabel = (b: Pick<Book, 'room' | 'shelf'>) => [b.room, b.shelf].filter(Boolean).join(' · ');

export async function patchBook(id: string, patch: Partial<Book>): Promise<Book> {
  return (await api<{ book: Book }>(`/api/books/${id}`, { method: 'PATCH', json: patch })).book;
}

/** Same title + first author, or same ISBN, counts as a duplicate. */
export const dupKey = (b: { title: string; authors: string[] }) =>
  `${b.title.toLowerCase().split(':')[0].replace(/[^a-z0-9]/g, '')}|${(b.authors[0] ?? '').toLowerCase().replace(/[^a-z]/g, '')}`;

/** Leather-binding colours for avatars and rooms (UI_V2). */
export const ROOM_COLORS = ['#1B1B1B', '#E4572E', '#264653', '#7A8FA6', '#8C5A44', '#5B6B4E', '#B03A17'];

/** A stable colour per person, for their avatar. */
export function avatarColor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ROOM_COLORS[h % ROOM_COLORS.length];
}

export const initials = (name: string) =>
  name
    .split(/[\s._]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 2) return 'yesterday';
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} days ago`;
  return new Date(iso).toLocaleDateString();
}
