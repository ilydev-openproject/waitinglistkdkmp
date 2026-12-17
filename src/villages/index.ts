import { isGoogleOAuthConfigured } from '@/lib/googleOAuth';
import type { AuthSession } from '@/lib/session';
import type { HealthStatus } from '@/lib/types';
import {
  getStoredVillage,
  isDatabaseConfigured,
  listStoredVillages,
  type StoredVillageRecord,
} from '@/lib/villageStore';
import { BALEADI_VILLAGE } from './baleadi';
import { BATUREJO_VILLAGE } from './baturejo';
import { CENGKALSEWU_VILLAGE } from './cengkalsewu';
import { GADUDERO_VILLAGE } from './gadudero';
import { KASIYAN_VILLAGE } from './kasiyan';
import { KEDUMULYO_VILLAGE } from './kedumulyo';
import { KEDUNGWINONG_VILLAGE } from './kedungwinong';
import { KUWAWUR_VILLAGE } from './kuwawur';
import { PAKEM_VILLAGE, type VillageConfig, type VillageEnvKeys } from './pakem';
import { PRAWOTO_VILLAGE } from './prawoto';
import { SUMBERSOKO_VILLAGE } from './sumbersoko';
import { WEGIL_VILLAGE } from './wegil';

export type { VillageConfig, VillageEnvKeys } from './pakem';

export const VILLAGES: VillageConfig[] = [
  PAKEM_VILLAGE,
  KUWAWUR_VILLAGE,
  BATUREJO_VILLAGE,
  SUMBERSOKO_VILLAGE,
  CENGKALSEWU_VILLAGE,
  KEDUMULYO_VILLAGE,
  KASIYAN_VILLAGE,
  GADUDERO_VILLAGE,
  KEDUNGWINONG_VILLAGE,
  WEGIL_VILLAGE,
  BALEADI_VILLAGE,
  PRAWOTO_VILLAGE,
];

export interface ResolvedVillageConfig {
  slug: string;
  kopdesName: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  codeGsDir: string;
  locked: boolean;
  authRequired: boolean;
  ownerEmail: string;
  allowedEmails: string;
  refreshToken: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  driveFolderId: string;
  driveFolderUrl: string;
  geminiApiKey: string;
  geminiModel: string;
  gasWebappUrl: string;
  gasSecretToken: string;
  loginUsername: string;
  loginPasswordHash: string;
  envKeys: VillageEnvKeys;
}

export function getVillageConfig(slug?: string | null): VillageConfig | null {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return PAKEM_VILLAGE;
  return VILLAGES.find((v) => v.slug === clean) || null;
}

function buildDefaultEnvKeys(slug: string): VillageEnvKeys {
  const upper = slug.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  return {
    gemini: `GEMINI_API_KEY_${upper}`,
    geminiModel: `GEMINI_MODEL_${upper}`,
    gasUrl: `GAS_WEBAPP_URL_${upper}`,
    gasToken: `GAS_SECRET_TOKEN_${upper}`,
    lock: `APP_LOCKED_${upper}`,
  };
}

function mergeVillageConfig(
  seed: VillageConfig | null,
  stored: StoredVillageRecord | null
): ResolvedVillageConfig | null {
  if (!seed && !stored) return null;
  const slug = seed?.slug || stored!.slug;
  const envKeys = seed?.envKeys || buildDefaultEnvKeys(slug);

  const envGeminiKey = seed ? seed.getGeminiApiKey() : (process.env[envKeys.gemini] || '').trim();
  const envGeminiModel = seed
    ? seed.getGeminiModel()
    : (process.env[envKeys.geminiModel] || process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim();
  const envGasUrl = seed ? seed.getGasWebappUrl() : (process.env[envKeys.gasUrl] || '').trim();
  const envGasToken = seed
    ? seed.getGasSecretToken()
    : (process.env[envKeys.gasToken] || '').trim();
  const envLocked = seed
    ? seed.isLocked()
    : String(process.env[envKeys.lock] ?? 'false').toLowerCase() === 'true';

  return {
    slug,
    kopdesName: stored?.kopdes_name || seed?.kopdesName || `Kopdes Merah Putih Desa ${slug}`,
    desa: (stored?.desa || seed?.desa || slug).toUpperCase(),
    kecamatan: stored?.kecamatan ?? seed?.kecamatan ?? '',
    kabupaten: stored?.kabupaten ?? seed?.kabupaten ?? '',
    provinsi: stored?.provinsi ?? seed?.provinsi ?? '',
    codeGsDir: seed?.codeGsDir || 'pakem',
    locked: stored ? stored.locked || envLocked : envLocked,
    authRequired: stored?.auth_required ?? false,
    ownerEmail: stored?.owner_email || '',
    allowedEmails: stored?.allowed_emails || '',
    refreshToken: stored?.refresh_token || '',
    spreadsheetId: stored?.spreadsheet_id || '',
    spreadsheetUrl: stored?.spreadsheet_url || '',
    driveFolderId: stored?.drive_folder_id || '',
    driveFolderUrl: stored?.drive_folder_url || '',
    geminiApiKey: stored?.gemini_api_key || envGeminiKey,
    geminiModel: stored?.gemini_model || envGeminiModel,
    gasWebappUrl: stored?.gas_webapp_url || envGasUrl,
    gasSecretToken: stored?.gas_secret_token || envGasToken,
    loginUsername: stored?.login_username || '',
    loginPasswordHash: stored?.login_password_hash || '',
    envKeys,
  };
}

export async function getResolvedVillageConfig(
  slug?: string | null
): Promise<ResolvedVillageConfig | null> {
  const clean = String(slug || '').trim().toLowerCase() || 'pakem';
  const seed = VILLAGES.find((v) => v.slug === clean) || null;
  const stored = await getStoredVillage(clean).catch(() => null);
  return mergeVillageConfig(seed, stored);
}

export async function requireResolvedVillage(
  slug?: string | null
): Promise<ResolvedVillageConfig> {
  const found = await getResolvedVillageConfig(slug);
  if (!found) {
    throw new Error(`Desa "${String(slug || '')}" tidak terdaftar di sistem.`);
  }
  return found;
}

export async function getAllResolvedVillages(): Promise<ResolvedVillageConfig[]> {
  const storedList = await listStoredVillages().catch(() => []);
  const bySlug = new Map<string, StoredVillageRecord>();
  for (const s of storedList) {
    bySlug.set(s.slug, s);
  }

  const result: ResolvedVillageConfig[] = [];
  for (const seed of VILLAGES) {
    const merged = mergeVillageConfig(seed, bySlug.get(seed.slug) || null);
    if (merged) result.push(merged);
    bySlug.delete(seed.slug);
  }

  for (const extra of bySlug.values()) {
    const merged = mergeVillageConfig(null, extra);
    if (merged) result.push(merged);
  }

  return result;
}

export function canUserAccessVillage(
  village: ResolvedVillageConfig,
  userEmail?: string | null
): boolean {
  if (!village.authRequired) return true;
  const clean = String(userEmail || '').trim().toLowerCase();
  if (!clean) return false;
  if (clean === `operator:${village.slug}`) return true;
  if (village.ownerEmail && clean === village.ownerEmail.toLowerCase()) return true;
  const allowed = village.allowedEmails
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(clean);
}

export function isVillageAdmin(
  village: ResolvedVillageConfig,
  userEmail?: string | null
): boolean {
  const clean = String(userEmail || '').trim().toLowerCase();
  if (!clean) return false;
  if (clean === `operator:${village.slug}`) return true;
  return Boolean(village.ownerEmail && clean === village.ownerEmail.toLowerCase());
}

export function canClaimVillage(
  village: ResolvedVillageConfig,
  userEmail?: string | null
): boolean {
  const clean = String(userEmail || '').trim().toLowerCase();
  if (clean === `operator:${village.slug}`) return true;
  return Boolean(clean && (!village.ownerEmail || clean === village.ownerEmail.toLowerCase()));
}

export function buildVillageHealth(
  village: ResolvedVillageConfig,
  session?: AuthSession | null
): HealthStatus {
  const usesOAuth = Boolean(village.refreshToken && village.spreadsheetId);
  const usesAppsScript = !usesOAuth && Boolean(village.gasWebappUrl && village.gasSecretToken);
  const storageMode: HealthStatus['storage_mode'] = usesOAuth
    ? 'google_oauth'
    : usesAppsScript
      ? 'apps_script'
      : 'unconfigured';

  return {
    ok: true,
    slug: village.slug,
    locked: village.locked,
    gemini_configured: Boolean(village.geminiApiKey),
    gemini_model: village.geminiModel,
    sheet_configured: usesOAuth || usesAppsScript,
    drive_enabled: usesOAuth ? Boolean(village.driveFolderId) : usesAppsScript,
    kopdes_name: village.kopdesName,
    defaults: {
      desa: village.desa,
      kecamatan: village.kecamatan,
      kabupaten: village.kabupaten,
      provinsi: village.provinsi,
    },
    oauth_configured: isGoogleOAuthConfigured(),
    database_configured: isDatabaseConfigured(),
    storage_mode: storageMode,
    owner_email: isVillageAdmin(village, session?.email) ? village.ownerEmail : '',
    spreadsheet_url: isVillageAdmin(village, session?.email) ? village.spreadsheetUrl : '',
    drive_folder_url: isVillageAdmin(village, session?.email) ? village.driveFolderUrl : '',
    auth_required: village.authRequired,
    allowed_emails: isVillageAdmin(village, session?.email) ? village.allowedEmails : '',
    login_username: village.loginUsername,
    login_configured: Boolean(village.loginUsername && village.loginPasswordHash),
    access_denied: village.authRequired && !canUserAccessVillage(village, session?.email),
    can_manage: canClaimVillage(village, session?.email),
    env_keys: {
      gemini: village.envKeys.gemini,
      gas_url: village.envKeys.gasUrl,
      gas_token: village.envKeys.gasToken,
      lock: village.envKeys.lock,
    },
  };
}
