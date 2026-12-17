import { NextResponse } from 'next/server';
import { verifyPassword } from '@/lib/crypto';
import { buildCookieOptions, encodeSessionToken, SESSION_COOKIE_NAME } from '@/lib/session';
import { buildVillageHealth, getAllResolvedVillages } from '@/villages';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || '').trim().toLowerCase();
    const password = String(body?.password || '').trim();
    const requestedDesa = String(body?.desa || '').trim().toLowerCase();

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: 'Username dan password wajib diisi.' },
        { status: 400 }
      );
    }

    const villages = await getAllResolvedVillages();
    const candidates = requestedDesa
      ? villages.filter((v) => v.slug === requestedDesa)
      : villages;

    const matched = candidates.find((v) => {
      if (v.loginUsername && v.loginPasswordHash) {
        return (
          v.loginUsername.toLowerCase() === username &&
          verifyPassword(password, v.loginPasswordHash)
        );
      }
      // Default per-village credentials when admin hasn't overridden them yet:
      // username: "admin", password: "<nama desa>" (e.g. "pakem", "prawoto", "baturejo")
      const passLower = password.toLowerCase();
      return (
        username === 'admin' &&
        (passLower === v.slug.toLowerCase() || passLower === v.desa.toLowerCase())
      );
    });

    if (!matched) {
      return NextResponse.json(
        {
          ok: false,
          error: requestedDesa
            ? 'Username atau password salah untuk desa tersebut.'
            : 'Username atau password tidak cocok dengan akun desa mana pun.',
        },
        { status: 401 }
      );
    }

    const operatorIdentity = {
      email: `operator:${matched.slug}`,
      name: `${username} (${matched.desa})`,
      picture: '',
    };
    const token = encodeSessionToken(operatorIdentity);

    const res = NextResponse.json({
      ok: true,
      token,
      username,
      village: buildVillageHealth(matched, { ...operatorIdentity, exp: 0 }),
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, buildCookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memproses login.' },
      { status: 500 }
    );
  }
}
