import type { QueueStatus } from './types';

function jakartaParts(date = new Date()): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

export function getCurrentJakartaMonth(date = new Date()): string {
  const p = jakartaParts(date);
  return `${p.year}-${p.month}`;
}

export function getCurrentJakartaDate(date = new Date()): string {
  const p = jakartaParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Parse comma/whitespace-separated YYYY-MM-DD pickup dates, sorted ascending. */
export function parsePickupDates(raw?: string | null): string[] {
  if (!raw) return [];
  const matches = String(raw).match(/\d{4}-\d{2}-\d{2}/g);
  return matches ? [...matches].sort() : [];
}

export function formatPickupDates(dates: string[]): string {
  return dates
    .map((d) => String(d).trim())
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .join(', ');
}

/**
 * Return recorded pickup dates, falling back to updated_at/registered_at date
 * when status is already SUDAH AMBIL and riwayat_ambil was not yet populated.
 */
export function getEffectivePickupDates(record: {
  riwayat_ambil?: string;
  status_antrean?: QueueStatus | string;
  updated_at?: string;
  registered_at?: string;
}): string[] {
  const explicit = parsePickupDates(record.riwayat_ambil);
  if (explicit.length > 0) return explicit;
  if (record.status_antrean === 'SUDAH AMBIL') {
    const fallback =
      parsePickupDates(record.updated_at)[0] ||
      parsePickupDates(record.registered_at)[0];
    if (fallback) return [fallback];
  }
  return [];
}

export function countPickupsInMonth(
  record: {
    riwayat_ambil?: string;
    status_antrean?: QueueStatus | string;
    updated_at?: string;
    registered_at?: string;
  },
  yearMonth: string
): number {
  if (!yearMonth) return 0;
  return getEffectivePickupDates(record).filter((d) => d.startsWith(yearMonth)).length;
}
