import fs from 'node:fs';
import path from 'node:path';
import { AppWorkspace } from '@/components/AppWorkspace';
import { isAppLocked, isSheetConfigured } from '@/lib/sheets';
import type { HealthStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

function readCodeGs(): string {
  try {
    const filePath = path.join(process.cwd(), 'google-apps-script', 'Code.gs');
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '// Lihat file google-apps-script/Code.gs pada repository project.';
  }
}

export default function HomePage() {
  const health: HealthStatus = {
    ok: true,
    locked: isAppLocked(),
    gemini_configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    gemini_model: (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim(),
    sheet_configured: isSheetConfigured(),
    kopdes_name: process.env.NEXT_PUBLIC_KOPDES_NAME || 'Kopdes Merah Putih Desa Pakem',
    defaults: {
      desa: process.env.NEXT_PUBLIC_DEFAULT_DESA || 'PAKEM',
      kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN || '',
      kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN || '',
      provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI || '',
    },
  };

  const codeGsContent = readCodeGs();

  return <AppWorkspace health={health} codeGsContent={codeGsContent} />;
}
