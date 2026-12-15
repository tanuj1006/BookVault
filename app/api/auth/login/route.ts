import { NextRequest, NextResponse } from 'next/server';
import { read } from '@/lib/server/db';
import {
  clearFailures,
  clientKey,
  createSession,
  normalizeUsername,
  recordFailure,
  setSessionCookie,
  toMe,
  tooManyAttempts,
  verifyPassword,
} from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const username = normalizeUsername(String(body.username ?? ''));
  const password = String(body.password ?? '');
  const key = clientKey(req, username);

  if (tooManyAttempts(key)) {
    return NextResponse.json({ error: 'Too many tries. Wait 15 minutes and try again.' }, { status: 429 });
  }

  const user = await read((s) => s.users.find((u) => u.username === username) ?? null);
  const ok = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !ok) {
    recordFailure(key);
    return NextResponse.json({ error: 'Wrong username or password.' }, { status: 401 });
  }

  clearFailures(key);
  const { token, expires } = await createSession(user.id);
  const res = NextResponse.json({ me: toMe(user) });
  setSessionCookie(req, res, token, expires);
  return res;
}
