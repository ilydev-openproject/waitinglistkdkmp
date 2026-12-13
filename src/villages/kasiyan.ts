import type { VillageConfig } from './pakem';

export const KASIYAN_VILLAGE: VillageConfig = {
  slug: 'kasiyan',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_KASIYAN ||
    'Kopdes Merah Putih Desa Kasiyan',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_KASIYAN || 'KASIYAN').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_KASIYAN || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_KASIYAN || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_KASIYAN || 'Jawa Tengah',
  codeGsDir: 'kasiyan',
  envKeys: {
    gemini: 'GEMINI_API_KEY_KASIYAN',
    geminiModel: 'GEMINI_MODEL_KASIYAN',
    gasUrl: 'GAS_WEBAPP_URL_KASIYAN',
    gasToken: 'GAS_SECRET_TOKEN_KASIYAN',
    lock: 'APP_LOCKED_KASIYAN',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_KASIYAN || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_KASIYAN ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_KASIYAN || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_KASIYAN || 'kopdes-kasiyan-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_KASIYAN ?? 'false').toLowerCase() === 'true',
};
