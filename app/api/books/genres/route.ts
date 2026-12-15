import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { lookupBook } from '@/lib/server/search';
import { isGenre, toGenres } from '@/lib/genres';
import type { Book } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Look-ups per call, so a big library is filled in over a few calls and stays inside search quotas. */
const LOOKUPS_PER_CALL = 20;

/** Asks the free book sources what kind of book this is: saved searches, Open Library and Apple (no Google quota). */
async function lookUp(b: Book): Promise<{ genres: string[]; ok: boolean }> {
  try {
    const { matches, errors } = await lookupBook(b, false);
    const genres = toGenres(matches.flatMap((r) => r.categories));
    return { genres, ok: genres.length > 0 || errors.length === 0 };
  } catch {
    return { genres: [], ok: false };
  }
}

/**
 * Fills in genres for your books: tidies labels already saved, then looks up books that have none.
 * Books that no source knows are left empty, and the app asks you to pick a genre for them.
 */
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;

  const books = await read((s) => s.books.filter((b) => b.ownerId === user.id));
  const updates = new Map<string, { categories: string[]; checked?: boolean; was: string }>();

  // 1. Labels saved before genres existed ("Fiction / General"): map them, no look-up needed.
  for (const b of books) {
    if (b.categories.length && !b.categories.every(isGenre)) {
      updates.set(b.id, { categories: toGenres(b.categories), was: JSON.stringify(b.categories) });
    }
  }

  // 2. Books with no genre that haven't been looked up yet.
  const todo = books.filter((b) => !b.genreCheckedAt && !(updates.get(b.id)?.categories ?? b.categories).length);
  const batch = todo.slice(0, LOOKUPS_PER_CALL);
  for (const b of batch) {
    const { genres, ok } = await lookUp(b);
    // A source that was down might know it next time, so only mark it checked when every source answered.
    updates.set(b.id, { categories: genres, checked: ok || genres.length > 0, was: JSON.stringify(b.categories) });
  }

  const now = new Date().toISOString();
  let filled = 0;
  await mutate((s) => {
    for (const b of s.books) {
      const u = updates.get(b.id);
      // Skip a book whose genres were edited while we were looking it up.
      if (!u || b.ownerId !== user.id || JSON.stringify(b.categories) !== u.was) continue;
      if (u.categories.length && !b.categories.length) filled++;
      b.categories = u.categories;
      if (u.checked) b.genreCheckedAt = now;
    }
  });

  const after = await read((s) => s.books.filter((b) => b.ownerId === user.id));
  return NextResponse.json({
    filled,
    remaining: Math.max(0, todo.length - batch.length),
    missing: after.filter((b) => !b.categories.length).map((b) => ({ id: b.id, title: b.title })),
  });
}
