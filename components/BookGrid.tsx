'use client';

import Link from 'next/link';
import Cover from './Cover';
import { coverSrc } from '@/lib/client';
import type { Book } from '@/lib/types';

/** Covers in a grid with the title and author under each, as in the Soft design. */
export default function BookGrid({
  books,
  badge,
  sub,
}: {
  books: Book[];
  badge?: (b: Book) => string | null | undefined;
  /** Second caption line; the first author by default. */
  sub?: (b: Book) => string | undefined;
}) {
  return (
    <div className="grid">
      {books.map((b) => {
        const tag = badge?.(b);
        return (
          <Link key={b.id} href={`/book/${b.id}`} className="grid-item" title={`${b.title}${b.authors[0] ? ` by ${b.authors[0]}` : ''}`}>
            <span style={{ position: 'relative', display: 'block' }}>
              <Cover title={b.title} authors={b.authors} src={coverSrc(b)} />
              {tag && <span className="badge">{tag}</span>}
            </span>
            <span className="grid-cap">{b.title}</span>
            <span className="grid-sub">{sub ? sub(b) : b.authors[0] ?? ' '}</span>
          </Link>
        );
      })}
    </div>
  );
}
