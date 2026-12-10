import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/session';
import { pingSpreadsheet } from '@/lib/sheets';
import {
  buildVillageHealth,
  canClaimVillage,
  getResolvedVillageConfig,
} from '@/villages';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const [village, session] = await Promise.all([
    getResolvedVillageConfig(searchParams.get('desa')),
    getServerSession(),
  ]);
  if (!village) {
    return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json(buildVillageHealth(village, session));
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const desaSlug = typeof body?.desa === 'string' ? body.desa : searchParams.get('desa');
  const [village, session] = await Promise.all([
    getResolvedVillageConfig(desaSlug),
    getServerSession(),
  ]);
  if (!village) {
    return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
  }
  if (!session?.email || !canClaimVillage(village, session.email)) {
    return NextResponse.json(
      { ok: false, error: 'Hanya pemilik desa yang dapat mengetes koneksi. Silakan login dengan akun pemilik.' },
      { status: session?.email ? 403 : 401 }
    );
  }
  if (village.locked) {
    return NextResponse.json(
      { ok: false, error: 'Aplikasi desa ini sudah dikunci oleh admin.' },
      { status: 423 }
    );
  }

  try {
    const target = String(body?.target || 'sheet');

    if (target === 'gemini') {
      const apiKey = village.geminiApiKey;
      const model = village.geminiModel;
      if (!apiKey) {
        return NextResponse.json(
          {
            ok: false,
            error: `Gemini API Key belum diisi. Atur di tab Koneksi atau ${village.envKeys.gemini}.`,
          },
          { status: 400 }
        );
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Balas hanya dengan kata OK' }] }],
            generationConfig: { temperature: 0 },
          }),
          signal: AbortSignal.timeout(20000),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        return NextResponse.json(
          { ok: false, error: err?.error?.message || `HTTP ${res.status}` },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        message: `Gemini API (${model}) untuk ${village.kopdesName} terhubung dan siap membaca foto.`,
      });
    }

    const ping = await pingSpreadsheet(village.slug);
    return NextResponse.json(ping);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengetes koneksi.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
