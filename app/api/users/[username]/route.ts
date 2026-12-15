import { NextRequest, NextResponse } from 'next/server';
import { read } from '@/lib/server/db';
import { normalizeUsername, requireUser } from '@/lib/server/auth';
import { canView, forOthers, inCommon, relation, toPublic } from '@/lib/server/social';
import type { Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ username: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const viewer = await requireUser(req);
  if (viewer instanceof NextResponse) return viewer;
  const username = normalizeUsername(decodeURIComponent((await params).username));

  const profile = await read((s): Profile | null => {
    const owner = s.users.find((u) => u.username === username);
    if (!owner) return null;
    const isMe = owner.id === viewer.id;
    const allowed = canView(s, viewer, owner);
    const theirs = s.books.filter((b) => b.ownerId === owner.id);
    const mine = s.books.filter((b) => b.ownerId === viewer.id);
    return {
      user: toPublic(owner),
      counts: {
        books: theirs.filter((b) => b.status !== 'wishlist').length,
        followers: s.follows.filter((f) => f.followingId === owner.id && f.status === 'accepted').length,
        following: s.follows.filter((f) => f.followerId === owner.id && f.status === 'accepted').length,
      },
      isMe,
      relation: isMe ? 'none' : relation(s, viewer.id, owner.id),
      followsMe: s.follows.some((f) => f.followerId === owner.id && f.followingId === viewer.id && f.status === 'accepted'),
      canView: allowed,
      books: allowed
        ? theirs.map((b) => (isMe ? b : forOthers(b, owner))).sort((a, b) => b.addedAt.localeCompare(a.addedAt))
        : [],
      inCommon: isMe ? 0 : inCommon(mine, theirs),
    };
  });
  return profile ? NextResponse.json(profile) : NextResponse.json({ error: 'No one has that username.' }, { status: 404 });
}
