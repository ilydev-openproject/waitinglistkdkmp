import { NextResponse } from 'next/server';
import { fetchCekBansosChallenge, submitCekBansosCheck } from '@/lib/cekbansos';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET() {
  try {
    const challenge = await fetchCekBansosChallenge();
    return NextResponse.json({ ok: true, ...challenge });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memuat CAPTCHA Cek Bansos.',
      },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await submitCekBansosCheck({
      challengeToken: String(body?.challengeToken || ''),
      nik: String(body?.nik || ''),
      captcha: String(body?.captcha || ''),
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 422 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        found: false,
        desil: '',
        message: err instanceof Error ? err.message : 'Gagal mengecek Desil ke Cek Bansos.',
      },
      { status: 500 }
    );
  }
}
