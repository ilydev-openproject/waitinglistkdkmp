import type { VillageConfig } from './pakem';

export const WEGIL_VILLAGE: VillageConfig = {
  slug: 'wegil',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_WEGIL ||
    'Kopdes Merah Putih Desa Wegil',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_WEGIL || 'WEGIL').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_WEGIL || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_WEGIL || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_WEGIL || 'Jawa Tengah',
  codeGsDir: 'wegil',
  envKeys: {
    gemini: 'GEMINI_API_KEY_WEGIL',
    geminiModel: 'GEMINI_MODEL_WEGIL',
    gasUrl: 'GAS_WEBAPP_URL_WEGIL',
    gasToken: 'GAS_SECRET_TOKEN_WEGIL',
    lock: 'APP_LOCKED_WEGIL',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_WEGIL || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_WEGIL ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_WEGIL || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_WEGIL || 'kopdes-wegil-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_WEGIL ?? 'false').toLowerCase() === 'true',
};
