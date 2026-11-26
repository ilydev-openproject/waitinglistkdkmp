import { NextResponse } from 'next/server';
import { extractKtpAndKkWithGemini } from '@/lib/gemini';
import { isAppLocked } from '@/lib/sheets';

export const maxDuration = 60;

function parseDataUrl(input: unknown): { mimeType: string; base64Data: string } | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const match = input.trim().match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64Data: match[2] };
  }
  return { mimeType: 'image/jpeg', base64Data: input.trim() };
}

export async function POST(req: Request) {
  if (isAppLocked()) {
    return NextResponse.json(
      { ok: false, error: 'Pendataan sudah ditutup dan aplikasi telah dikunci oleh admin.' },
      { status: 423 }
    );
  }

  try {
    const body = await req.json();
    const ktpImage = parseDataUrl(body?.ktp_image);
    const kkImage = parseDataUrl(body?.kk_image);

    const result = await extractKtpAndKkWithGemini(ktpImage, kkImage);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca foto dokumen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
