import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { exchangeCodeForTokens, fetchGoogleUserInfo } from '@/lib/googleOAuth';
import {
  buildCookieOptions,
  encodeSessionToken,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from '@/lib/session';
import { upsertGoogleAccount } from '@/lib/villageStore';

export const dynamic = 'force-dynamic';

function getRequestOrigin(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'http';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
  return `${proto}://${host}`;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = getRequestOrigin(req);
  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const oauthErr = url.searchParams.get('error') || '';

  const store = await cookies();
  const savedState = store.get(OAUTH_STATE_COOKIE_NAME)?.value || '';

  let returnTo = '/';
  try {
    if (savedState) {
      const parsed = JSON.parse(Buffer.from(savedState, 'base64url').toString('utf8'));
      if (typeof parsed?.returnTo === 'string' && parsed.returnTo.startsWith('/')) {
        returnTo = parsed.returnTo;
      }
    }
  } catch {
    returnTo = '/';
  }

  const redirectError = (msg: string) => {
    const target = new URL(returnTo, origin);
    target.searchParams.set('oauth_error', msg);
    const res = NextResponse.redirect(target);
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return res;
  };

  if (oauthErr) {
    return redirectError(`Login Google dibatalkan (${oauthErr}).`);
  }
  if (!code || !state || !savedState || state !== savedState) {
    return redirectError('Sesi login Google tidak valid atau kedaluwarsa. Silakan coba lagi.');
  }

  try {
    const tokens = await exchangeCodeForTokens({ code, origin });
    const profile = await fetchGoogleUserInfo(tokens.access_token);

    await upsertGoogleAccount({
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
      refreshToken: tokens.refresh_token,
    });

    const sessionToken = encodeSessionToken(profile);
    const target = new URL(returnTo, origin);
    target.searchParams.set('oauth', 'connected');

    const res = NextResponse.redirect(target);
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, buildCookieOptions());
    return res;
  } catch (err) {
    return redirectError(
      err instanceof Error ? err.message : 'Gagal menyelesaikan login Google.'
    );
  }
}
