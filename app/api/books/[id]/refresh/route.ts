import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { coverSourceName, downloadFirstCover } from '@/lib/server/covers';
import { lookupBook, openLibraryDescription, openLibraryIsbnCover } from '@/lib/server/search';
import { toGenres } from '@/lib/genres';
import type { Book } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const LABEL: Record<string, string> = {
  categories: 'genre', description: 'description', pages: 'page count', year: 'year',
  publisher: 'publisher', language: 'language', subtitle: 'subtitle', cover: 'cover',
};

/** What this book is still missing. */
function missingOf(b: Book): string[] {
  const out: string[] = [];
  if (!b.categories.length) out.push('categories');
  if (!b.description) out.push('description');
  if (!b.pages) out.push('pages');
  if (!b.year) out.push('year');
  if (!b.publisher) out.push('publisher');
  if (!b.language) out.push('language');
  if (!b.coverFile) out.push('cover');
  return out;
}

/**
 * Looks the book up again and fills in only what is missing; nothing you entered is replaced.
 * By default it uses only free sources (saved searches, Open Library, Apple). With
 * {"google": true} it also asks Google Books, which uses one lookup of its free daily quota.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const body = await req.json().catch(() => ({}));
  const withGoogle = body?.google === true;

  const book = await read((s) => s.books.find((b) => b.id === id && b.ownerId === user.id) ?? null);
  if (!book) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const before = missingOf(book);
  if (!before.length) return NextResponse.json({ book, filled: [], missing: [], usedGoogle: false });

  const { matches, errors } = await lookupBook(book, withGoogle);
  const patch: Partial<Book> = {};
  const first = <K extends keyof Book>(pick: (r: (typeof matches)[number]) => Book[K] | undefined) => {
    for (const r of matches) {
      const v = pick(r);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return undefined;
  };

  if (!book.categories.length) {
    const g = toGenres(matches.flatMap((r) => r.categories));
    if (g.length) patch.categories = g;
  }
  if (!book.description) {
    patch.description = first<'description'>((r) => r.description);
    if (!patch.description) {
      const work = matches.find((r) => r.olWork)?.olWork;
      if (work) patch.description = await openLibraryDescription(work);
    }
  }
  if (!book.pages) patch.pages = first<'pages'>((r) => r.pages);
  if (!book.year) patch.year = first<'year'>((r) => r.year);
  if (!book.publisher) patch.publisher = first<'publisher'>((r) => r.publisher);
  if (!book.language) patch.language = first<'language'>((r) => r.language);
  if (!book.subtitle) patch.subtitle = first<'subtitle'>((r) => r.subtitle);

  let cover: { file: string; url: string } | null = null;
  if (!book.coverFile) {
    const urls = [book.isbn ? openLibraryIsbnCover(book.isbn) : undefined, ...matches.flatMap((r) => r.covers.map((c) => c.url))]
      .filter((u): u is string => !!u);
    cover = await downloadFirstCover(book.id, [...new Set(urls)].slice(0, 8));
  }

  const now = new Date().toISOString();
  const updated = await mutate((s) => {
    const b = s.books.find((x) => x.id === id && x.ownerId === user.id);
    if (!b) return null;
    // Only fill fields that are still empty (they may have been edited meanwhile).
    for (const [k, v] of Object.entries(patch) as [keyof Book, never][]) {
      const cur = b[k] as unknown;
      const empty = cur === undefined || cur === null || cur === '' || (Array.isArray(cur) && cur.length === 0);
      if (v !== undefined && empty) (b as unknown as Record<string, unknown>)[k] = v;
    }
    if (cover && !b.coverFile) {
      b.coverFile = cover.file;
      b.coverSource = coverSourceName(cover.url);
    }
    if (matches.length) b.sources = [...new Set([...b.sources, ...matches.flatMap((r) => r.sources)])];
    b.genreCheckedAt = now;
    b.updatedAt = now;
    return { ...b };
  });
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const after = missingOf(updated);
  const filled = before.filter((k) => !after.includes(k)).map((k) => LABEL[k]);
  return NextResponse.json({
    book: updated,
    filled,
    missing: after.map((k) => LABEL[k]),
    usedGoogle: withGoogle,
    found: matches.length > 0,
    errors,
    googleAvailable: !!process.env.GOOGLE_BOOKS_API_KEY,
  });
}
