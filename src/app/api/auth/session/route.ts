import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getServerSession, SESSION_COOKIE_NAME } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getServerSession();
  const includeToken = new URL(req.url).searchParams.get('include_token') === '1';
  let token: string | undefined;
  if (includeToken && session) {
    const store = await cookies();
    token = store.get(SESSION_COOKIE_NAME)?.value;
  }
  return NextResponse.json({
    ok: true,
    user: session
      ? { email: session.email, name: session.name, picture: session.picture }
      : null,
    ...(token ? { token } : {}),
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
