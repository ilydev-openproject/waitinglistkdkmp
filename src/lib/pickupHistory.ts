import type { ApplicantRecord, QueueStatus } from './types';
import { digitsOnly } from './validators';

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

export interface MonthlyKkPickupEntry {
  totalPickups: number;
  pickers: Array<{ queue_code: string; nama_lengkap: string; count: number }>;
}

/**
 * Aggregate total monthly pickups per No. KK across all rows,
 * so other KTPs sharing the same No. KK reflect prior pickups by family members.
 */
export function buildMonthlyKkPickupsMap(
  items: ApplicantRecord[],
  yearMonth: string
): Map<string, MonthlyKkPickupEntry> {
  const map = new Map<string, MonthlyKkPickupEntry>();
  if (!yearMonth) return map;

  for (const item of items) {
    const kk = digitsOnly(item.no_kk);
    if (!kk) continue;
    const count = countPickupsInMonth(item, yearMonth);
    let entry = map.get(kk);
    if (!entry) {
      entry = { totalPickups: 0, pickers: [] };
      map.set(kk, entry);
    }
    if (count > 0) {
      entry.totalPickups += count;
      entry.pickers.push({
        queue_code: String(item.queue_code || ''),
        nama_lengkap: String(item.nama_lengkap || ''),
        count,
      });
    }
  }
  return map;
}

export function getHouseholdPickupSummary(
  record: ApplicantRecord,
  yearMonth: string,
  kkPickupsMap?: Map<string, MonthlyKkPickupEntry>
) {
  const ownCount = countPickupsInMonth(record, yearMonth);
  const kk = digitsOnly(record.no_kk);
  const entry = kk && kkPickupsMap ? kkPickupsMap.get(kk) : undefined;
  const kkTotal = entry ? Math.max(entry.totalPickups, ownCount) : ownCount;
  const otherPickers = entry
    ? entry.pickers.filter((p) => p.queue_code !== String(record.queue_code || ''))
    : [];
  return {
    ownCount,
    kkTotal,
    hasOtherKkPickups: otherPickers.length > 0,
    otherPickers,
  };
}
