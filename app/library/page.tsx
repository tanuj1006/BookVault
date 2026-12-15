'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import BookGrid from '@/components/BookGrid';
import Cover from '@/components/Cover';
import { ChevronIcon, DownloadIcon, SearchIcon } from '@/components/Icons';
import GenrePicker from '@/components/GenrePicker';
import { coverSrc, dupKey, patchBook, placeLabel, useBooks, useGenreFill } from '@/lib/client';
import { STATUS_LABEL, type Book } from '@/lib/types';

const GROUPS = ['Genre', 'Place', 'Status', 'Language', 'Author'] as const;
type Group = (typeof GROUPS)[number];
type Tip = 'genre' | 'duplicates' | 'covers' | 'lent' | 'unplaced';

function groupOf(b: Book, g: Group): string {
  switch (g) {
    case 'Genre': return b.categories[0] ?? 'No genre';
    case 'Place': return b.status === 'wishlist' ? 'Wishlist' : b.room ?? 'No place set';
    case 'Status': return STATUS_LABEL[b.status];
    case 'Language': return b.language ?? 'Unknown';
    case 'Author': return b.authors[0] ?? 'Unknown author';
  }
}

export default function LibraryPage() {
  const { books, error, reload } = useBooks();
  const fillingGenres = useGenreFill(books, reload);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Group>('Genre');
  const [open, setOpen] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  // Books in the "No genre" list stay listed while you pick, so a second genre can be added.
  const [genreIds, setGenreIds] = useState<string[] | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tip') === 'genre') setTip('genre');
    if (params.get('q')) setQ(params.get('q')!);
  }, []);

  const all = books ?? [];

  const collections = useMemo(() => {
    const m = new Map<string, Book[]>();
    for (const b of books ?? []) {
      const k = groupOf(b, group);
      m.set(k, [...(m.get(k) ?? []), b]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [books, group]);

  const tips = useMemo(() => {
    const list = books ?? [];
    const seen = new Map<string, number>();
    for (const b of list) {
      for (const k of [b.isbn, dupKey(b)]) if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    return {
      genre: list.filter((b) => !b.categories.length),
      duplicates: list.filter((b) => (b.isbn && seen.get(b.isbn)! > 1) || seen.get(dupKey(b))! > 1),
      covers: list.filter((b) => !b.coverFile),
      lent: list.filter((b) => b.lentTo).sort((a, b) => (a.lentAt ?? '').localeCompare(b.lentAt ?? '')),
      unplaced: list.filter((b) => b.status !== 'wishlist' && !b.room),
    } satisfies Record<Tip, Book[]>;
  }, [books]);

  useEffect(() => {
    if (tip === 'genre' && books && !genreIds) setGenreIds(tips.genre.map((b) => b.id));
    if (tip !== 'genre' && genreIds) setGenreIds(null);
  }, [tip, books, tips, genreIds]);

  // Picks show at once (several quick taps must not overwrite each other), then save.
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  async function setGenres(b: Book, categories: string[]) {
    setPicked((p) => ({ ...p, [b.id]: categories }));
    await patchBook(b.id, { categories }).catch(() => {});
    reload();
  }

  const term = q.trim().toLowerCase();
  let shown: Book[] | null = null;
  let heading = '';
  if (term) {
    shown = all.filter((b) =>
      [b.title, b.subtitle, ...b.authors, b.isbn, b.publisher, b.room, b.shelf, ...b.tags.map((t) => `#${t}`), ...b.categories]
        .some((v) => v?.toLowerCase().includes(term)),
    );
    heading = `${shown.length} result${shown.length === 1 ? '' : 's'} for “${q.trim()}”`;
  } else if (tip === 'genre') {
    shown = genreIds ? all.filter((b) => genreIds.includes(b.id)) : tips.genre;
    heading = 'Books that need a genre';
  } else if (tip) {
    shown = tips[tip];
    heading = { genre: 'Books that need a genre', duplicates: 'Possible duplicates', covers: 'Books without a cover', lent: 'Lent out', unplaced: 'Books with no place' }[tip];
  } else if (open) {
    shown = collections.find(([k]) => k === open)?.[1] ?? [];
    heading = `${group}: ${open}`;
  }

  const tipRows: { id: Tip; color: string; title: string; sub: string }[] = [
    { id: 'genre', color: '#E4572E', title: 'No genre', sub: fillingGenres ? 'Looking genres up…' : 'Pick what kind of book each one is' },
    { id: 'duplicates', color: '#1B1B1B', title: 'Possible duplicates', sub: 'Same ISBN or same title and author' },
    { id: 'covers', color: '#7A8FA6', title: 'Missing covers', sub: 'Snap a photo of your copy' },
    { id: 'lent', color: '#264653', title: 'Lent out', sub: tips.lent[0]?.lentTo ? `Longest: ${tips.lent[0].lentTo}` : 'Nothing lent right now' },
    { id: 'unplaced', color: '#8A8984', title: 'No place set', sub: 'Say which room and shelf' },
  ];

  return (
    <div className="page">
      <div className="page-head">
        <h1>Find</h1>
        <div className="chips">
          <a className="btn btn-secondary" href="/api/export?format=csv" download><DownloadIcon size={18} /> CSV</a>
          <a className="btn btn-secondary" href="/api/export?format=json" download><DownloadIcon size={18} /> Backup</a>
        </div>
      </div>

      {error && <p className="banner">{error}</p>}

      <div className="section">
        <div className="search-pill">
          <SearchIcon size={18} />
          <label htmlFor="lib-q" className="sr-only">Search your books</label>
          <input id="lib-q" className="input" type="search" placeholder="Title, author, ISBN, shelf or #tag" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {shown && (
        <div className="section">
          <div className="section-head">
            <h2>{heading}</h2>
            <button className="btn btn-secondary" onClick={() => { setQ(''); setTip(null); setOpen(null); }}>Clear</button>
          </div>
          {shown.length === 0 ? (
            <p className="note">{tip === 'genre' ? (fillingGenres ? 'Looking genres up…' : 'Every book has a genre.') : 'No books here.'}</p>
          ) : tip === 'genre' ? (
            <div className="genre-list">
              {shown.map((b) => (
                <div key={b.id} className="genre-row">
                  <Link href={`/book/${b.id}`} className="genre-row-cover" aria-label={`Open ${b.title}`}>
                    <Cover title={b.title} authors={b.authors} src={coverSrc(b)} />
                  </Link>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="result-title">{b.title}</div>
                    {b.authors[0] && <div className="result-meta">{b.authors.join(', ')}</div>}
                    <GenrePicker id={`genre-${b.id}`} value={picked[b.id] ?? b.categories} onChange={(g) => setGenres(b, g)} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <BookGrid
              books={shown}
              badge={(b) => (tip === 'lent' ? b.lentTo : tip === 'duplicates' ? placeLabel(b) || '?' : null)}
              sub={(b) => (tip === 'unplaced' ? b.authors[0] : placeLabel(b) || b.authors[0])}
            />
          )}
        </div>
      )}

      {!term && (
        <>
          <div className="section">
            <div className="section-head"><h2>Collections</h2></div>
            <div className="segmented fit" role="group" aria-label="Group by">
              {GROUPS.map((g) => (
                <button key={g} aria-pressed={group === g} onClick={() => { setGroup(g); setOpen(null); setTip(null); }}>{g}</button>
              ))}
            </div>
            {books && collections.length === 0 && <p className="note">Add some books and they&apos;ll be grouped here.</p>}
            <div className="collections">
              {collections.map(([name, list]) => (
                <button key={name} className="collection" aria-pressed={open === name} onClick={() => { setOpen(open === name ? null : name); setTip(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  <div className="collection-covers">
                    {list.slice(0, 3).map((b) => <Cover key={b.id} title={b.title} authors={b.authors} src={coverSrc(b)} />)}
                  </div>
                  <div>
                    <div className="collection-name">{name}</div>
                    <div className="collection-count">{list.length} book{list.length === 1 ? '' : 's'}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="section">
            <div className="section-head"><h2>Tidy up</h2></div>
            <div className="tips">
              {tipRows.map((t) => (
                <button key={t.id} className="tip" aria-pressed={tip === t.id} onClick={() => { setTip(tip === t.id ? null : t.id); setOpen(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  <span className="tip-num" style={{ background: t.color }}>{tips[t.id].length}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="tip-title" style={{ display: 'block' }}>{t.title}</span>
                    <span className="tip-sub" style={{ display: 'block' }}>{t.sub}</span>
                  </span>
                  <ChevronIcon size={18} />
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
