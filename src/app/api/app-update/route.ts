import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.9.0',
  build_number: 13,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'UI mobile disesuaikan 1:1 sama persis dengan tampilan web Kopdes (header, pencarian, 3 tab atas, KPI 2x2, filter & kartu warga)',
    'Menghapus dock melayang bawah agar lebih lega dan konsisten dengan versi web',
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
