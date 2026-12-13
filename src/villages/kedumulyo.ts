import type { VillageConfig } from './pakem';

export const KEDUMULYO_VILLAGE: VillageConfig = {
  slug: 'kedumulyo',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_KEDUMULYO ||
    'Kopdes Merah Putih Desa Kedumulyo',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_KEDUMULYO || 'KEDUMULYO').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_KEDUMULYO || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_KEDUMULYO || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_KEDUMULYO || 'Jawa Tengah',
  codeGsDir: 'kedumulyo',
  envKeys: {
    gemini: 'GEMINI_API_KEY_KEDUMULYO',
    geminiModel: 'GEMINI_MODEL_KEDUMULYO',
    gasUrl: 'GAS_WEBAPP_URL_KEDUMULYO',
    gasToken: 'GAS_SECRET_TOKEN_KEDUMULYO',
    lock: 'APP_LOCKED_KEDUMULYO',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_KEDUMULYO || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_KEDUMULYO ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_KEDUMULYO || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_KEDUMULYO || 'kopdes-kedumulyo-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_KEDUMULYO ?? 'false').toLowerCase() === 'true',
};
