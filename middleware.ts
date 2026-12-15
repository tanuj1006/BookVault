import { NextRequest, NextResponse } from 'next/server';

/**
 * Sends signed-out visitors to /login. This only checks that a session cookie exists;
 * every API route checks that the session is real (lib/server/auth.ts).
 */
export function middleware(req: NextRequest) {
  if (req.cookies.get('bv_session')?.value) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = req.nextUrl.pathname === '/' ? '' : `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the login page, the API, Next's own files and the app icon/manifest.
  matcher: ['/((?!login|api|_next|icon|manifest|favicon).*)'],
};
