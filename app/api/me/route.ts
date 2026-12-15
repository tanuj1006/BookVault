import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { hashPassword, passwordProblem, requireUser, toMe, verifyPassword } from '@/lib/server/auth';
import type { Privacy } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const counts = await read((s) => ({
    books: s.books.filter((b) => b.ownerId === user.id && b.status !== 'wishlist').length,
    followers: s.follows.filter((f) => f.followingId === user.id && f.status === 'accepted').length,
    following: s.follows.filter((f) => f.followerId === user.id && f.status === 'accepted').length,
    requests: s.follows.filter((f) => f.followingId === user.id && f.status === 'pending').length,
  }));
  return NextResponse.json({ me: toMe(user), counts });
}

const PRIVACIES: Privacy[] = ['public', 'followers', 'private'];

/** Update name, bio, privacy and what followers see; or change password. */
export async function PATCH(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const body = await req.json().catch(() => ({}));

  let passwordHash: string | undefined;
  if (body.newPassword !== undefined) {
    if (!(await verifyPassword(String(body.currentPassword ?? ''), user.passwordHash))) {
      return NextResponse.json({ error: 'Your current password is wrong.' }, { status: 400 });
    }
    const problem = passwordProblem(String(body.newPassword));
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    passwordHash = await hashPassword(String(body.newPassword));
  }

  const updated = await mutate((s) => {
    const u = s.users.find((x) => x.id === user.id)!;
    if (typeof body.name === 'string' && body.name.trim()) u.name = body.name.trim().slice(0, 60);
    if (typeof body.bio === 'string') u.bio = body.bio.trim().slice(0, 160) || undefined;
    if (PRIVACIES.includes(body.privacy)) {
      const wasClosed = u.privacy !== 'public';
      u.privacy = body.privacy;
      // Going public accepts everyone who was waiting.
      if (wasClosed && u.privacy === 'public') {
        for (const f of s.follows) if (f.followingId === u.id) f.status = 'accepted';
      }
    }
    if (typeof body.showRatings === 'boolean') u.showRatings = body.showRatings;
    if (typeof body.showNotes === 'boolean') u.showNotes = body.showNotes;
    if (passwordHash) u.passwordHash = passwordHash;
    return toMe(u);
  });
  return NextResponse.json({ me: updated });
}
