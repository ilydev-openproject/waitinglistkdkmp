import type { VillageConfig } from './pakem';

export const SUMBERSOKO_VILLAGE: VillageConfig = {
  slug: 'sumbersoko',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_SUMBERSOKO ||
    'Kopdes Merah Putih Desa Sumbersoko',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_SUMBERSOKO || 'SUMBERSOKO').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_SUMBERSOKO || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_SUMBERSOKO || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_SUMBERSOKO || 'Jawa Tengah',
  codeGsDir: 'sumbersoko',
  envKeys: {
    gemini: 'GEMINI_API_KEY_SUMBERSOKO',
    geminiModel: 'GEMINI_MODEL_SUMBERSOKO',
    gasUrl: 'GAS_WEBAPP_URL_SUMBERSOKO',
    gasToken: 'GAS_SECRET_TOKEN_SUMBERSOKO',
    lock: 'APP_LOCKED_SUMBERSOKO',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_SUMBERSOKO || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_SUMBERSOKO ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_SUMBERSOKO || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_SUMBERSOKO || 'kopdes-sumbersoko-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_SUMBERSOKO ?? 'false').toLowerCase() === 'true',
};
