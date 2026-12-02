import type { VillageConfig } from './pakem';

export const BATUREJO_VILLAGE: VillageConfig = {
  slug: 'baturejo',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_BATUREJO || 'Kopdes Merah Putih Desa Baturejo',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_BATUREJO || 'BATUREJO').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_BATUREJO || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_BATUREJO || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_BATUREJO || 'Jawa Tengah',
  codeGsDir: 'baturejo',
  envKeys: {
    gemini: 'GEMINI_API_KEY_BATUREJO',
    geminiModel: 'GEMINI_MODEL_BATUREJO',
    gasUrl: 'GAS_WEBAPP_URL_BATUREJO',
    gasToken: 'GAS_SECRET_TOKEN_BATUREJO',
    lock: 'APP_LOCKED_BATUREJO',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_BATUREJO || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_BATUREJO ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_BATUREJO || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_BATUREJO || 'kopdes-baturejo-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_BATUREJO ?? 'false').toLowerCase() === 'true',
};
