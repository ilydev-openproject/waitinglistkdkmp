import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.6.0',
  build_number: 10,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Redesign total UI visual-first: ring progres antrean, strip status warna, tombol aksi 1-tap, dropzone scan visual, dan dock status Konfigurasi',
    'Minim label berlebih agar fungsi langsung terbaca dari bentuk & warna',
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
