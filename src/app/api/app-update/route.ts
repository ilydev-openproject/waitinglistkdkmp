import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.4.1',
  build_number: 8,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Jika paket update sudah pernah diunduh, langsung muncul tombol Install Sekarang tanpa download ulang',
    'Header baru minimalis putih bersih & ukuran APK ringkas 18.6 MB',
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
