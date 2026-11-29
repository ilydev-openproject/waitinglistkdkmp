import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppWorkspace } from '@/components/AppWorkspace';
import { getServerSession } from '@/lib/session';
import { buildVillageHealth, getResolvedVillageConfig } from '@/villages';

export const dynamic = 'force-dynamic';

function readVillageCodeGs(codeGsDir: string): string {
  const candidates = [
    path.join(process.cwd(), 'google-apps-script', codeGsDir, 'Code.gs'),
    path.join(process.cwd(), 'google-apps-script', 'Code.gs'),
  ];
  for (const filePath of candidates) {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch {
      // try next candidate
    }
  }
  return '// Lihat file google-apps-script pada repository project.';
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ desa: string }>;
}): Promise<Metadata> {
  const { desa } = await params;
  const village = await getResolvedVillageConfig(desa);
  if (!village) {
    return { title: 'Desa Tidak Ditemukan — Kopdes Merah Putih' };
  }
  return {
    title: `Waiting List Gas LPG — ${village.kopdesName}`,
    description: `Aplikasi input dan pembacaan foto KTP & Kartu Keluarga (KK) otomatis ke Google Spreadsheet untuk waiting list pembelian gas LPG di ${village.kopdesName}.`,
  };
}

export default async function VillagePage({
  params,
}: {
  params: Promise<{ desa: string }>;
}) {
  const { desa } = await params;
  const [village, session] = await Promise.all([
    getResolvedVillageConfig(desa),
    getServerSession(),
  ]);
  if (!village) {
    notFound();
  }

  const health = buildVillageHealth(village, session);
  const codeGsContent = readVillageCodeGs(village.codeGsDir);
  const sessionUser = session
    ? { email: session.email, name: session.name, picture: session.picture }
    : null;

  return (
    <AppWorkspace
      health={health}
      codeGsContent={codeGsContent}
      initialSession={sessionUser}
    />
  );
}
