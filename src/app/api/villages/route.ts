import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/session';
import {
  buildVillageHealth,
  getAllResolvedVillages,
} from '@/villages';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [villages, session] = await Promise.all([
    getAllResolvedVillages(),
    getServerSession(),
  ]);
  return NextResponse.json({
    ok: true,
    villages: villages.map((v) => buildVillageHealth(v, session)),
  });
}
