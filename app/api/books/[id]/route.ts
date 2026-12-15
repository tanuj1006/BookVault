import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { removeCover } from '@/lib/server/covers';
import { canView, forOthers, toPublic } from '@/lib/server/social';
import { MAX_GENRES, isGenre } from '@/lib/genres';
import { EDITABLE_FIELDS, STATUSES, type Book, type BookPatch } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 });

/** Your own book in full, or a friend's book without private details. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const found = await read((s) => {
    const book = s.books.find((b) => b.id === id);
    if (!book) return null;
    if (book.ownerId === user.id) return { book, own: true, owner: toPublic(user) };
    const owner = s.users.find((u) => u.id === book.ownerId);
    if (!owner || !canView(s, user, owner)) return null;
    return { book: forOthers(book, owner), own: false, owner: toPublic(owner) };
  });
  return found ? NextResponse.json(found) : notFound();
}

function clean(patch: Record<string, unknown>): BookPatch {
  const out: Record<string, unknown> = {};
  for (const k of EDITABLE_FIELDS) {
    if (!(k in patch)) continue;
    const v = patch[k];
    switch (k) {
      case 'categories':
        // Only genres from the list, so shelves group cleanly.
        if (Array.isArray(v)) out[k] = [...new Set(v.filter((x): x is string => typeof x === 'string' && isGenre(x)))].slice(0, MAX_GENRES);
        break;
      case 'authors':
      case 'tags':
        if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string' && x.trim()).map((x: string) => x.trim().slice(0, 80)).slice(0, 30);
        break;
      case 'favourite':
        out[k] = v === true;
        break;
      case 'status':
        if (STATUSES.includes(v as Book['status'])) out[k] = v;
        break;
      case 'rating':
        out[k] = typeof v === 'number' ? Math.max(0, Math.min(5, Math.round(v))) : undefined;
        break;
      case 'progress':
        out[k] = typeof v === 'number' ? Math.max(0, Math.min(100, Math.round(v))) : undefined;
        break;
      case 'year':
      case 'pages':
        out[k] = typeof v === 'number' && v > 0 ? Math.round(v) : undefined;
        break;
      case 'notes':
        out[k] = typeof v === 'string' && v.trim() ? v.slice(0, 20000) : undefined;
        break;
      default:
        out[k] = typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : undefined;
    }
  }
  return out as BookPatch;
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const patch = clean(body);
  const now = new Date().toISOString();
  const book = await mutate((s) => {
    const i = s.books.findIndex((b) => b.id === id && b.ownerId === user.id);
    if (i < 0) return null;
    const b = s.books[i];
    const next: Book = { ...b, ...patch, updatedAt: now };
    if (patch.status === 'read' && b.status !== 'read') {
      next.finishedAt = now;
      next.progress = 100;
    }
    if (patch.status && patch.status !== 'read') next.finishedAt = undefined;
    if ('lentTo' in patch && patch.lentTo !== b.lentTo) {
      // Keep a lending history, like the "date due" card in a library book.
      const loans = [...(b.loans ?? [])];
      const open = loans.findLast((l) => !l.back);
      if (open) open.back = now;
      if (patch.lentTo) loans.push({ to: patch.lentTo, out: now });
      next.loans = loans.slice(-20);
      next.lentAt = patch.lentTo ? now : undefined;
    }
    s.books[i] = next;
    return next;
  });
  return book ? NextResponse.json({ book }) : notFound();
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const book = await mutate((s) => {
    const b = s.books.find((x) => x.id === id && x.ownerId === user.id);
    if (b) s.books = s.books.filter((x) => x.id !== id);
    return b ?? null;
  });
  if (!book) return notFound();
  await removeCover(book.coverFile);
  return NextResponse.json({ ok: true });
}
