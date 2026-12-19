import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.10.1',
  build_number: 15,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Header diperbarui: logo di kiri, nama desa di tengah, tombol Logout di kanan',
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
