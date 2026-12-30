import { NextResponse } from 'next/server';
import { extractKtpAndKkWithGemini } from '@/lib/gemini';
import { readJsonBody, RequestBodyError, validateImageData } from '@/lib/requestBody';
import { getResolvedVillageConfig } from '@/villages';

export const maxDuration = 60;

// Simple in-memory rate limiter per IP to protect Gemini quota on public self-registration
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;

function checkRateLimit(req: Request): boolean {
  const fwd = req.headers.get('x-forwarded-for') || '';
  const ip = fwd.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

function parseDataUrl(input: unknown): { mimeType: string; base64Data: string } | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  validateImageData(input);
  const match = input.trim().match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
  const base64Data = match ? match[2] : input.trim();
  return { mimeType, base64Data };
}

export async function POST(req: Request) {
  if (!checkRateLimit(req)) {
    return NextResponse.json(
      { ok: false, error: 'Batas pembacaan foto otomatis tercapai. Silakan isi manual atau coba lagi nanti.' },
      { status: 429 }
    );
  }

  try {
    const payload = await readJsonBody(req, 12 * 1024 * 1024);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new RequestBodyError('Format permintaan tidak valid.', 400);
    }
    const body = payload as Record<string, unknown>;
    const desaSlug = typeof body?.desa === 'string' ? body.desa : '';
    const village = await getResolvedVillageConfig(desaSlug);
    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (village.locked) {
      return NextResponse.json(
        { ok: false, error: 'Pendaftaran mandiri sedang ditutup.' },
        { status: 423 }
      );
    }
    if (!village.geminiApiKey) {
      return NextResponse.json(
        { ok: false, error: 'Pembacaan otomatis belum aktif. Silakan isi Nama & No. KK manual.' },
        { status: 503 }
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
