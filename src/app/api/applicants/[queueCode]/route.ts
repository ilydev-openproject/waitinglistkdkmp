import { NextResponse } from 'next/server';
import { deleteApplicantFromSheet, isAppLocked, updateStatusInSheet } from '@/lib/sheets';
import type { QueueStatus } from '@/lib/types';
import { QUEUE_STATUSES, upperText } from '@/lib/validators';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ queueCode: string }> }
) {
  if (isAppLocked()) {
    return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
  }

  try {
    const { queueCode } = await context.params;
    const body = await req.json();
    const status = upperText(body?.status_antrean) as QueueStatus;
    if (!QUEUE_STATUSES.includes(status)) {
      return NextResponse.json({ ok: false, error: 'Status antrean tidak valid.' }, { status: 422 });
    }
    const result = await updateStatusInSheet(decodeURIComponent(queueCode), status);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui status.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ queueCode: string }> }
) {
  if (isAppLocked()) {
    return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
  }

  try {
    const { queueCode } = await context.params;
    const result = await deleteApplicantFromSheet(decodeURIComponent(queueCode));
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus data.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
