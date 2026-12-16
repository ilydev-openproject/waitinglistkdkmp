import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.2.2',
  build_number: 5,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Perbaikan redirect otomatis setelah login Hubungkan Google (tanpa tampil JSON)',
    'Resumable download & auto-retry untuk update APK lebih stabil',
    'Menu Konfigurasi lengkap di mobile (Buat Sheet & Drive, GAS, Auth)',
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
