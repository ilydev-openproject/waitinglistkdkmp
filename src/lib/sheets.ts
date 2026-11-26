import type { ApplicantRecord, DuplicateCheckResponse, QueueStatus } from './types';

function getSheetConfig() {
  const url = (process.env.GAS_WEBAPP_URL || '').trim();
  const secretToken = (process.env.GAS_SECRET_TOKEN || '').trim();
  return { url, secretToken };
}

export function isSheetConfigured(): boolean {
  return Boolean(getSheetConfig().url);
}

export function isAppLocked(): boolean {
  return String(process.env.APP_LOCKED || 'false').toLowerCase() === 'true';
}

async function callAppsScript<T>(payload: Record<string, unknown>): Promise<T> {
  const { url, secretToken } = getSheetConfig();
  if (!url) {
    throw new Error('GAS_WEBAPP_URL belum diatur di environment server (.env.local / Vercel).');
  }
  if (!url.startsWith('https://script.google.com/')) {
    throw new Error('GAS_WEBAPP_URL harus diawali https://script.google.com/.');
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
    throw new Error(`Respons Google Apps Script bukan JSON valid (HTTP ${res.status}). Pastikan URL berakhir /exec.`);
  }

  if (!parsed || !parsed.ok) {
    const err = new Error(String(parsed?.error || 'Google Apps Script mengembalikan error.')) as Error & {
      code?: string;
    };
    if (parsed?.code) err.code = String(parsed.code);
    throw err;
  }

  return parsed as T;
}

export async function pingSpreadsheet() {
  return callAppsScript<{
    ok: boolean;
    message: string;
    spreadsheet_name: string;
    spreadsheet_url: string;
    drive_enabled: boolean;
    drive_folder_name: string;
    total_rows: number;
  }>({ action: 'ping' });
}

export async function listApplicantsFromSheet() {
  return callAppsScript<{
    ok: boolean;
    spreadsheet_url: string;
    drive_enabled: boolean;
    items: ApplicantRecord[];
  }>({ action: 'list' });
}

export async function checkDuplicateInSheet(nik: string, noKk: string, excludeCode = '') {
  return callAppsScript<DuplicateCheckResponse>({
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
}) {
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
    registered_at: string;
    updated_at: string;
    link_foto_ktp: string;
    link_foto_kk: string;
    spreadsheet_url: string;
  }>({
    action: 'save_applicant',
    applicant: params.applicant,
    members: params.applicant.anggota_keluarga || [],
    ktp_base64: params.ktp_base64 || '',
    kk_base64: params.kk_base64 || '',
    allow_duplicate_kk: Boolean(params.allow_duplicate_kk),
  });
}

export async function updateStatusInSheet(queueCode: string, status: QueueStatus) {
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
    status_antrean: QueueStatus;
    updated_at: string;
  }>({
    action: 'update_status',
    queue_code: queueCode,
    status_antrean: status,
  });
}

export async function deleteApplicantFromSheet(queueCode: string) {
  return callAppsScript<{
    ok: boolean;
    queue_code: string;
  }>({
    action: 'delete_applicant',
    queue_code: queueCode,
  });
}
