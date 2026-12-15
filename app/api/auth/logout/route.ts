import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, clearSessionCookie, endSession } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  await endSession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
