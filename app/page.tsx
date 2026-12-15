'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import Avatar from '@/components/Avatar';
import BookGrid from '@/components/BookGrid';
import Cover from '@/components/Cover';
import { SearchIcon } from '@/components/Icons';
import { coverSrc, useBooks, useGenreFill, useMe } from '@/lib/client';
import type { Book } from '@/lib/types';

const ALL = '__all__';
const WISHLIST = '__wishlist__';
const UNPLACED = '__unplaced__';

const FILTERS = [
  { id: 'all', label: 'Every book' },
  { id: 'reading', label: 'Reading now' },
  { id: 'unread', label: 'Not read yet' },
  { id: 'read', label: 'Finished' },
  { id: 'lent', label: 'Lent out' },
] as const;
type Filter = (typeof FILTERS)[number]['id'];

const SORTS = [
  { id: 'added', label: 'Recently added' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'author', label: 'Author A–Z' },
] as const;
type Sort = (typeof SORTS)[number]['id'];

function matches(b: Book, f: Filter) {
  if (f === 'all') return true;
  if (f === 'lent') return !!b.lentTo;
  return b.status === f;
}

function badge(b: Book) {
  if (b.lentTo) return 'Lent';
  if (b.status === 'reading') return b.progress ? `${b.progress}%` : 'Reading';
  return null;
}

const sorters: Record<Sort, (a: Book, b: Book) => number> = {
  added: (a, b) => b.addedAt.localeCompare(a.addedAt),
  title: (a, b) => a.title.localeCompare(b.title),
  author: (a, b) => (a.authors[0] ?? '~').localeCompare(b.authors[0] ?? '~'),
};

/** The book you're reading that you touched last. */
function ContinueCard({ book }: { book?: Book }) {
  if (!book) {
    return (
      <div className="continue">
        <div className="continue-text">
          <div className="continue-kicker">Continue reading</div>
          <div className="continue-title">Nothing on the go</div>
          <div className="continue-meta">Mark a book as Reading and it will wait for you here.</div>
        </div>
      </div>
    );
  }
  const pct = book.progress ?? 0;
  return (
    <Link href={`/book/${book.id}`} className="continue">
      <div className="continue-cover"><Cover title={book.title} authors={book.authors} src={coverSrc(book)} /></div>
      <div className="continue-text">
        <div className="continue-kicker">Continue reading</div>
        <div className="continue-title">{book.title}</div>
        <div className="continue-meta">
          {book.authors[0]}
          {book.pages ? ` · page ${Math.round((pct / 100) * book.pages)} of ${book.pages}` : ''}
        </div>
        <div className="progress-line">
          <div className="progress"><div style={{ width: `${pct}%` }} /></div>
          <span>{pct}%</span>
        </div>
      </div>
    </Link>
  );
}

export default function ShelfPage() {
  const { books, error, reload } = useBooks();
  const fillingGenres = useGenreFill(books, reload);
  const { data: me } = useMe();
  const [room, setRoom] = useState<string>(ALL);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('added');
  const year = new Date().getFullYear();

  const all = books ?? [];
  const owned = all.filter((b) => b.status !== 'wishlist');
  const wishlist = all.filter((b) => b.status === 'wishlist');

  const rooms = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of owned) if (b.room) counts.set(b.room, (counts.get(b.room) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [books]); // eslint-disable-line react-hooks/exhaustive-deps
  const unplaced = owned.filter((b) => !b.room).length;

  let shown: Book[];
  if (room === WISHLIST) shown = wishlist;
  else if (room === ALL) shown = owned.filter((b) => matches(b, filter));
  else if (room === UNPLACED) shown = owned.filter((b) => !b.room && matches(b, filter));
  else shown = owned.filter((b) => b.room === room && matches(b, filter));
  shown = [...shown].sort(sorters[sort]);

  const reading = all.filter((b) => b.status === 'reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const readThisYear = all.filter((b) => b.status === 'read' && b.finishedAt?.startsWith(String(year))).length;
  const lent = all.filter((b) => b.lentTo).length;
  const noGenre = all.filter((b) => !b.categories.length && b.genreCheckedAt).length;
  const name = me?.me.name ?? '';

  return (
    <div className="page">
      <header className="lib-head">
        <Avatar name={name} username={me?.me.username ?? ''} size={52} />
        <div className="lib-head-text">
          <h1 className="lib-title">My library</h1>
          <div className="lib-sub">
            {owned.length} {owned.length === 1 ? 'book' : 'books'} ·{' '}
            <Link href="/people?tab=followers">{me?.counts.followers ?? 0} followers</Link> ·{' '}
            <Link href="/people?tab=following">{me?.counts.following ?? 0} following</Link>
          </div>
        </div>
        <div className="lib-actions">
          <form action="/library" className="search-pill" role="search">
            <SearchIcon size={18} />
            <label htmlFor="shelf-q" className="sr-only">Search your books</label>
            <input id="shelf-q" name="q" className="input" type="search" placeholder="Search your books" />
          </form>
          <Link href="/add" className="btn btn-primary hide-phone">+ Add book</Link>
        </div>
      </header>
      {me?.me.bio && <p className="bio"><span className="bio-text">{me.me.bio}</span></p>}

      {error && <p className="banner">{error}</p>}
      {me && me.counts.requests > 0 && (
        <Link href="/people?tab=requests" className="banner banner-link">
          {me.counts.requests} follow {me.counts.requests === 1 ? 'request is' : 'requests are'} waiting for you
        </Link>
      )}
      {fillingGenres && <p className="note" role="status" style={{ marginBottom: 12 }}>Looking up genres for your books…</p>}
      {!fillingGenres && noGenre > 0 && (
        <Link href="/library?tip=genre" className="banner banner-link">
          {noGenre} {noGenre === 1 ? 'book needs' : 'books need'} a genre we couldn&apos;t find. Pick {noGenre === 1 ? 'it' : 'them'} now
        </Link>
      )}

      {books !== null && all.length > 0 && (
        <div className="highlights">
          <ContinueCard book={reading[0]} />
          <div className="stat-card">
            <div><b>{readThisYear}</b><span>read in {year}</span></div>
            <div><b>{reading.length}</b><span>reading now</span></div>
            <div className={lent ? 'hot' : ''}><b>{lent}</b><span>lent out</span></div>
          </div>
        </div>
      )}

      {books === null && !error && <p className="note" style={{ padding: 24 }}>Getting your books…</p>}

      {books !== null && all.length === 0 ? (
        <div className="empty card">
          <h2>Your library is empty</h2>
          <p className="note">Scan a barcode or search by title to add your first book.</p>
          <Link href="/add" className="btn btn-primary">Add your first book</Link>
        </div>
      ) : books !== null && (
        <>
          <div className="shelf-tools">
            <div className="segmented fit" role="tablist" aria-label="Rooms">
              <button role="tab" aria-selected={room === ALL} onClick={() => setRoom(ALL)}>All<span className="count-small">{owned.length}</span></button>
              {rooms.map(([r, n]) => (
                <button key={r} role="tab" aria-selected={room === r} onClick={() => setRoom(r)}>{r}<span className="count-small">{n}</span></button>
              ))}
              {unplaced > 0 && rooms.length > 0 && (
                <button role="tab" aria-selected={room === UNPLACED} onClick={() => setRoom(UNPLACED)}>No place<span className="count-small">{unplaced}</span></button>
              )}
              <button role="tab" aria-selected={room === WISHLIST} onClick={() => setRoom(WISHLIST)}>Wishlist<span className="count-small">{wishlist.length}</span></button>
            </div>
            <div className="chips">
              {room !== WISHLIST && (
                <>
                  <label htmlFor="filter" className="sr-only">Show</label>
                  <select id="filter" className="select-pill" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
                    {FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                </>
              )}
              <label htmlFor="sort" className="sr-only">Sort by</label>
              <select id="sort" className="select-pill" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="note" style={{ padding: '24px 4px' }}>{room === WISHLIST ? 'Nothing on your wishlist yet.' : 'No books here yet.'}</p>
          ) : (
            <BookGrid books={shown} badge={badge} />
          )}
        </>
      )}
    </div>
  );
}
