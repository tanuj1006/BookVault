import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { normalizeUsername, requireUser } from '@/lib/server/auth';
import { toPublic } from '@/lib/server/social';
import type { PublicUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Your follow requests, followers and the people you follow. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const lists = await read((s) => {
    const byId = (id: string) => s.users.find((u) => u.id === id);
    const pick = (ids: string[]) => ids.map(byId).filter((u): u is NonNullable<typeof u> => !!u).map(toPublic);
    return {
      requests: pick(s.follows.filter((f) => f.followingId === user.id && f.status === 'pending').map((f) => f.followerId)),
      followers: pick(s.follows.filter((f) => f.followingId === user.id && f.status === 'accepted').map((f) => f.followerId)),
      following: pick(s.follows.filter((f) => f.followerId === user.id && f.status === 'accepted').map((f) => f.followingId)),
      requested: pick(s.follows.filter((f) => f.followerId === user.id && f.status === 'pending').map((f) => f.followingId)),
    } satisfies Record<string, PublicUser[]>;
  });
  return NextResponse.json(lists);
}

/** { action: 'accept' | 'decline' | 'remove', username } — answer a request or remove a follower. */
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const body = await req.json().catch(() => ({}));
  const username = normalizeUsername(String(body.username ?? ''));
  const action = String(body.action ?? '');
  if (!['accept', 'decline', 'remove'].includes(action)) {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  const ok = await mutate((s) => {
    const other = s.users.find((u) => u.username === username);
    if (!other) return false;
    const f = s.follows.find((x) => x.followerId === other.id && x.followingId === user.id);
    if (!f) return false;
    if (action === 'accept') f.status = 'accepted';
    else s.follows = s.follows.filter((x) => x !== f);
    return true;
  });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
