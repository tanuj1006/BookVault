import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import {
  createSession,
  hashPassword,
  newId,
  normalizeUsername,
  passwordProblem,
  setSessionCookie,
  toMe,
  usernameProblem,
} from '@/lib/server/auth';
import type { Privacy, User } from '@/lib/types';

export const dynamic = 'force-dynamic';

const PRIVACIES: Privacy[] = ['public', 'followers', 'private'];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const username = normalizeUsername(String(body.username ?? ''));
  const name = String(body.name ?? '').trim().slice(0, 60) || username;
  const password = String(body.password ?? '');
  const privacy: Privacy = PRIVACIES.includes(body.privacy) ? body.privacy : 'followers';

  const problem = usernameProblem(username) ?? passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  // BOOKVAULT_SIGNUP=closed in .env.local stops new sign-ups (the very first account is always allowed).
  const userCount = await read((s) => s.users.length);
  if (process.env.BOOKVAULT_SIGNUP === 'closed' && userCount > 0) {
    return NextResponse.json({ error: 'New sign-ups are switched off on this BookVault.' }, { status: 403 });
  }

  const passwordHash = await hashPassword(password);
  const user: User = {
    id: newId(),
    username,
    name,
    privacy,
    showRatings: true,
    showNotes: false,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  const created = await mutate((s) => {
    if (s.users.some((u) => u.username === username)) return false;
    s.users.push(user);
    // The first account takes over the books added before accounts existed.
    if (s.users.length === 1) for (const b of s.books) if (!b.ownerId) b.ownerId = user.id;
    return true;
  });
  if (!created) return NextResponse.json({ error: 'That username is taken.' }, { status: 409 });

  const { token, expires } = await createSession(user.id);
  const res = NextResponse.json({ me: toMe(user) }, { status: 201 });
  setSessionCookie(req, res, token, expires);
  return res;
}

/** GET /api/auth/signup?username=x → is it free? */
export async function GET(req: NextRequest) {
  const username = normalizeUsername(req.nextUrl.searchParams.get('username') ?? '');
  const problem = usernameProblem(username);
  if (problem) return NextResponse.json({ available: false, reason: problem });
  const taken = await read((s) => s.users.some((u) => u.username === username));
  return NextResponse.json({ available: !taken, reason: taken ? 'That username is taken.' : null });
}
