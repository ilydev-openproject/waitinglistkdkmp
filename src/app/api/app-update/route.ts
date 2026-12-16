import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const APP_RELEASE_INFO = {
  version: '1.3.0',
  build_number: 6,
  apk_path: '/downloads/kopdes-lpg.apk',
  changelog: [
    'Desain UI mobile-first lebih kaya dengan logo resmi Kopdes Merah Putih',
    'Logo aplikasi Android baru di layar utama HP',
    'Hapus sistem NFC untuk alur antrean & input warga lebih ringan',
    'Login Hubungkan Google langsung di dalam aplikasi + auto-popup update',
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
