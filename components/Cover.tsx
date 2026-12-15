'use client';

import { useState } from 'react';

// Soft look: calm, grown-up colours for drawn covers. The third value tints the book page behind it.
const PALETTE: [string, string, string][] = [
  ['#E4572E', '#FFFFFF', '#F7DDD3'],
  ['#264653', '#FFFFFF', '#D9E3E5'],
  ['#E9C46A', '#1B1B1B', '#F6ECD2'],
  ['#1B1B1B', '#F2F1EE', '#E4E2DD'],
  ['#D8D3C8', '#1B1B1B', '#ECE9E2'],
  ['#7A8FA6', '#FFFFFF', '#E1E6EC'],
  ['#8C5A44', '#FFFFFF', '#EEDFD7'],
  ['#5B6B4E', '#FFFFFF', '#E2E6DC'],
];

function pick(title: string) {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** A soft background colour that goes with this book's (drawn) cover. */
export const tintFor = (title: string) => pick(title)[2];

/**
 * Shows the cover image, or draws a typographic cover from the title and author
 * when there is no image (or it fails to load).
 */
export default function Cover({
  title,
  authors,
  src,
  large,
}: {
  title: string;
  authors: string[];
  src?: string;
  large?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (src && src !== failedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="cover" src={src} alt={`Cover of ${title}`} loading="lazy" onError={() => setFailedSrc(src)} />
    );
  }
  const [bg, fg] = pick(title);
  return (
    <div className={`cover cover-drawn${large ? ' is-large' : ''}`} style={{ background: bg, color: fg }} role="img" aria-label={`Cover of ${title}`}>
      <span className="cover-title">{title}</span>
      <span className="cover-author">{authors[0] ?? ''}</span>
    </div>
  );
}
