import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.10.0',
  build_number: 14,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Semua ikon disamakan 1:1 dengan Lucide icons versi web (AppWorkspace & WaitingListPanel)',
    'Menambahkan pemilih Bulan, tombol & modal Rekomendasi prioritas, dropdown Status/Desil inline, +1 Ambil, dan Edit warga',
  ],
  force_update: false,
};

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return NextResponse.json({
    ok: true,
    ...APP_RELEASE_INFO,
    apk_url: `${origin}${APP_RELEASE_INFO.apk_path}`,
  });
}
