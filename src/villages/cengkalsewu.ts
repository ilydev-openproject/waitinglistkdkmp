import type { VillageConfig } from './pakem';

export const CENGKALSEWU_VILLAGE: VillageConfig = {
  slug: 'cengkalsewu',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_CENGKALSEWU ||
    'Kopdes Merah Putih Desa Cengkalsewu',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_CENGKALSEWU || 'CENGKALSEWU').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_CENGKALSEWU || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_CENGKALSEWU || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_CENGKALSEWU || 'Jawa Tengah',
  codeGsDir: 'cengkalsewu',
  envKeys: {
    gemini: 'GEMINI_API_KEY_CENGKALSEWU',
    geminiModel: 'GEMINI_MODEL_CENGKALSEWU',
    gasUrl: 'GAS_WEBAPP_URL_CENGKALSEWU',
    gasToken: 'GAS_SECRET_TOKEN_CENGKALSEWU',
    lock: 'APP_LOCKED_CENGKALSEWU',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_CENGKALSEWU || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_CENGKALSEWU ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_CENGKALSEWU || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_CENGKALSEWU || 'kopdes-cengkalsewu-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_CENGKALSEWU ?? 'false').toLowerCase() === 'true',
};
