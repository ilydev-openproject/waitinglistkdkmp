import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.1.0',
  build_number: 2,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'UI/UX Mobile modern dengan tab Konfigurasi desa',
    'Tap NFC e-KTP untuk pengambilan gas instan',
    'Scan KTP & KK cepat dengan Google ML Kit OCR offline',
    'Popup auto-download update langsung dari aplikasi',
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
