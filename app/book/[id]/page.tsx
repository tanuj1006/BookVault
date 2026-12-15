'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import Cover, { tintFor } from '@/components/Cover';
import GenrePicker from '@/components/GenrePicker';
import { BackIcon, CameraIcon, HeartIcon, RefreshIcon, StarIcon, TrashIcon } from '@/components/Icons';
import { api, coverSrc, errorText, patchBook } from '@/lib/client';
import { STATUSES, STATUS_LABEL, type Book, type Loan, type PublicUser } from '@/lib/types';

const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

function metaLine(b: Book) {
  return [b.authors.join(', '), b.year, b.pages && `${b.pages} pages`].filter(Boolean).join(' · ');
}

/** The coloured panel with the cover, title and stars. */
function Hero({ book, left, right, children }: { book: Book; left: React.ReactNode; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="book-hero" style={{ '--tint': tintFor(book.title) } as React.CSSProperties}>
      <div className="book-hero-top">{left}{right}</div>
      <div className="book-hero-cover"><Cover title={book.title} authors={book.authors} src={coverSrc(book)} large /></div>
      <h1 className="book-title">{book.title}</h1>
      {book.subtitle && <div className="book-meta">{book.subtitle}</div>}
      <div className="book-meta">{metaLine(book)}</div>
      {children}
    </section>
  );
}

function Facts({ book }: { book: Book }) {
  const facts: [string, string | number | undefined | null][] = [
    ['Publisher', book.publisher],
    ['Language', book.language],
    ['ISBN', book.isbn],
    ['Added', day(book.addedAt)],
  ];
  const shown = facts.filter(([, v]) => v);
  return (
    <div className="card">
      <span className="card-label">About this book</span>
      {book.description && <p className="description">{book.description}</p>}
      {shown.length > 0 && (
        <div className="facts">
          {shown.map(([k, v]) => <div key={k} className="fact"><span>{k}</span><b>{v}</b></div>)}
        </div>
      )}
    </div>
  );
}

/** Someone else's book: read-only, with a button to put it on your wishlist. */
function FriendBook({ book, owner }: { book: Book; owner: PublicUser }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'already' | 'error'>('idle');

  async function wish() {
    setState('busy');
    try {
      const r = await api<{ already: boolean }>(`/api/books/${book.id}/copy`, { method: 'POST' });
      setState(r.already ? 'already' : 'done');
    } catch {
      setState('error');
    }
  }

  return (
    <div className="page">
      <div className="book-page">
        <Hero
          book={book}
          left={
            <button className="icon-btn" aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push(`/u/${owner.username}`))}>
              <BackIcon size={20} />
            </button>
          }
          right={
            <Link href={`/u/${owner.username}`} className="book-owner">
              <Avatar name={owner.name} username={owner.username} size={32} />
              <span>@{owner.username}</span>
            </Link>
          }
        >
          {!!book.rating && (
            <div className="stars stars-static" role="img" aria-label={`Rated ${book.rating} out of 5`}>
              {[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} size={20} filled={n <= book.rating!} />)}
            </div>
          )}
          <div className="book-tools">
            <button className="btn btn-primary" onClick={wish} disabled={state === 'busy' || state === 'done' || state === 'already'}>
              {state === 'done' ? 'Added to your wishlist' : state === 'already' ? 'Already in your library' : state === 'error' ? 'Try again' : '+ Add to my wishlist'}
            </button>
          </div>
        </Hero>

        <div className="book-side">
          <div className="chips">
            <span className="tag tag-dark">{STATUS_LABEL[book.status]}{book.status === 'reading' && book.progress ? ` · ${book.progress}%` : ''}</span>
            {book.categories.map((c) => <span key={c} className="tag">{c}</span>)}
            {book.tags.map((t) => <span key={t} className="tag">#{t}</span>)}
          </div>
          {book.notes && (
            <div className="card">
              <span className="card-label">@{owner.username}&apos;s notes</span>
              <p className="description">{book.notes}</p>
            </div>
          )}
          <Facts book={book} />
        </div>
      </div>
    </div>
  );
}

/** Reading progress as a bookmark: "Page 142 of 320", moved ten pages at a time. */
function Bookmark({ book, onChange, onFinish }: { book: Book; onChange: (p: number) => void; onFinish: () => void }) {
  const pct = book.progress ?? 0;
  const pages = book.pages ?? 0;
  const page = Math.round((pct / 100) * pages);
  const step = (dir: 1 | -1) => {
    if (pages) onChange(Math.min(100, Math.max(0, Math.round(((page + dir * 10) / pages) * 100))));
    else onChange(Math.min(100, Math.max(0, pct + dir * 5)));
  };
  return (
    <div className="card">
      <div className="bookmark-top">
        <span className="card-label">Bookmark</span>
        <b style={{ fontSize: 'calc(13px * var(--fs))' }}>{pct}%</b>
      </div>
      <div style={{ marginTop: -8 }}>
        {pages ? (
          <><span className="bookmark-page">Page {page}</span> <span className="bookmark-of">of {pages}</span></>
        ) : (
          <><span className="bookmark-page">{pct}%</span> <span className="bookmark-of">read</span></>
        )}
      </div>
      <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Reading progress">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="bookmark-actions">
        <button className="btn btn-secondary" onClick={() => step(-1)} disabled={pct <= 0}>{pages ? '− 10 pages' : '− 5%'}</button>
        <button className="btn btn-secondary" onClick={() => step(1)} disabled={pct >= 100}>{pages ? '+ 10 pages' : '+ 5%'}</button>
        <button className="btn btn-primary" onClick={onFinish}>Finished</button>
      </div>
    </div>
  );
}

/** Who has borrowed the book, and when it came back. */
function LendCard({ book, value, onType, onSave, onReturn }: {
  book: Book; value: string; onType: (v: string) => void; onSave: () => void; onReturn: () => void;
}) {
  let loans: Loan[] = book.loans ?? [];
  // Books lent before loan history existed only know the current borrower.
  if (!loans.length && book.lentTo) loans = [{ to: book.lentTo, out: book.lentAt ?? book.updatedAt }];
  const rows = loans.slice(-5).reverse();
  return (
    <div className="card">
      <div className="bookmark-top">
        <span className="card-label">Lent to</span>
        <span className="note" style={{ fontSize: 'calc(12px * var(--fs))' }}>{loans.length ? `Lent ${loans.length} ${loans.length === 1 ? 'time' : 'times'}` : 'Never lent'}</span>
      </div>
      <div className="mini-value" style={{ marginTop: -6 }}>{book.lentTo ? `${book.lentTo}, since ${day(book.lentAt)}` : 'On the shelf'}</div>
      <div className="searchbar">
        <label htmlFor="lent" className="sr-only">Lend it to</label>
        <input id="lent" className="input" placeholder={book.lentTo ? 'Lent to' : 'Lend it to…'} value={value}
          onChange={(e) => onType(e.target.value)} onBlur={onSave}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        {book.lentTo && <button className="btn btn-primary" onClick={onReturn}>It&apos;s back</button>}
      </div>
      {rows.length > 0 && (
        <div className="loans">
          <div className="loan head"><span>Borrower</span><span>Out</span><span>Back</span></div>
          {rows.map((l, i) => (
            <div key={`${l.out}-${i}`} className="loan">
              <span title={l.to}>{l.to}</span>
              <span>{day(l.out)}</span>
              {l.back ? <span>{day(l.back)}</span> : <span className="loan-out">Still out</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [draft, setDraft] = useState({ room: '', shelf: '', notes: '', tags: '', lentTo: '' });
  const [owner, setOwner] = useState<{ own: boolean; user: PublicUser } | null>(null);
  const [refresh, setRefresh] = useState<{ busy: boolean; text?: string; offerGoogle?: boolean }>({ busy: false });

  /** Looks the book up again and fills in only what's missing. Free sources first; Google only when asked. */
  async function refreshDetails(google = false) {
    if (!book) return;
    setRefresh({ busy: true, text: google ? 'Asking Google Books…' : 'Checking Open Library and Apple Books…' });
    try {
      const r = await api<{ book: Book; filled: string[]; missing: string[]; found: boolean; googleAvailable: boolean; usedGoogle: boolean }>(
        `/api/books/${book.id}/refresh`, { method: 'POST', json: { google } },
      );
      setBook(r.book);
      setDraft((d) => ({ ...d }));
      const list = (xs: string[]) => xs.join(', ');
      let text: string;
      if (!r.missing.length && !r.filled.length) text = 'Nothing is missing. This book is complete.';
      else if (r.filled.length) text = `Filled in: ${list(r.filled)}.${r.missing.length ? ` Still missing: ${list(r.missing)}.` : ''}`;
      else text = r.found ? `No new details found. Still missing: ${list(r.missing)}.` : 'This book wasn\u2019t found in the free sources.';
      setRefresh({ busy: false, text, offerGoogle: r.missing.length > 0 && !r.usedGoogle && r.googleAvailable });
    } catch (e) {
      setRefresh({ busy: false, text: errorText(e) });
    }
  }

  useEffect(() => {
    api<{ book: Book; own: boolean; owner: PublicUser }>(`/api/books/${id}`)
      .then((r) => {
        const b = r.book;
        setBook(b);
        setOwner({ own: r.own, user: r.owner });
        setDraft({ room: b.room ?? '', shelf: b.shelf ?? '', notes: b.notes ?? '', tags: b.tags.join(', '), lentTo: b.lentTo ?? '' });
      })
      .catch((e) => setError(/not found/i.test((e as Error).message) ? "This book isn't available. It may have been removed, or its owner's library is private." : errorText(e)));
  }, [id]);

  async function update(patch: Partial<Book>) {
    if (!book) return;
    setBook({ ...book, ...patch }); // show it right away
    try {
      setBook(await patchBook(book.id, patch));
      setSavedAt(Date.now());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Text fields save when you leave them. */
  const saveDraft = (field: keyof typeof draft) => () => {
    if (!book) return;
    const value = draft[field];
    if (field === 'tags') {
      const tags = value.split(/[,\s]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean);
      if (tags.join(',') !== book.tags.join(',')) update({ tags });
      return;
    }
    // An empty string (not undefined, which JSON drops) tells the server to clear the field.
    if ((book[field] ?? '') !== value.trim()) update({ [field]: value.trim() } as Partial<Book>);
  };

  async function uploadCover(file: File) {
    if (!book) return;
    const fd = new FormData();
    fd.append('file', file);
    const r = await fetch(`/api/books/${book.id}/cover`, { method: 'POST', body: fd });
    const body = await r.json().catch(() => ({}));
    if (r.ok) setBook(body.book);
    else setError(body.error ?? 'Upload failed');
  }

  async function remove() {
    if (!book || !confirm(`Remove “${book.title}” from your library?`)) return;
    const r = await fetch(`/api/books/${book.id}`, { method: 'DELETE' });
    if (r.ok) router.push('/');
    else setError('Could not delete the book.');
  }

  if (!book) {
    return (
      <div className="page">
        <Link href="/" className="btn btn-secondary"><BackIcon size={18} /> My library</Link>
        <p className={error ? 'error' : 'note'} style={{ marginTop: 16 }}>{error ?? 'Finding the book…'}</p>
      </div>
    );
  }

  if (owner && !owner.own) return <FriendBook book={book} owner={owner.user} />;

  return (
    <div className="page">
      <div className="book-page">
        <Hero
          book={book}
          left={
            <button className="icon-btn" aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push('/'))}>
              <BackIcon size={20} />
            </button>
          }
          right={
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {savedAt && <span className="saved" role="status">Saved</span>}
              <button className={`icon-btn${book.favourite ? ' fav-on' : ''}`} aria-label={book.favourite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={book.favourite} onClick={() => update({ favourite: !book.favourite })}>
                <HeartIcon size={20} filled={book.favourite} />
              </button>
            </span>
          }
        >
          <div className="stars" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={(book.rating ?? 0) >= n} onClick={() => update({ rating: book.rating === n ? 0 : n })}>
                <StarIcon size={22} filled={(book.rating ?? 0) >= n} />
              </button>
            ))}
          </div>
          <div className="book-tools">
            <button className="btn btn-secondary" onClick={() => refreshDetails(false)} disabled={refresh.busy} title="Look the book up again and fill in what's missing">
              <RefreshIcon size={18} /> {refresh.busy ? 'Looking…' : 'Refresh details'}
            </button>
            <label className="btn btn-secondary" title="Replace the cover with a photo of your copy">
              <CameraIcon size={18} /> Photo of my copy
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCover(f); e.target.value = ''; }} />
            </label>
          </div>
          {refresh.text && (
            <div className="refresh-note" role="status">
              <span>{refresh.text}</span>
              {refresh.offerGoogle && !refresh.busy && (
                <button className="link-btn" onClick={() => refreshDetails(true)}>Also try Google Books (uses 1 of your 1,000 free daily lookups)</button>
              )}
            </div>
          )}
        </Hero>

        <div className="book-side">
          {error && <p className="error">{error}</p>}

          <div className="segmented" role="group" aria-label="Status">
            {STATUSES.map((s) => (
              <button key={s} aria-pressed={book.status === s} onClick={() => update({ status: s })}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
          {book.status === 'read' && book.finishedAt && <span className="note" style={{ marginTop: -4 }}>Finished {day(book.finishedAt)}</span>}

          {book.status === 'reading' && (
            <Bookmark book={book} onChange={(progress) => update({ progress })} onFinish={() => update({ status: 'read' })} />
          )}

          <div className="mini-cards">
            <div className="card">
              <span className="card-label">Where it lives</span>
              <div className="mini-value">{book.room || 'No place yet'}</div>
              <label htmlFor="room" className="sr-only">Room</label>
              <input id="room" className="input" placeholder="Room, e.g. Study" value={draft.room} onChange={(e) => setDraft({ ...draft, room: e.target.value })} onBlur={saveDraft('room')} />
              <label htmlFor="shelf" className="sr-only">Shelf</label>
              <input id="shelf" className="input" placeholder="Shelf, e.g. B, top row" value={draft.shelf} onChange={(e) => setDraft({ ...draft, shelf: e.target.value })} onBlur={saveDraft('shelf')} />
              <span className="note" style={{ fontSize: 'calc(12px * var(--fs))' }}>Only you can see this.</span>
            </div>
            <LendCard
              book={book}
              value={draft.lentTo}
              onType={(v) => setDraft({ ...draft, lentTo: v })}
              onSave={saveDraft('lentTo')}
              onReturn={() => { setDraft({ ...draft, lentTo: '' }); update({ lentTo: '' }); }}
            />
          </div>

          <div className="card">
            <GenrePicker value={book.categories} onChange={(categories) => update({ categories })} />
            <div className="field">
              <label htmlFor="tags">Tags</label>
              <input id="tags" className="input" placeholder="signed, gift, favourite" value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} onBlur={saveDraft('tags')} />
              {book.tags.length > 0 && <div className="chips">{book.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
            </div>
          </div>

          <div className="card">
            <div className="field">
              <label htmlFor="notes">My notes &amp; quotes</label>
              <textarea id="notes" className="input" rows={5} placeholder="What you thought, favourite lines, who gave it to you…" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} onBlur={saveDraft('notes')} />
            </div>
          </div>

          <Facts book={book} />

          <p className="note" style={{ fontSize: 'calc(12px * var(--fs))', textAlign: 'center' }}>
            {book.coverSource ? `Cover from ${book.coverSource}` : 'No cover image'}
            {book.sources.length > 0 && ` · details from ${book.sources.join(', ')}`}
          </p>
          <div className="danger-zone">
            <button className="btn btn-danger" onClick={remove}><TrashIcon size={18} /> Remove from library</button>
          </div>
        </div>
      </div>
    </div>
  );
}
