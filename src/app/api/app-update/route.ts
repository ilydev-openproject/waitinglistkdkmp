import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.10.2',
  build_number: 16,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Tengah header disederhanakan hanya menampilkan nama desa saja (mis. "Pakem")',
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
