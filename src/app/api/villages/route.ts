import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/session';
import { cleanText, upperText } from '@/lib/validators';
import { upsertStoredVillage } from '@/lib/villageStore';
import {
  buildVillageHealth,
  getAllResolvedVillages,
  getResolvedVillageConfig,
} from '@/villages';

export const dynamic = 'force-dynamic';

const RESERVED_SLUGS = new Set(['api', '_next', 'favicon.ico', 'images', 'icon.png']);

export async function GET() {
  const [villages, session] = await Promise.all([
    getAllResolvedVillages(),
    getServerSession(),
  ]);
  return NextResponse.json({
    ok: true,
    villages: villages.map((v) => buildVillageHealth(v, session)),
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawSlug = String(body?.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!rawSlug || rawSlug.length < 2 || RESERVED_SLUGS.has(rawSlug)) {
      return NextResponse.json(
        { ok: false, error: 'Slug URL desa tidak valid (contoh: porang-paring).' },
        { status: 422 }
      );
    }

    const existing = await getResolvedVillageConfig(rawSlug);
    if (existing) {
      return NextResponse.json(
        { ok: false, error: `Koperasi dengan URL /${rawSlug} sudah terdaftar.` },
        { status: 409 }
      );
    }

    const session = await getServerSession();
    const desaName = upperText(body?.desa) || upperText(rawSlug.replace(/-/g, ' '));
    const kopdesName =
      cleanText(body?.kopdes_name) || `Kopdes Merah Putih Desa ${desaName}`;

    await upsertStoredVillage(rawSlug, {
      kopdes_name: kopdesName,
      desa: desaName,
      kecamatan: cleanText(body?.kecamatan) || 'Sukolilo',
      kabupaten: cleanText(body?.kabupaten) || 'Pati',
      provinsi: cleanText(body?.provinsi) || 'Jawa Tengah',
      gemini_api_key: cleanText(body?.gemini_api_key),
      gemini_model: cleanText(body?.gemini_model) || 'gemini-3.5-flash-lite',
      owner_email: session?.email || '',
    });

    const created = await getResolvedVillageConfig(rawSlug);
    return NextResponse.json({
      ok: true,
      village: created ? buildVillageHealth(created, session) : null,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menambah koperasi desa.' },
      { status: 500 }
    );
  }
}
