import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.5.0',
  build_number: 9,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Halaman Login utama modern & mewah dengan deteksi desa otomatis (Multi-Device)',
    'Pengaturan Username & Password per desa di menu Konfigurasi (Web & Mobile)',
    'Cache APK terunduh agar langsung Install Sekarang tanpa download ulang',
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
