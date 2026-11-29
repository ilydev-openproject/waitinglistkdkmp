import { NextResponse } from 'next/server';
import { isGoogleOAuthConfigured } from '@/lib/googleOAuth';
import { provisionSpreadsheetAndDrive } from '@/lib/googleWorkspace';
import { getServerSession } from '@/lib/session';
import { getGoogleAccount, upsertStoredVillage } from '@/lib/villageStore';
import {
  buildVillageHealth,
  getResolvedVillageConfig,
  isVillageAdmin,
} from '@/villages';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function POST(
  _req: Request,
  context: { params: Promise<{ desa: string }> }
) {
  try {
    const { desa } = await context.params;
    const [village, session] = await Promise.all([
      getResolvedVillageConfig(desa),
      getServerSession(),
    ]);

    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (!isGoogleOAuthConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error: 'GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum dikonfigurasi di server.',
        },
        { status: 400 }
      );
    }
    if (!session?.email) {
      return NextResponse.json(
        { ok: false, error: 'Silakan login dengan akun Google terlebih dahulu.' },
        { status: 401 }
      );
    }
    if (!isVillageAdmin(village, session.email)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Desa ini sudah terhubung ke pemilik ${village.ownerEmail}. Gunakan akun tersebut untuk setup ulang.`,
        },
        { status: 403 }
      );
    }

    const account = await getGoogleAccount(session.email);
    if (!account?.refreshToken) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Token Google Drive/Sheets belum tersimpan. Klik "Hubungkan / Login Google" ulang.',
        },
        { status: 401 }
      );
    }

    const provisioned = await provisionSpreadsheetAndDrive({
      refreshToken: account.refreshToken,
      kopdesName: village.kopdesName,
      desa: village.desa,
    });

    await upsertStoredVillage(village.slug, {
      kopdes_name: village.kopdesName,
      desa: village.desa,
      kecamatan: village.kecamatan,
      kabupaten: village.kabupaten,
      provinsi: village.provinsi,
      locked: village.locked,
      auth_required: village.authRequired,
      allowed_emails: village.allowedEmails,
      owner_email: session.email,
      refresh_token: account.refreshToken,
      spreadsheet_id: provisioned.spreadsheetId,
      spreadsheet_url: provisioned.spreadsheetUrl,
      drive_folder_id: provisioned.driveFolderId,
      drive_folder_url: provisioned.driveFolderUrl,
      gemini_api_key: village.geminiApiKey,
      gemini_model: village.geminiModel,
      gas_webapp_url: village.gasWebappUrl,
      gas_secret_token: village.gasSecretToken,
    });

    const updated = await getResolvedVillageConfig(village.slug);
    return NextResponse.json({
      ok: true,
      message: `Spreadsheet & Folder Drive berhasil dibuat otomatis di akun ${session.email}.`,
      spreadsheet_url: provisioned.spreadsheetUrl,
      drive_folder_url: provisioned.driveFolderUrl,
      health: updated ? buildVillageHealth(updated, session) : null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal membuat Spreadsheet & Folder Drive otomatis.',
      },
      { status: 500 }
    );
  }
}
