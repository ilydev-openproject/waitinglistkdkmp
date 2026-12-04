import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/session';
import { cleanText, upperText } from '@/lib/validators';
import { upsertStoredVillage } from '@/lib/villageStore';
import {
  buildVillageHealth,
  getResolvedVillageConfig,
  isVillageAdmin,
} from '@/villages';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: Request,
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
    if (!isVillageAdmin(village, session?.email)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Hanya pemilik terhubung (${village.ownerEmail}) yang dapat mengubah konfigurasi desa ini.`,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const resetGoogleWorkspace = body.reset_google_workspace === true;

    await upsertStoredVillage(village.slug, {
      kopdes_name:
        typeof body.kopdes_name === 'string' ? cleanText(body.kopdes_name) || village.kopdesName : village.kopdesName,
      desa: typeof body.desa === 'string' ? upperText(body.desa) || village.desa : village.desa,
      kecamatan:
        typeof body.kecamatan === 'string' ? cleanText(body.kecamatan) : village.kecamatan,
      kabupaten:
        typeof body.kabupaten === 'string' ? cleanText(body.kabupaten) : village.kabupaten,
      provinsi:
        typeof body.provinsi === 'string' ? cleanText(body.provinsi) : village.provinsi,
      locked: typeof body.locked === 'boolean' ? body.locked : village.locked,
      auth_required:
        typeof body.auth_required === 'boolean' ? body.auth_required : village.authRequired,
      allowed_emails:
        typeof body.allowed_emails === 'string' ? body.allowed_emails.trim() : village.allowedEmails,
      gemini_model:
        typeof body.gemini_model === 'string' ? cleanText(body.gemini_model) : village.geminiModel,
      ...(typeof body.gemini_api_key === 'string' && body.gemini_api_key.trim()
        ? { gemini_api_key: body.gemini_api_key.trim() }
        : {}),
      ...(body.clear_gemini_key ? { clear_gemini_key: true } : {}),
      gas_webapp_url:
        typeof body.gas_webapp_url === 'string'
          ? cleanText(body.gas_webapp_url)
          : village.gasWebappUrl,
      gas_secret_token:
        typeof body.gas_secret_token === 'string'
          ? cleanText(body.gas_secret_token)
          : village.gasSecretToken,
      owner_email: resetGoogleWorkspace ? '' : village.ownerEmail,
      refresh_token: resetGoogleWorkspace ? '' : village.refreshToken,
      spreadsheet_id: resetGoogleWorkspace ? '' : village.spreadsheetId,
      spreadsheet_url: resetGoogleWorkspace ? '' : village.spreadsheetUrl,
      drive_folder_id: resetGoogleWorkspace ? '' : village.driveFolderId,
      drive_folder_url: resetGoogleWorkspace ? '' : village.driveFolderUrl,
    });

    const updated = await getResolvedVillageConfig(village.slug);
    return NextResponse.json({
      ok: true,
      health: updated ? buildVillageHealth(updated, session) : null,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.' },
      { status: 500 }
    );
  }
}
