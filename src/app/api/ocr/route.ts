import { NextResponse } from 'next/server';
import { extractKtpAndKkWithGemini } from '@/lib/gemini';
import { getServerSession } from '@/lib/session';
import { canUserAccessVillage, getResolvedVillageConfig } from '@/villages';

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
  const { searchParams } = new URL(req.url);

  try {
    const body = await req.json();
    const desaSlug = typeof body?.desa === 'string' ? body.desa : searchParams.get('desa');
    const [village, session] = await Promise.all([
      getResolvedVillageConfig(desaSlug),
      getServerSession(),
    ]);
    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (!canUserAccessVillage(village, session?.email)) {
      return NextResponse.json(
        { ok: false, error: 'Silakan login dengan akun Google yang diizinkan terlebih dahulu.' },
        { status: 403 }
      );
    }
    if (village.locked) {
      return NextResponse.json(
        { ok: false, error: 'Pendataan sudah ditutup dan aplikasi telah dikunci oleh admin.' },
        { status: 423 }
      );
    }

    const ktpImage = parseDataUrl(body?.ktp_image);
    const kkImage = parseDataUrl(body?.kk_image);

    const result = await extractKtpAndKkWithGemini(ktpImage, kkImage, village.slug);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca foto dokumen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
