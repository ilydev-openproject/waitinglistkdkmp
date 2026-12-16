import {
  checkDuplicateDirect,
  deleteApplicantDirect,
  listApplicantsDirect,
  pingDirectWorkspace,
  saveApplicantDirect,
  updateStatusDirect,
} from './googleWorkspace';
import type { ApplicantRecord, DuplicateCheckResponse, QueueStatus } from './types';
import { requireResolvedVillage, type ResolvedVillageConfig } from '@/villages';

function hasDirectOAuth(village: ResolvedVillageConfig): boolean {
  return Boolean(village.refreshToken && village.spreadsheetId);
}

export async function isSheetConfigured(villageSlug?: string): Promise<boolean> {
  const village = await requireResolvedVillage(villageSlug);
  return hasDirectOAuth(village) || Boolean(village.gasWebappUrl && village.gasSecretToken);
}

export async function isAppLocked(villageSlug?: string): Promise<boolean> {
  const village = await requireResolvedVillage(villageSlug);
  return village.locked;
}

async function callAppsScript<T>(
  village: ResolvedVillageConfig,
  payload: Record<string, unknown>
): Promise<T> {
  const url = village.gasWebappUrl;
  const secretToken = village.gasSecretToken;

  if (!url) {
    throw new Error(
      `Spreadsheet desa ${village.kopdesName} belum dihubungkan. Buka tab Koneksi untuk menghubungkan akun Google atau ${village.envKeys.gasUrl}.`
    );
  }
  if (!secretToken) {
    throw new Error(`Secret token Apps Script belum diatur. Isi ${village.envKeys.gasToken} dengan token acak yang kuat.`);
  }
  if (!url.startsWith('https://script.google.com/')) {
    throw new Error(`${village.envKeys.gasUrl} harus diawali https://script.google.com/.`);
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      secret_token: secretToken,
    }),
    redirect: 'follow',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const lower = text.toLowerCase();
    if (lower.includes('accounts.google.com') || lower.includes('servicelogin')) {
      throw new Error(
        'Akses Google Apps Script masih terkunci login Google. Saat Deploy Web App di Spreadsheet, pastikan "Who has access" disetel ke "Anyone".'
      );
    }
    throw new Error(
      `Respons Google Apps Script bukan JSON valid (HTTP ${res.status}). Pastikan URL berakhir /exec.`
    );
  }

  if (!parsed || !parsed.ok) {
    const err = new Error(
      String(parsed?.error || 'Google Apps Script mengembalikan error.')
    ) as Error & { code?: string };
    if (parsed?.code) err.code = String(parsed.code);
    throw err;
  }

  return parsed as T;
}

export async function pingSpreadsheet(villageSlug?: string) {
  const village = await requireResolvedVillage(villageSlug);
  if (hasDirectOAuth(village)) {
    return pingDirectWorkspace({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      driveFolderId: village.driveFolderId,
    });
  }
  return callAppsScript<{
    ok: boolean;
    message: string;
    spreadsheet_name: string;
    spreadsheet_url: string;
    drive_enabled: boolean;
    drive_folder_name: string;
    total_rows: number;
  }>(village, { action: 'ping' });
}

export async function listApplicantsFromSheet(villageSlug?: string) {
  const village = await requireResolvedVillage(villageSlug);
  if (hasDirectOAuth(village)) {
    return listApplicantsDirect({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      spreadsheetUrl: village.spreadsheetUrl,
      driveEnabled: Boolean(village.driveFolderId),
    });
  }
  return callAppsScript<{
    ok: boolean;
    spreadsheet_url: string;
    drive_enabled: boolean;
    items: ApplicantRecord[];
  }>(village, { action: 'list' });
}

export async function checkDuplicateInSheet(
  nik: string,
  noKk: string,
  excludeCode = '',
  villageSlug?: string
) {
  const village = await requireResolvedVillage(villageSlug);
  if (hasDirectOAuth(village)) {
    return checkDuplicateDirect({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      nik,
      noKk,
      excludeCode,
    });
  }
  return callAppsScript<DuplicateCheckResponse>(village, {
    action: 'check_duplicate',
    nik,
    no_kk: noKk,
    exclude_code: excludeCode,
  });
}

export async function saveApplicantToSheet(params: {
  applicant: ApplicantRecord;
  ktp_base64?: string;
  kk_base64?: string;
  allow_duplicate_kk?: boolean;
  villageSlug?: string;
}) {
  const village = await requireResolvedVillage(params.villageSlug);
  if (hasDirectOAuth(village)) {
    return saveApplicantDirect({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      spreadsheetUrl: village.spreadsheetUrl,
      driveFolderId: village.driveFolderId,
      defaultDesa: village.desa,
      applicant: params.applicant,
      ktp_base64: params.ktp_base64,
      kk_base64: params.kk_base64,
      allow_duplicate_kk: params.allow_duplicate_kk,
    });
  }
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
    registered_at: string;
    updated_at: string;
    link_foto_ktp: string;
    link_foto_kk: string;
    spreadsheet_url: string;
  }>(village, {
    action: 'save_applicant',
    applicant: params.applicant,
    members: params.applicant.anggota_keluarga || [],
    ktp_base64: params.ktp_base64 || '',
    kk_base64: params.kk_base64 || '',
    allow_duplicate_kk: Boolean(params.allow_duplicate_kk),
  });
}

export async function updateStatusInSheet(
  queueCode: string,
  status?: QueueStatus,
  villageSlug?: string,
  desil?: string,
  pickupPatch?: { riwayat_ambil?: string; add_pickup_today?: boolean; nfc_uid?: string }
) {
  const village = await requireResolvedVillage(villageSlug);
  if (hasDirectOAuth(village)) {
    return updateStatusDirect({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      queueCode,
      status,
      desil,
      riwayat_ambil: pickupPatch?.riwayat_ambil,
      add_pickup_today: pickupPatch?.add_pickup_today,
      nfc_uid: pickupPatch?.nfc_uid,
    });
  }
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
    status_antrean: QueueStatus;
    desil?: string;
    riwayat_ambil?: string;
    nfc_uid?: string;
    updated_at: string;
  }>(village, {
    action: 'update_status',
    queue_code: queueCode,
    ...(status ? { status_antrean: status } : {}),
    ...(desil !== undefined ? { desil } : {}),
    ...(pickupPatch?.riwayat_ambil !== undefined ? { riwayat_ambil: pickupPatch.riwayat_ambil } : {}),
    ...(pickupPatch?.add_pickup_today ? { add_pickup_today: true } : {}),
    ...(pickupPatch?.nfc_uid !== undefined ? { nfc_uid: pickupPatch.nfc_uid } : {}),
  });
}

export async function deleteApplicantFromSheet(queueCode: string, villageSlug?: string) {
  const village = await requireResolvedVillage(villageSlug);
  if (hasDirectOAuth(village)) {
    return deleteApplicantDirect({
      refreshToken: village.refreshToken,
      spreadsheetId: village.spreadsheetId,
      queueCode,
    });
  }
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
  }>(village, {
    action: 'delete_applicant',
    queue_code: queueCode,
  });
}
