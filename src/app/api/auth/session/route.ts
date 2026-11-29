import { NextResponse } from 'next/server';
import { getServerSession, SESSION_COOKIE_NAME } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({
    ok: true,
    user: session
      ? { email: session.email, name: session.name, picture: session.picture }
      : null,
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
