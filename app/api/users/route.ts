import { NextRequest, NextResponse } from 'next/server';
import { read } from '@/lib/server/db';
import { normalizeUsername, requireUser } from '@/lib/server/auth';
import { relation, toPublic } from '@/lib/server/social';

export const dynamic = 'force-dynamic';

/** Find people by @username or name. "Only me" accounts appear only on an exact @username match. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const q = normalizeUsername(req.nextUrl.searchParams.get('q') ?? '');
  if (q.length < 2) return NextResponse.json({ users: [] });

  const users = await read((s) =>
    s.users
      .filter((u) => u.id !== user.id)
      .filter((u) => {
        if (u.username === q) return true;
        if (u.privacy === 'private') return false;
        return u.username.includes(q) || u.name.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(b.username.startsWith(q)) - Number(a.username.startsWith(q)))
      .slice(0, 20)
      .map((u) => ({
        ...toPublic(u),
        relation: relation(s, user.id, u.id),
        books: s.books.filter((b) => b.ownerId === u.id && b.status !== 'wishlist').length,
      })),
  );
  return NextResponse.json({ users });
}
