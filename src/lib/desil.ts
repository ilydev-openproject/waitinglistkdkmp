export const DESIL_VALUES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export type DesilTier = 'green' | 'yellow' | 'red' | 'none';

export interface DesilMeta {
  value: string;
  label: string;
  shortLabel: string;
  tier: DesilTier;
  badgeClass: string;
  dotClass: string;
}

/** Normalize user or sheet Desil input to "1".."10", or "" if empty/invalid. */
export function normalizeDesil(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  if (Number.isNaN(num) || num < 1 || num > 10) return '';
  return String(num);
}

/** Return display label and color classes for Desil 1-4 (green), 5-6 (yellow), 7-10 (red). */
export function getDesilMeta(raw: unknown): DesilMeta {
  const val = normalizeDesil(raw);
  if (!val) {
    return {
      value: '',
      label: 'Belum Cek Desil',
      shortLabel: 'Desil -',
      tier: 'none',
      badgeClass: 'bg-zinc-100 text-zinc-500 ring-zinc-200',
      dotClass: 'bg-zinc-400',
    };
  }
  const num = parseInt(val, 10);
  if (num <= 4) {
    return {
      value: val,
      label: `Desil ${val} (Prioritas / Hijau)`,
      shortLabel: `Desil ${val}`,
      tier: 'green',
      badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
      dotClass: 'bg-emerald-500',
    };
  }
  if (num <= 6) {
    return {
      value: val,
      label: `Desil ${val} (Menengah / Kuning)`,
      shortLabel: `Desil ${val}`,
      tier: 'yellow',
      badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    value: val,
    label: `Desil ${val} (Mampu / Merah)`,
    shortLabel: `Desil ${val}`,
    tier: 'red',
    badgeClass: 'bg-red-50 text-[#CC2331] ring-red-200',
    dotClass: 'bg-[#CC2331]',
  };
}
