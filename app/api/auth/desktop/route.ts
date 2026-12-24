import { NextResponse } from 'next/server';
import { checkDesktopToken, createSession, logSignIn, sessionCookie, trustedHost } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * The Mac app's window opens /api/auth/desktop?t=<launch secret> and is signed in. The secret is
 * random per launch, known only to the app and this server (OPENCONNECT_DESKTOP_TOKEN), and the
 * server listens on the Mac's loopback address only. Anything else gets the sign-in page.
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  if (!trustedHost(request.headers.get('host')) || !checkDesktopToken(url.searchParams.get('t'))) {
    logSignIn(request, false, 'wrong app token');
    return new Response(null, { status: 303, headers: { location: '/login' } });
  }
  const token = createSession(request.headers.get('user-agent'));
  const res = new NextResponse(null, { status: 303, headers: { location: '/', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  res.headers.append('set-cookie', sessionCookie(request, token));
  return res;
}
