import { NextRequest, NextResponse } from 'next/server';
import { read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { canView, forOthers, toPublic } from '@/lib/server/social';
import type { FeedItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Recent "added" and "finished" activity from the people you follow. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;

  const data = await read((s) => {
    const followed = s.follows
      .filter((f) => f.followerId === user.id && f.status === 'accepted')
      .map((f) => s.users.find((u) => u.id === f.followingId))
      .filter((u): u is NonNullable<typeof u> => !!u && canView(s, user, u));

    const items: FeedItem[] = [];
    for (const owner of followed) {
      const pub = toPublic(owner);
      for (const b of s.books) {
        if (b.ownerId !== owner.id) continue;
        const book = forOthers(b, owner);
        if (b.status !== 'wishlist') items.push({ id: `${b.id}-added`, kind: 'added', at: b.addedAt, user: pub, book });
        if (b.status === 'read' && b.finishedAt) items.push({ id: `${b.id}-finished`, kind: 'finished', at: b.finishedAt, user: pub, book });
      }
    }
    items.sort((a, b) => b.at.localeCompare(a.at));

    const myKeys = new Set(s.books.filter((b) => b.ownerId === user.id).map((b) => b.isbn ?? `${b.title}|${b.authors[0] ?? ''}`.toLowerCase()));
    return {
      friends: followed.map(toPublic),
      items: items.slice(0, 60).map((i) => ({
        ...i,
        haveIt: myKeys.has(i.book.isbn ?? `${i.book.title}|${i.book.authors[0] ?? ''}`.toLowerCase()),
      })),
    };
  });
  return NextResponse.json(data);
}
