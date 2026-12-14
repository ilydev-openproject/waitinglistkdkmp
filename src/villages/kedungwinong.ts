import type { VillageConfig } from './pakem';

export const KEDUNGWINONG_VILLAGE: VillageConfig = {
  slug: 'kedungwinong',
  kopdesName:
    process.env.NEXT_PUBLIC_KOPDES_NAME_KEDUNGWINONG ||
    'Kopdes Merah Putih Desa Kedungwinong',
  desa: (process.env.NEXT_PUBLIC_DEFAULT_DESA_KEDUNGWINONG || 'KEDUNGWINONG').toUpperCase(),
  kecamatan: process.env.NEXT_PUBLIC_DEFAULT_KECAMATAN_KEDUNGWINONG || 'Sukolilo',
  kabupaten: process.env.NEXT_PUBLIC_DEFAULT_KABUPATEN_KEDUNGWINONG || 'Pati',
  provinsi: process.env.NEXT_PUBLIC_DEFAULT_PROVINSI_KEDUNGWINONG || 'Jawa Tengah',
  codeGsDir: 'kedungwinong',
  envKeys: {
    gemini: 'GEMINI_API_KEY_KEDUNGWINONG',
    geminiModel: 'GEMINI_MODEL_KEDUNGWINONG',
    gasUrl: 'GAS_WEBAPP_URL_KEDUNGWINONG',
    gasToken: 'GAS_SECRET_TOKEN_KEDUNGWINONG',
    lock: 'APP_LOCKED_KEDUNGWINONG',
  },
  getGeminiApiKey: () => (process.env.GEMINI_API_KEY_KEDUNGWINONG || '').trim(),
  getGeminiModel: () =>
    (
      process.env.GEMINI_MODEL_KEDUNGWINONG ||
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite'
    ).trim(),
  getGasWebappUrl: () => (process.env.GAS_WEBAPP_URL_KEDUNGWINONG || '').trim(),
  getGasSecretToken: () =>
    (process.env.GAS_SECRET_TOKEN_KEDUNGWINONG || 'kopdes-kedungwinong-2026').trim(),
  isLocked: () =>
    String(process.env.APP_LOCKED_KEDUNGWINONG ?? 'false').toLowerCase() === 'true',
};
