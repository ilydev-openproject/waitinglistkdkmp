import type { VillageConfig } from './pakem';

export const GADUDERO_VILLAGE: VillageConfig = {
  slug: 'gadudero',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_GADUDERO ||
    'Kopdes Merah Putih Desa Gadudero',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_GADUDERO || 'GADUDERO').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_GADUDERO || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_GADUDERO || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_GADUDERO || 'Jawa Tengah',
  codeGsDir: 'gadudero',
  envKeys: {
    gemini: 'GEMINI_API_KEY_GADUDERO',
    geminiModel: 'GEMINI_MODEL_GADUDERO',
    gasUrl: 'GAS_WEBAPP_URL_GADUDERO',
    gasToken: 'GAS_SECRET_TOKEN_GADUDERO',
    lock: 'APP_LOCKED_GADUDERO',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_GADUDERO || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_GADUDERO ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_GADUDERO || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_GADUDERO || 'kopdes-gadudero-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_GADUDERO ?? 'false').toLowerCase() === 'true',
};
