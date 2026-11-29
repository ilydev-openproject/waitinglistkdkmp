import type { VillageConfig } from './pakem';

export const KUWAWUR_VILLAGE: VillageConfig = {
  slug: 'kuwawur',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_KUWAWUR || 'Kopdes Merah Putih Desa Kuwawur',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_KUWAWUR || 'KUWAWUR').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_KUWAWUR || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_KUWAWUR || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_KUWAWUR || 'Jawa Tengah',
  codeGsDir: 'kuwawur',
  envKeys: {
    gemini: 'GEMINI_API_KEY_KUWAWUR',
    geminiModel: 'GEMINI_MODEL_KUWAWUR',
    gasUrl: 'GAS_WEBAPP_URL_KUWAWUR',
    gasToken: 'GAS_SECRET_TOKEN_KUWAWUR',
    lock: 'APP_LOCKED_KUWAWUR',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_KUWAWUR || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_KUWAWUR ||
      process.env.GEMINI_MODEL ||
      'gemini-3-flash-preview'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_KUWAWUR || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_KUWAWUR || 'kopdes-kuwawur-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_KUWAWUR ?? 'false').toLowerCase() === 'true',
};
