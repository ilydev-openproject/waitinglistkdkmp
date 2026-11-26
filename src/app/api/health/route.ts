import { NextResponse } from 'next/server';
import { isAppLocked, isSheetConfigured, pingSpreadsheet } from '@/lib/sheets';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    locked: isAppLocked(),
    gemini_configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    gemini_model: (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim(),
    sheet_configured: isSheetConfigured(),
    kopdes_name: process.env.NEXT_PUBLIC_KOPDES_NAME || 'Kopdes Merah Putih Desa Pakem',
    defaults: {
      desa: process.env.NEXT_PUBLIC_DEFAULT_DESA || 'PAKEM',
      kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN || '',
      kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN || '',
      provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI || '',
    },
  });
}

export async function POST(req: Request) {
  if (isAppLocked()) {
    return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const target = String(body?.target || 'sheet');

    if (target === 'gemini') {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const model = (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim();
      if (!apiKey) {
        return NextResponse.json({ ok: false, error: 'GEMINI_API_KEY belum diisi di environment server.' }, { status: 400 });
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
      return NextResponse.json({ ok: true, message: `Gemini API (${model}) terhubung dan siap membaca foto.` });
    }

    const ping = await pingSpreadsheet();
    return NextResponse.json(ping);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengetes koneksi.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
