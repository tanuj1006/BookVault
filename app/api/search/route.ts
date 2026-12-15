import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { searchBooks } from '@/lib/server/search';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // Signed-in users only, so strangers can't use up your Google Books quota.
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (q.length < 2) return NextResponse.json({ results: [], errors: [] });
  return NextResponse.json(await searchBooks(q, req.nextUrl.searchParams.get('fresh') === '1'));
}
