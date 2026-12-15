'use client';

import { useState } from 'react';
import { GENRES, MAX_GENRES } from '@/lib/genres';

/**
 * Genre chips. Shows the chosen genres with a "Change" button; when there are none it opens
 * straight away and asks, because no book source knew the genre.
 */
export default function GenrePicker({
  value,
  onChange,
  auto = false,
  id = 'genre',
}: {
  value: string[];
  onChange: (genres: string[]) => void;
  /** True when the current genres were filled in automatically. */
  auto?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const missing = value.length === 0;
  const showAll = open || missing;

  const toggle = (g: string) => {
    if (missing) setOpen(true); // stay open after the first pick so a second can be added
    if (value.includes(g)) onChange(value.filter((x) => x !== g));
    else onChange(value.length >= MAX_GENRES ? [...value.slice(1), g] : [...value, g]);
  };

  return (
    <div className={`field genre-field${missing ? ' genre-missing' : ''}`} id={id}>
      <div className="genre-head">
        <span className="label">Genre</span>
        {!missing && (
          <button type="button" className="link-btn" onClick={() => setOpen(!open)} aria-expanded={showAll}>
            {open ? 'Done' : 'Change'}
          </button>
        )}
      </div>

      {missing && (
        <p className="genre-prompt" role="status">
          We couldn&apos;t find this book&apos;s genre. What kind of book is it?
        </p>
      )}

      {!showAll && (
        <div className="chips">
          {value.map((g) => <span key={g} className="tag">{g}</span>)}
          {auto && <span className="note" style={{ fontSize: 'calc(12px * var(--fs))', alignSelf: 'center' }}>Filled in for you</span>}
        </div>
      )}

      {showAll && (
        <div className="chips" role="group" aria-label={`Pick up to ${MAX_GENRES} genres`}>
          {GENRES.map((g) => (
            <button type="button" key={g} className="chip chip-sm" aria-pressed={value.includes(g)} onClick={() => toggle(g)}>
              {g}
            </button>
          ))}
        </div>
      )}
      {showAll && <span className="note">Pick up to {MAX_GENRES}. The first one decides which shelf it sits on.</span>}
    </div>
  );
}
