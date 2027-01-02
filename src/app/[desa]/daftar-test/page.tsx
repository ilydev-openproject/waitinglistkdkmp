import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicSelfRegister } from '@/components/PublicSelfRegister';
import { getResolvedVillageConfig } from '@/villages';

export const dynamic = 'force-dynamic';
export async function generateMetadata({
  params,
}: {
  params: Promise<{ desa: string }>;
}): Promise<Metadata> {
  const { desa } = await params;
  const village = await getResolvedVillageConfig(desa);
  if (!village) {
    return { title: 'Desa Tidak Ditemukan — Kopdes Merah Putih' };
  }
  return {
    title: `Pendaftaran Mandiri (Test) — ${village.kopdesName}`,
    description: `Formulir pendaftaran mandiri warga ${village.kopdesName}: Cek Desil, nomor WhatsApp aktif, unggah KTP & KK, dan cetak kartu bukti pendaftaran.`,
  };
}

export default async function PublicRegisterTestPage({
  params,
}: {
  params: Promise<{ desa: string }>;
}) {
  const { desa } = await params;
  const village = await getResolvedVillageConfig(desa);
  if (!village) {
    notFound();
  }

  return (
    <PublicSelfRegister
      village={{
        slug: village.slug,
        kopdes_name: village.kopdesName,
        desa: village.desa,
        kecamatan: village.kecamatan,
        kabupaten: village.kabupaten,
        provinsi: village.provinsi,
        locked: village.locked,
        sheet_configured: Boolean(
          (village.refreshToken && village.spreadsheetId) || village.gasWebappUrl
        ),
        gemini_configured: Boolean(village.geminiApiKey),
      }}
    />
  );
}
