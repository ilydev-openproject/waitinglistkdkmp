import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { buildGoogleAuthUrl, isGoogleOAuthConfigured } from '@/lib/googleOAuth';
import { buildCookieOptions, OAUTH_STATE_COOKIE_NAME } from '@/lib/session';

export const dynamic = 'force-dynamic';

function getRequestOrigin(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'http';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
  return `${proto}://${host}`;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const returnToRaw = searchParams.get('returnTo') || '/';
  const returnTo = returnToRaw.startsWith('/') ? returnToRaw : '/';
  const origin = getRequestOrigin(req);

  if (!isGoogleOAuthConfigured()) {
    const fallbackUrl = new URL(returnTo, origin);
    fallbackUrl.searchParams.set('oauth_error', 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET belum diset di server.');
    return NextResponse.redirect(fallbackUrl);
  }

  const nonce = crypto.randomBytes(16).toString('base64url');
  const statePayload = JSON.stringify({ nonce, returnTo });
  const stateB64 = Buffer.from(statePayload, 'utf8').toString('base64url');

  const authUrl = buildGoogleAuthUrl({ origin, state: stateB64 });
  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, stateB64, buildCookieOptions(600));
  return res;
}
