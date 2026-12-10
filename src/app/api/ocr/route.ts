import { NextResponse } from 'next/server';
import { extractKtpAndKkWithGemini } from '@/lib/gemini';
import { getServerSession } from '@/lib/session';
import { readJsonBody, RequestBodyError, validateImageData } from '@/lib/requestBody';
import { canUserAccessVillage, getResolvedVillageConfig } from '@/villages';

export const maxDuration = 60;

function parseDataUrl(input: unknown): { mimeType: string; base64Data: string } | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  validateImageData(input);
  const match = input.trim().match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
  const base64Data = match ? match[2] : input.trim();
  return { mimeType, base64Data };
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);

  try {
    const payload = await readJsonBody(req, 12 * 1024 * 1024);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new RequestBodyError('Format permintaan tidak valid.', 400);
    }
    const body = payload as Record<string, unknown>;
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
    const status = err instanceof RequestBodyError ? err.status : 500;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
