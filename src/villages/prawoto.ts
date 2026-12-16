import type { VillageConfig } from './pakem';

export const PRAWOTO_VILLAGE: VillageConfig = {
  slug: 'prawoto',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_PRAWOTO ||
    'Kopdes Merah Putih Desa Prawoto',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_PRAWOTO || 'PRAWOTO').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_PRAWOTO || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_PRAWOTO || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_PRAWOTO || 'Jawa Tengah',
  codeGsDir: 'prawoto',
  envKeys: {
    gemini: 'GEMINI_API_KEY_PRAWOTO',
    geminiModel: 'GEMINI_MODEL_PRAWOTO',
    gasUrl: 'GAS_WEBAPP_URL_PRAWOTO',
    gasToken: 'GAS_SECRET_TOKEN_PRAWOTO',
    lock: 'APP_LOCKED_PRAWOTO',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_PRAWOTO || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_PRAWOTO ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_PRAWOTO || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_PRAWOTO || 'kopdes-prawoto-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_PRAWOTO ?? 'false').toLowerCase() === 'true',
};
