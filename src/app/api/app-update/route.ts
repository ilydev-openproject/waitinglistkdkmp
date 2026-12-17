import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.7.0',
  build_number: 11,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Tampilan baru terinspirasi Gojek Super-App dengan warna khas Kopdes Merah Putih',
    'Search bar kapsul, kartu ringkasan melayang dengan tombol cepat Input/Sync/Setup, serta grid filter squircle 4 kolom',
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
