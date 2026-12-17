import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { decryptSecret, encryptSecret } from './crypto';

export interface StoredGoogleAccount {
  email: string;
  name: string;
  picture: string;
  refreshToken: string;
  updatedAt: string;
}

export interface StoredVillageRecord {
  slug: string;
  kopdes_name: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  locked: boolean;
  auth_required: boolean;
  owner_email: string;
  allowed_emails: string;
  refresh_token: string;
  spreadsheet_id: string;
  spreadsheet_url: string;
  drive_folder_id: string;
  drive_folder_url: string;
  gemini_api_key: string;
  gemini_model: string;
  gas_webapp_url: string;
  gas_secret_token: string;
  login_username: string;
  login_password_hash: string;
  updated_at: string;
}

interface LocalDbFile {
  google_accounts: Record<
    string,
    {
      email: string;
      name: string;
      picture: string;
      encrypted_refresh_token: string;
      updated_at: string;
    }
  >;
  villages: Record<string, Record<string, unknown>>;
}

function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ''
  ).trim();
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

const LOCAL_DB_PATH = path.join(process.cwd(), '.data', 'kopdes_db.json');

function readLocalDb(): LocalDbFile {
  try {
    const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      google_accounts: parsed?.google_accounts || {},
      villages: parsed?.villages || {},
    };
  } catch {
    return { google_accounts: {}, villages: {} };
  }
}

function writeLocalDb(db: LocalDbFile): void {
  if (process.env.VERCEL === '1') {
    throw new Error(
      'Database Neon Postgres (DATABASE_URL) belum dihubungkan di Vercel Storage.'
    );
  }
  fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

let schemaReadyPromise: Promise<void> | null = null;

async function ensureSchema() {
  const url = getDatabaseUrl();
  if (!url) return;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const sql = neon(url);
      await sql`
        CREATE TABLE IF NOT EXISTS kopdes_google_accounts (
          email TEXT PRIMARY KEY,
          name TEXT NOT NULL DEFAULT '',
          picture TEXT NOT NULL DEFAULT '',
          encrypted_refresh_token TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS kopdes_villages (
          slug TEXT PRIMARY KEY,
          kopdes_name TEXT NOT NULL,
          desa TEXT NOT NULL,
          kecamatan TEXT NOT NULL DEFAULT '',
          kabupaten TEXT NOT NULL DEFAULT '',
          provinsi TEXT NOT NULL DEFAULT '',
          locked BOOLEAN NOT NULL DEFAULT FALSE,
          auth_required BOOLEAN NOT NULL DEFAULT FALSE,
          owner_email TEXT NOT NULL DEFAULT '',
          allowed_emails TEXT NOT NULL DEFAULT '',
          encrypted_refresh_token TEXT NOT NULL DEFAULT '',
          spreadsheet_id TEXT NOT NULL DEFAULT '',
          spreadsheet_url TEXT NOT NULL DEFAULT '',
          drive_folder_id TEXT NOT NULL DEFAULT '',
          drive_folder_url TEXT NOT NULL DEFAULT '',
          encrypted_gemini_key TEXT NOT NULL DEFAULT '',
          gemini_model TEXT NOT NULL DEFAULT '',
          gas_webapp_url TEXT NOT NULL DEFAULT '',
          gas_secret_token TEXT NOT NULL DEFAULT '',
          login_username TEXT NOT NULL DEFAULT '',
          login_password_hash TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        ALTER TABLE kopdes_villages ADD COLUMN IF NOT EXISTS login_username TEXT NOT NULL DEFAULT ''
      `;
      await sql`
        ALTER TABLE kopdes_villages ADD COLUMN IF NOT EXISTS login_password_hash TEXT NOT NULL DEFAULT ''
      `;
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

function mapVillageRow(row: Record<string, unknown>): StoredVillageRecord {
  return {
    slug: String(row.slug || ''),
    kopdes_name: String(row.kopdes_name || ''),
    desa: String(row.desa || ''),
    kecamatan: String(row.kecamatan || ''),
    kabupaten: String(row.kabupaten || ''),
    provinsi: String(row.provinsi || ''),
    locked: Boolean(row.locked),
    auth_required: Boolean(row.auth_required),
    owner_email: String(row.owner_email || ''),
    allowed_emails: String(row.allowed_emails || ''),
    refresh_token: decryptSecret(String(row.encrypted_refresh_token || '')),
    spreadsheet_id: String(row.spreadsheet_id || ''),
    spreadsheet_url: String(row.spreadsheet_url || ''),
    drive_folder_id: String(row.drive_folder_id || ''),
    drive_folder_url: String(row.drive_folder_url || ''),
    gemini_api_key: decryptSecret(String(row.encrypted_gemini_key || '')),
    gemini_model: String(row.gemini_model || ''),
    gas_webapp_url: String(row.gas_webapp_url || ''),
    gas_secret_token: String(row.gas_secret_token || ''),
    login_username: String(row.login_username || ''),
    login_password_hash: String(row.login_password_hash || ''),
    updated_at: String(row.updated_at || ''),
  };
}

export async function upsertGoogleAccount(params: {
  email: string;
  name?: string;
  picture?: string;
  refreshToken?: string;
}): Promise<void> {
  const email = params.email.trim().toLowerCase();
  const name = (params.name || email).trim();
  const picture = (params.picture || '').trim();
  const encToken = params.refreshToken ? encryptSecret(params.refreshToken) : '';

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const db = readLocalDb();
    const existing = db.google_accounts[email];
    db.google_accounts[email] = {
      email,
      name,
      picture,
      encrypted_refresh_token: encToken || existing?.encrypted_refresh_token || '',
      updated_at: new Date().toISOString(),
    };
    writeLocalDb(db);
    return;
  }

  await ensureSchema();
  const sql = neon(dbUrl);
  if (encToken) {
    await sql`
      INSERT INTO kopdes_google_accounts (email, name, picture, encrypted_refresh_token, updated_at)
      VALUES (${email}, ${name}, ${picture}, ${encToken}, NOW())
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name,
        picture = EXCLUDED.picture,
        encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
        updated_at = NOW()
    `;
  } else {
    await sql`
      INSERT INTO kopdes_google_accounts (email, name, picture, encrypted_refresh_token, updated_at)
      VALUES (${email}, ${name}, ${picture}, '', NOW())
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name,
        picture = EXCLUDED.picture,
        updated_at = NOW()
    `;
  }
}

export async function getGoogleAccount(email: string): Promise<StoredGoogleAccount | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const db = readLocalDb();
    const row = db.google_accounts[cleanEmail];
    if (!row) return null;
    return {
      email: row.email,
      name: row.name,
      picture: row.picture,
      refreshToken: decryptSecret(row.encrypted_refresh_token || ''),
      updatedAt: row.updated_at,
    };
  }

  await ensureSchema();
  const sql = neon(dbUrl);
  const rows = await sql`
    SELECT email, name, picture, encrypted_refresh_token, updated_at
    FROM kopdes_google_accounts
    WHERE email = ${cleanEmail}
    LIMIT 1
  `;
  const row = rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    email: String(row.email),
    name: String(row.name || ''),
    picture: String(row.picture || ''),
    refreshToken: decryptSecret(String(row.encrypted_refresh_token || '')),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listStoredVillages(): Promise<StoredVillageRecord[]> {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const db = readLocalDb();
    return Object.values(db.villages).map((r) => mapVillageRow(r));
  }

  await ensureSchema();
  const sql = neon(dbUrl);
  const rows = await sql`SELECT * FROM kopdes_villages ORDER BY slug ASC`;
  return rows.map((r) => mapVillageRow(r as Record<string, unknown>));
}

export async function getStoredVillage(slug: string): Promise<StoredVillageRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const db = readLocalDb();
    const row = db.villages[cleanSlug];
    return row ? mapVillageRow(row) : null;
  }

  await ensureSchema();
  const sql = neon(dbUrl);
  const rows = await sql`
    SELECT * FROM kopdes_villages WHERE slug = ${cleanSlug} LIMIT 1
  `;
  const row = rows[0] as Record<string, unknown> | undefined;
  return row ? mapVillageRow(row) : null;
}

export async function upsertStoredVillage(
  slug: string,
  patch: Partial<StoredVillageRecord> & {
    clear_gemini_key?: boolean;
  }
): Promise<StoredVillageRecord> {
  const cleanSlug = slug.trim().toLowerCase();
  const existing = await getStoredVillage(cleanSlug);

  const merged: StoredVillageRecord = {
    slug: cleanSlug,
    kopdes_name: patch.kopdes_name ?? existing?.kopdes_name ?? `Kopdes Merah Putih Desa ${cleanSlug}`,
    desa: (patch.desa ?? existing?.desa ?? cleanSlug).toUpperCase(),
    kecamatan: patch.kecamatan ?? existing?.kecamatan ?? '',
    kabupaten: patch.kabupaten ?? existing?.kabupaten ?? '',
    provinsi: patch.provinsi ?? existing?.provinsi ?? '',
    locked: patch.locked ?? existing?.locked ?? false,
    auth_required: patch.auth_required ?? existing?.auth_required ?? false,
    owner_email: patch.owner_email ?? existing?.owner_email ?? '',
    allowed_emails: patch.allowed_emails ?? existing?.allowed_emails ?? '',
    refresh_token: patch.refresh_token ?? existing?.refresh_token ?? '',
    spreadsheet_id: patch.spreadsheet_id ?? existing?.spreadsheet_id ?? '',
    spreadsheet_url: patch.spreadsheet_url ?? existing?.spreadsheet_url ?? '',
    drive_folder_id: patch.drive_folder_id ?? existing?.drive_folder_id ?? '',
    drive_folder_url: patch.drive_folder_url ?? existing?.drive_folder_url ?? '',
    gemini_api_key: patch.clear_gemini_key
      ? ''
      : patch.gemini_api_key ?? existing?.gemini_api_key ?? '',
    gemini_model: patch.gemini_model ?? existing?.gemini_model ?? '',
    gas_webapp_url: patch.gas_webapp_url ?? existing?.gas_webapp_url ?? '',
    gas_secret_token: patch.gas_secret_token ?? existing?.gas_secret_token ?? '',
    login_username: patch.login_username ?? existing?.login_username ?? '',
    login_password_hash: patch.login_password_hash ?? existing?.login_password_hash ?? '',
    updated_at: new Date().toISOString(),
  };

  const encRefresh = merged.refresh_token ? encryptSecret(merged.refresh_token) : '';
  const encGemini = merged.gemini_api_key ? encryptSecret(merged.gemini_api_key) : '';

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const db = readLocalDb();
    db.villages[cleanSlug] = {
      ...merged,
      encrypted_refresh_token: encRefresh,
      encrypted_gemini_key: encGemini,
    };
    writeLocalDb(db);
    return merged;
  }

  await ensureSchema();
  const sql = neon(dbUrl);
  await sql`
    INSERT INTO kopdes_villages (
      slug, kopdes_name, desa, kecamatan, kabupaten, provinsi,
      locked, auth_required, owner_email, allowed_emails,
      encrypted_refresh_token, spreadsheet_id, spreadsheet_url,
      drive_folder_id, drive_folder_url, encrypted_gemini_key,
      gemini_model, gas_webapp_url, gas_secret_token, login_username, login_password_hash, updated_at
    ) VALUES (
      ${merged.slug}, ${merged.kopdes_name}, ${merged.desa}, ${merged.kecamatan},
      ${merged.kabupaten}, ${merged.provinsi}, ${merged.locked}, ${merged.auth_required},
      ${merged.owner_email}, ${merged.allowed_emails}, ${encRefresh},
      ${merged.spreadsheet_id}, ${merged.spreadsheet_url}, ${merged.drive_folder_id},
      ${merged.drive_folder_url}, ${encGemini}, ${merged.gemini_model},
      ${merged.gas_webapp_url}, ${merged.gas_secret_token}, ${merged.login_username},
      ${merged.login_password_hash}, NOW()
    )
    ON CONFLICT (slug) DO UPDATE SET
      kopdes_name = EXCLUDED.kopdes_name,
      desa = EXCLUDED.desa,
      kecamatan = EXCLUDED.kecamatan,
      kabupaten = EXCLUDED.kabupaten,
      provinsi = EXCLUDED.provinsi,
      locked = EXCLUDED.locked,
      auth_required = EXCLUDED.auth_required,
      owner_email = EXCLUDED.owner_email,
      allowed_emails = EXCLUDED.allowed_emails,
      encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
      spreadsheet_id = EXCLUDED.spreadsheet_id,
      spreadsheet_url = EXCLUDED.spreadsheet_url,
      drive_folder_id = EXCLUDED.drive_folder_id,
      drive_folder_url = EXCLUDED.drive_folder_url,
      encrypted_gemini_key = EXCLUDED.encrypted_gemini_key,
      gemini_model = EXCLUDED.gemini_model,
      gas_webapp_url = EXCLUDED.gas_webapp_url,
      gas_secret_token = EXCLUDED.gas_secret_token,
      login_username = EXCLUDED.login_username,
      login_password_hash = EXCLUDED.login_password_hash,
      updated_at = NOW()
  `;

  return merged;
}
