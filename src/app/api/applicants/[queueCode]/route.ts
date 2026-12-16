import { NextResponse } from 'next/server';
import { normalizeDesil } from '@/lib/desil';
import { getServerSession } from '@/lib/session';
import { deleteApplicantFromSheet, updateStatusInSheet } from '@/lib/sheets';
import type { QueueStatus } from '@/lib/types';
import { QUEUE_STATUSES, upperText } from '@/lib/validators';
import { canUserAccessVillage, getResolvedVillageConfig } from '@/villages';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ queueCode: string }> }
) {
  const { searchParams } = new URL(req.url);

  try {
    const body = await req.json();
    const desaSlug = typeof body?.desa === 'string' ? body.desa : searchParams.get('desa');
    const [village, session] = await Promise.all([
      getResolvedVillageConfig(desaSlug),
      getServerSession(),
    ]);
    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (!canUserAccessVillage(village, session?.email)) {
      return NextResponse.json({ ok: false, error: 'Akses ditolak. Silakan login.' }, { status: 403 });
    }
    if (village.locked) {
      return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
    }

    const { queueCode } = await context.params;
    const hasStatus = body?.status_antrean !== undefined;
    const status = hasStatus ? (upperText(body.status_antrean) as QueueStatus) : undefined;
    if (hasStatus && (!status || !QUEUE_STATUSES.includes(status))) {
      return NextResponse.json({ ok: false, error: 'Status antrean tidak valid.' }, { status: 422 });
    }

    const hasDesil = body?.desil !== undefined;
    const desil = hasDesil ? normalizeDesil(body.desil) : undefined;
    const hasRiwayat = body?.riwayat_ambil !== undefined;
    const hasNfcUid = body?.nfc_uid !== undefined;
    const nfcUid = hasNfcUid
      ? upperText(body.nfc_uid).replace(/[^A-Z0-9:-]/g, '')
      : undefined;
    const addPickupToday = body?.add_pickup_today === true;

    if (!hasStatus && !hasDesil && !hasRiwayat && !addPickupToday && !hasNfcUid) {
      return NextResponse.json({ ok: false, error: 'Tidak ada data yang diperbarui.' }, { status: 422 });
    }

    const result = await updateStatusInSheet(
      decodeURIComponent(queueCode),
      status,
      village.slug,
      desil,
      {
        ...(hasRiwayat ? { riwayat_ambil: String(body.riwayat_ambil || '') } : {}),
        ...(addPickupToday ? { add_pickup_today: true } : {}),
        ...(hasNfcUid ? { nfc_uid: nfcUid } : {}),
      }
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui status.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ queueCode: string }> }
) {
  const { searchParams } = new URL(req.url);
  const [village, session] = await Promise.all([
    getResolvedVillageConfig(searchParams.get('desa')),
    getServerSession(),
  ]);
  if (!village) {
    return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
  }
  if (!canUserAccessVillage(village, session?.email)) {
    return NextResponse.json({ ok: false, error: 'Akses ditolak. Silakan login.' }, { status: 403 });
  }
  if (village.locked) {
    return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
  }

  try {
    const { queueCode } = await context.params;
    const result = await deleteApplicantFromSheet(decodeURIComponent(queueCode), village.slug);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus data.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
