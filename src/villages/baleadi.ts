import type { VillageConfig } from './pakem';

export const BALEADI_VILLAGE: VillageConfig = {
  slug: 'baleadi',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_BALEADI ||
    'Kopdes Merah Putih Desa Baleadi',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_BALEADI || 'BALEADI').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_BALEADI || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_BALEADI || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_BALEADI || 'Jawa Tengah',
  codeGsDir: 'baleadi',
  envKeys: {
    gemini: 'GEMINI_API_KEY_BALEADI',
    geminiModel: 'GEMINI_MODEL_BALEADI',
    gasUrl: 'GAS_WEBAPP_URL_BALEADI',
    gasToken: 'GAS_SECRET_TOKEN_BALEADI',
    lock: 'APP_LOCKED_BALEADI',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_BALEADI || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_BALEADI ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_BALEADI || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_BALEADI || 'kopdes-baleadi-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_BALEADI ?? 'false').toLowerCase() === 'true',
};
