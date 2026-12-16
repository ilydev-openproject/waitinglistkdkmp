import { cookies, headers } from 'next/headers';
import { signPayload, verifySignature } from './crypto';

export const SESSION_COOKIE_NAME = 'kdkmp_session';
export const OAUTH_STATE_COOKIE_NAME = 'kdkmp_oauth_state';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14; // 14 days

export interface AuthSession {
  email: string;
  name: string;
  picture: string;
  exp: number;
}

export function encodeSessionToken(user: {
  email: string;
  name?: string;
  picture?: string;
}): string {
  const payload: AuthSession = {
    email: user.email.trim().toLowerCase(),
    name: (user.name || user.email).trim(),
    picture: (user.picture || '').trim(),
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(b64);
  return `${b64}.${sig}`;
}

export function decodeSessionToken(token?: string | null): AuthSession | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const b64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!verifySignature(b64, sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as AuthSession;
    if (!parsed?.email || !parsed?.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<AuthSession | null> {
  const store = await cookies();
  const cookieToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (cookieToken) {
    const decoded = decodeSessionToken(cookieToken);
    if (decoded) return decoded;
  }
  const hdrs = await headers();
  const headerToken = hdrs.get('x-kdkmp-session')?.trim();
  if (headerToken) {
    return decodeSessionToken(headerToken);
  }
  const authHeader = hdrs.get('authorization')?.trim() || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return decodeSessionToken(authHeader.slice(7).trim());
  }
  return null;
}

export function buildCookieOptions(maxAge = SESSION_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}
