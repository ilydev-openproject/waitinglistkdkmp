export interface VillageEnvKeys {
  gemini: string;
  geminiModel: string;
  gasUrl: string;
  gasToken: string;
  lock: string;
}

export interface VillageConfig {
  slug: string;
  kopdesName: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  codeGsDir: string;
  envKeys: VillageEnvKeys;
  getGeminiApiKey: () => string;
  getGeminiModel: () => string;
  getGasWebappUrl: () => string;
  getGasSecretToken: () => string;
  isLocked: () => boolean;
}

export const PAKEM_VILLAGE: VillageConfig = {
  slug: 'pakem',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_PAKEM ||
    process.env.NEXT_PUBLIC_KOPDES_NAME ||
    'Kopdes Merah Putih Desa Pakem',
  desa: (
    process.env.NEXT_PUBLIC_DEFAULT_DESA_PAKEM ||
    process.env.NEXT_PUBLIC_DEFAULT_DESA ||
    'PAKEM'
  ).toUpperCase(),
  kecamatan:
    process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_PAKEM ||
    process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN ||
    'Sukolilo',
  kabupaten:
    process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_PAKEM ||
    process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN ||
    'Pati',
  provinsi:
    process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_PAKEM ||
    process.env.NEXT_PUBLIC_DEFAULT_PROVINSI ||
    'Jawa Tengah',
  codeGsDir: 'pakem',
  envKeys: {
    gemini: 'GEMINI_API_KEY',
    geminiModel: 'GEMINI_MODEL',
    gasUrl: 'GAS_WEBAPP_URL',
    gasToken: 'GAS_SECRET_TOKEN',
    lock: 'APP_LOCKED',
  },
  getGeminiApiKey: () =>
    (process.env.GEMINI_API_KEY_PAKEM || process.env.GEMINI_API_KEY || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_PAKEM ||
      process.env.GEMINI_MODEL ||
      'gemini-3-flash-preview'
    ).trim(),
  getGasWebappUrl: () =>
    (process.env.GAS_WEBAPP_URL_PAKEM || process.env.GAS_WEBAPP_URL || '').trim(),
  getGasSecretToken: () =>
    (
      process.env.GAS_SECRET_TOKEN_PAKEM ||
      process.env.GAS_SECRET_TOKEN ||
      'kopdes-pakem-2026'
    ).trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_PAKEM ?? process.env.APP_LOCKED ?? 'false').toLowerCase() ===
    'true',
};
