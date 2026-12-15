import { NextRequest, NextResponse } from 'next/server';
import { mutate } from '@/lib/server/db';
import { normalizeUsername, requireUser } from '@/lib/server/auth';
import { relation } from '@/lib/server/social';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ username: string }> };

/** Follow someone. Public accounts accept straight away; others get a request to approve. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const username = normalizeUsername(decodeURIComponent((await params).username));

  const result = await mutate((s) => {
    const target = s.users.find((u) => u.username === username);
    if (!target) return { error: 'No one has that username.', status: 404 };
    if (target.id === user.id) return { error: "You can't follow yourself.", status: 400 };
    if (target.privacy === 'private') return { error: 'This account is private.', status: 403 };
    if (!s.follows.some((f) => f.followerId === user.id && f.followingId === target.id)) {
      s.follows.push({
        followerId: user.id,
        followingId: target.id,
        status: target.privacy === 'public' ? 'accepted' : 'pending',
        createdAt: new Date().toISOString(),
      });
    }
    return { relation: relation(s, user.id, target.id) };
  });
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}

/** Unfollow, or cancel a request. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const username = normalizeUsername(decodeURIComponent((await params).username));
  await mutate((s) => {
    const target = s.users.find((u) => u.username === username);
    if (target) s.follows = s.follows.filter((f) => !(f.followerId === user.id && f.followingId === target.id));
  });
  return NextResponse.json({ relation: 'none' });
}
