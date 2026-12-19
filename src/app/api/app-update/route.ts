import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.10.4',
  build_number: 18,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Search bar & tampilan hasil pencarian diperbarui dengan modern mobile UI',
    'Optimasi Gradle daemon & build caching untuk build APK lebih cepat',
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
