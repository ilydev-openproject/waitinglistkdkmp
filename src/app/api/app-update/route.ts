import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.10.3',
  build_number: 17,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Memindahkan navigasi tab ke Bottom Navigation modern mobile UI (floating white pill)',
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
