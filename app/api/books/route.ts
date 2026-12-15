import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { newId, requireUser } from '@/lib/server/auth';
import { coverSourceName, downloadFirstCover } from '@/lib/server/covers';
import { openLibraryIsbnCover } from '@/lib/server/search';
import { toIsbn13 } from '@/lib/isbn';
import { cleanGenres } from '@/lib/genres';
import { STATUSES, type Book, type NewBookInput } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Your own books. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ books: await read((s) => s.books.filter((b) => b.ownerId === user.id)) });
}

const str = (v: unknown, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const strList = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => str(x, 80)).filter((x): x is string => !!x).slice(0, 30) : [];
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;

  let input: NewBookInput;
  try {
    input = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const title = str(input.title);
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

  const now = new Date().toISOString();
  const status = STATUSES.includes(input.status) ? input.status : 'unread';
  const isbn = toIsbn13(input.isbn);
  const book: Book = {
    id: newId(),
    ownerId: user.id,
    title,
    subtitle: str(input.subtitle),
    authors: strList(input.authors),
    isbn,
    year: num(input.year),
    pages: num(input.pages),
    publisher: str(input.publisher),
    description: str(input.description, 5000),
    categories: cleanGenres(strList(input.categories)),
    genreCheckedAt: now,
    language: str(input.language, 40),
    status,
    room: str(input.room, 60),
    shelf: str(input.shelf, 60),
    tags: strList(input.tags).map((t) => t.replace(/^#/, '').toLowerCase()),
    favourite: false,
    sources: strList(input.sources),
    addedAt: now,
    updatedAt: now,
    finishedAt: status === 'read' ? now : undefined,
  };

  // Cover: the one picked first, then Open Library by ISBN, then every other candidate.
  if (input.coverUrl !== null) {
    const urls = [input.coverUrl, isbn ? openLibraryIsbnCover(isbn) : undefined, ...(input.coverCandidates ?? [])]
      .filter((u): u is string => typeof u === 'string');
    const saved = await downloadFirstCover(book.id, [...new Set(urls)].slice(0, 8));
    if (saved) {
      book.coverFile = saved.file;
      book.coverSource = coverSourceName(saved.url);
    }
  }

  await mutate((s) => {
    s.books.push(book);
  });
  return NextResponse.json({ book }, { status: 201 });
}
