import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.2.0',
  build_number: 3,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Login Hubungkan Google langsung di dalam aplikasi (tanpa keluar ke Chrome)',
    'Menu Konfigurasi lengkap di mobile (Buat Sheet & Drive, GAS, Auth)',
    'UI/UX Mobile modern + Tap NFC e-KTP + ML Kit OCR',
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
