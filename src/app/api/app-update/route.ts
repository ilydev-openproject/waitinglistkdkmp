import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.4.0',
  build_number: 7,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Header baru minimalis modern (bersih tanpa blok gradien merah)',
    'Ukuran APK jauh lebih ringkas (tanpa library ML Kit bawaan)',
    'Scan KTP & KK langsung dengan AI Server lebih akurat',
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
