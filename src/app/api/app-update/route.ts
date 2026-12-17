import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.8.0',
  build_number: 12,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Redesign Bento Hero & Floating Pill Dock modern yang bersih, cepat dipahami tanpa banyak teks',
    'Kartu antrean visual dengan strip status, ring Desil, dan aksi 1-tap',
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
