'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import Cover from '@/components/Cover';
import { CheckIcon, ScanIcon, SearchIcon } from '@/components/Icons';
import Scanner from '@/components/Scanner';
import GenrePicker from '@/components/GenrePicker';
import { toGenres } from '@/lib/genres';
import { dupKey, placeLabel, useBooks } from '@/lib/client';
import { cleanIsbn, isIsbn, toIsbn13 } from '@/lib/isbn';
import { STATUSES, STATUS_LABEL, type SearchResponse, type SearchResult, type Status } from '@/lib/types';

type Form = {
  title: string;
  authors: string;
  status: Status;
  room: string;
  shelf: string;
  tags: string;
  genres: string[];
  genresAuto: boolean; // filled in from the book sources
  cover: string | null; // url, or null for "no cover"
};

const emptyForm = (room = '', shelf = ''): Form => ({
  title: '', authors: '', status: 'unread', room, shelf, tags: '', genres: [], genresAuto: false, cover: null,
});

export default function AddPage() {
  const router = useRouter();
  const { books, reload } = useBooks();
  const [mode, setMode] = useState<'scan' | 'search'>('scan');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [badCovers, setBadCovers] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0);
  const [genreAsked, setGenreAsked] = useState(false);

  // On phones the form sits under the results: bring it into view when a book is picked.
  useEffect(() => {
    if (selected && window.innerWidth < 1024) {
      document.getElementById('add-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selected]);

  const rooms = useMemo(() => [...new Set((books ?? []).map((b) => b.room).filter(Boolean))] as string[], [books]);
  const shelves = useMemo(() => [...new Set((books ?? []).map((b) => b.shelf).filter(Boolean))] as string[], [books]);

  const duplicate = useMemo(() => {
    if (!selected || !books) return undefined;
    const isbn = toIsbn13(selected.isbn);
    const key = dupKey({ title: form.title || selected.title, authors: [form.authors.split(',')[0]?.trim() ?? ''] });
    return books.find((b) => (isbn && b.isbn === isbn) || dupKey(b) === key);
  }, [selected, books, form.title, form.authors]);

  async function search(q: string, fresh = false) {
    const term = q.trim();
    if (term.length < 2) return;
    setLoading(true);
    setSearchError(null);
    setSelected(null);
    setJustAdded(null);
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(term)}${fresh ? '&fresh=1' : ''}`);
      if (!r.ok) throw new Error(`Search failed (${r.status})`);
      const res: SearchResponse = await r.json();
      setData(res);
      // A barcode that matches one book: select it straight away.
      if (isIsbn(term) && res.results.length >= 1) choose(res.results[0]);
    } catch (e) {
      setSearchError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  function choose(r: SearchResult) {
    setSelected(r);
    setSaveError(null);
    setGenreAsked(false);
    const genres = toGenres(r.categories);
    setForm((f) => ({
      ...emptyForm(f.room, f.shelf),
      title: r.title,
      authors: r.authors.join(', '),
      genres,
      genresAuto: genres.length > 0,
      cover: r.covers[0]?.url ?? null,
    }));
  }

  function manual() {
    const isbn = isIsbn(query) ? toIsbn13(cleanIsbn(query)) : undefined;
    choose({
      key: 'manual',
      title: isbn ? '' : query.trim(),
      authors: [],
      isbn,
      categories: [],
      covers: isbn ? [{ url: `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, source: 'Open Library' }] : [],
      sources: [],
    });
  }

  async function save(next: 'open' | 'scan-next') {
    if (!selected) return;
    if (!form.title.trim()) {
      setSaveError('Give the book a title.');
      return;
    }
    // No genre found: ask once. Pressing Add again saves it without one.
    if (!form.genres.length && !genreAsked) {
      setGenreAsked(true);
      const el = document.getElementById('genre');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.classList.remove('genre-nudge');
      requestAnimationFrame(() => el?.classList.add('genre-nudge'));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const r = await fetch('/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...selected,
          title: form.title,
          authors: form.authors.split(',').map((a) => a.trim()).filter(Boolean),
          status: form.status,
          room: form.room,
          shelf: form.shelf,
          tags: form.tags.split(/[,\s]+/).filter(Boolean),
          categories: form.genres,
          coverUrl: form.cover,
          coverCandidates: selected.covers.map((c) => c.url),
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? `Save failed (${r.status})`);
      if (next === 'open') {
        router.push(`/book/${body.book.id}`);
        return;
      }
      // Bulk cataloguing: keep room and shelf, go back to the scanner.
      setJustAdded(body.book.title);
      setSelected(null);
      setData(null);
      setQuery('');
      setForm(emptyForm(form.room, form.shelf));
      setMode('scan');
      setScanKey((k) => k + 1);
      reload();
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const covers = (selected?.covers ?? []).filter((c) => !badCovers.has(c.url));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Add a book</h1>
        <div className="segmented fit" role="group" aria-label="How to add">
          <button aria-pressed={mode === 'scan'} onClick={() => setMode('scan')}>Scan barcode</button>
          <button aria-pressed={mode === 'search'} onClick={() => setMode('search')}>Search</button>
        </div>
      </div>

      {justAdded && (
        <p className="banner-ok" role="status">Added “{justAdded}”. Scan the next one.</p>
      )}

      <div className="add-layout">
        <div className="section">
          {mode === 'scan' && (
            <Scanner
              key={scanKey}
              onIsbn={(isbn) => {
                setQuery(isbn);
                setMode('search');
                search(isbn);
              }}
            />
          )}

          <form
            className="search-pill"
            onSubmit={(e) => {
              e.preventDefault();
              setMode('search');
              search(query);
            }}
          >
            <SearchIcon size={18} />
            <label htmlFor="q" className="sr-only">Title, author or ISBN</label>
            <input
              id="q"
              className="input"
              type="search"
              placeholder="Or search title, author, ISBN"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              enterKeyHint="search"
              disabled={loading}
            />
          </form>

          {loading && <p className="note">Searching Open Library, Google Books and Apple Books…</p>}
          {searchError && <p className="error">{searchError}</p>}
          {data && data.errors.length > 0 && <p className="note">Some sources didn&apos;t answer: {data.errors.join(', ')}</p>}
          {data?.cachedAt && !loading && (
            <p className="note cached-note">
              Saved result from {new Date(data.cachedAt).toLocaleDateString()} (used no search quota).
              <button type="button" className="link-btn" onClick={() => search(query, true)}>Search again</button>
            </p>
          )}

          {data && !loading && (
            <div className="results">
              {data.results.map((r) => (
                <button key={r.key} className="result" aria-pressed={selected?.key === r.key} onClick={() => choose(r)}>
                  <Cover title={r.title} authors={r.authors} src={r.covers.find((c) => !badCovers.has(c.url))?.url} />
                  <div>
                    <div className="result-title">{r.title}</div>
                    <div className="result-meta">
                      {[r.authors.join(', '), r.year, r.pages && `${r.pages} pages`].filter(Boolean).join(' · ')}
                    </div>
                    <div className="sources">
                      {r.sources.map((s) => <span key={s} className="source">{s}</span>)}
                    </div>
                  </div>
                </button>
              ))}
              {data.results.length === 0 && <p className="note">No matches found.</p>}
              <button className="btn btn-secondary" onClick={manual}>Not listed? Add it by hand</button>
            </div>
          )}

          {!data && !loading && mode === 'search' && (
            <p className="note">
              <ScanIcon size={16} /> Tip: scanning the barcode on the back is the fastest and finds the exact edition.
            </p>
          )}
        </div>

        {selected && (
          <div className="add-form" id="add-form">
            <form
              className="card"
              onSubmit={(e) => {
                e.preventDefault();
                save('open');
              }}
            >
              <div>
                <div className="found">{selected.key === 'manual' ? 'Adding by hand' : 'Found it'}</div>
                <h2 style={{ marginTop: 2 }}>Add to your library</h2>
              </div>

              {duplicate && (
                <p className="banner">
                  You already have this{placeLabel(duplicate) ? ` (${placeLabel(duplicate)})` : ''}. Add it again only if it&apos;s a second copy.
                </p>
              )}

              <div className="field">
                <span className="label">Cover</span>
                <div className="cover-picker" role="group" aria-label="Choose a cover">
                  {covers.map((c) => (
                    <button
                      type="button"
                      key={c.url}
                      className="cover-option"
                      aria-pressed={form.cover === c.url}
                      onClick={() => setForm({ ...form, cover: c.url })}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="cover"
                        src={c.url}
                        alt={`${c.source} cover`}
                        onError={() => {
                          setBadCovers((s) => new Set(s).add(c.url));
                          if (form.cover === c.url) setForm((f) => ({ ...f, cover: covers.find((x) => x.url !== c.url)?.url ?? null }));
                        }}
                      />
                      <small>{c.source}</small>
                    </button>
                  ))}
                  <button type="button" className="cover-option" aria-pressed={form.cover === null} onClick={() => setForm({ ...form, cover: null })}>
                    <div className="cover-none">Plain</div>
                    <small>No image</small>
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="title">Title</label>
                <input id="title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="authors">Author(s)</label>
                <input id="authors" className="input" value={form.authors} placeholder="Separate with commas" onChange={(e) => setForm({ ...form, authors: e.target.value })} />
              </div>

              <div className="field">
                <span className="label">Status</span>
                <div className="segmented" role="group" aria-label="Status">
                  {STATUSES.map((s) => (
                    <button type="button" key={s} aria-pressed={form.status === s} onClick={() => setForm({ ...form, status: s })}>
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </div>

              {form.status !== 'wishlist' && rooms.length > 0 && (
                <div className="field">
                  <span className="label">Where will it live?</span>
                  <div className="chips" role="group" aria-label="Your rooms">
                    {rooms.slice(0, 8).map((r) => (
                      <button type="button" key={r} className="chip chip-accent" aria-pressed={form.room === r} onClick={() => setForm({ ...form, room: form.room === r ? '' : r })}>{r}</button>
                    ))}
                  </div>
                </div>
              )}
              {form.status !== 'wishlist' && (
                <div className="row-2">
                  <div className="field">
                    <label htmlFor="room">Room / place</label>
                    <input id="room" className="input" list="rooms" placeholder="Study" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
                    <datalist id="rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
                  </div>
                  <div className="field">
                    <label htmlFor="shelf">Shelf</label>
                    <input id="shelf" className="input" list="shelves" placeholder="Shelf B, row 3" value={form.shelf} onChange={(e) => setForm({ ...form, shelf: e.target.value })} />
                    <datalist id="shelves">{shelves.map((s) => <option key={s} value={s} />)}</datalist>
                  </div>
                </div>
              )}

              <GenrePicker
                value={form.genres}
                auto={form.genresAuto}
                onChange={(genres) => setForm({ ...form, genres, genresAuto: false })}
              />
              {genreAsked && !form.genres.length && (
                <p className="note" style={{ marginTop: -6 }}>Pick a genre, or press Add again to save it without one.</p>
              )}

              <div className="field">
                <label htmlFor="tags">Tags</label>
                <input id="tags" className="input" placeholder="scifi, gift, signed" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
              </div>

              {saveError && <p className="error">{saveError}</p>}
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <CheckIcon size={20} /> {saving ? 'Saving…' : 'Add book'}
                </button>
                <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => save('scan-next')}>
                  Add &amp; scan next
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
