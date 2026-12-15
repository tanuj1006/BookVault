import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { newId, requireUser } from '@/lib/server/auth';
import { copyCover } from '@/lib/server/covers';
import { canView, sameBookKey } from '@/lib/server/social';
import type { Book } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Add a book you saw on someone's shelf to your own wishlist. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;

  const source = await read((s) => {
    const book = s.books.find((b) => b.id === id);
    const owner = book && s.users.find((u) => u.id === book.ownerId);
    if (!book || !owner || !canView(s, user, owner)) return null;
    const mine = s.books.find(
      (b) => b.ownerId === user.id && ((book.isbn && b.isbn === book.isbn) || sameBookKey(b) === sameBookKey(book)),
    );
    return { book, mine };
  });
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (source.mine) return NextResponse.json({ book: source.mine, already: true });

  const b = source.book;
  const now = new Date().toISOString();
  const copy: Book = {
    id: newId(),
    ownerId: user.id,
    title: b.title,
    subtitle: b.subtitle,
    authors: b.authors,
    isbn: b.isbn,
    year: b.year,
    pages: b.pages,
    publisher: b.publisher,
    description: b.description,
    categories: b.categories,
    language: b.language,
    status: 'wishlist',
    tags: [],
    favourite: false,
    sources: b.sources,
    coverSource: b.coverSource,
    addedAt: now,
    updatedAt: now,
  };
  if (b.coverFile) copy.coverFile = (await copyCover(b.coverFile, copy.id)) ?? undefined;
  await mutate((s) => {
    s.books.push(copy);
  });
  return NextResponse.json({ book: copy, already: false }, { status: 201 });
}
