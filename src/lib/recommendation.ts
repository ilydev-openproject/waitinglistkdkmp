import { normalizeDesil } from './desil';
import {
  buildMonthlyKkPickupsMap,
  getHouseholdPickupSummary,
  type MonthlyKkPickupEntry,
} from './pickupHistory';
import type { ApplicantRecord } from './types';
import { digitsOnly } from './validators';

export type RecommendationCriterionId =
  | 'desil'
  | 'age'
  | 'pickup'
  | 'queue'
  | 'household';

export interface RecommendationCriterionMeta {
  id: RecommendationCriterionId;
  title: string;
  description: string;
}

export const RECOMMENDATION_CRITERIA_META: Record<
  RecommendationCriterionId,
  RecommendationCriterionMeta
> = {
  desil: {
    id: 'desil',
    title: 'Desil Terendah (1 → 10)',
    description: 'Desil 1–4 (Hijau) didahulukan, lalu 5–6, lalu 7–10',
  },
  age: {
    id: 'age',
    title: 'Umur Tertua (Lansia)',
    description: 'Warga usia lebih tua didahulukan (dari tanggal lahir / NIK)',
  },
  pickup: {
    id: 'pickup',
    title: 'Pengambilan Bulan Ini Paling Sedikit',
    description: 'Warga & No. KK yang paling sedikit ambil bulan ini didahulukan',
  },
  queue: {
    id: 'queue',
    title: 'Waktu Daftar Paling Awal',
    description: 'Antrean yang lebih dulu masuk didahulukan (FIFO)',
  },
  household: {
    id: 'household',
    title: 'Anggota KK Terbanyak',
    description: 'Keluarga dengan jumlah tanggungan lebih banyak didahulukan',
  },
};

export interface RecommendationCriterionConfig {
  id: RecommendationCriterionId;
  enabled: boolean;
}

export interface RecommendationSettings {
  criteria: RecommendationCriterionConfig[];
  onlyActiveQueue: boolean;
  topLimit: number; // 0 = semua, 10 / 20 / 50
}

export const DEFAULT_RECOMMENDATION_SETTINGS: RecommendationSettings = {
  criteria: [
    { id: 'desil', enabled: true },
    { id: 'pickup', enabled: true },
    { id: 'age', enabled: true },
    { id: 'queue', enabled: true },
    { id: 'household', enabled: false },
  ],
  onlyActiveQueue: true,
  topLimit: 0,
};

const STORAGE_KEY = 'kopdes_recommendation_prefs_v1';

export function loadRecommendationSettings(): RecommendationSettings {
  if (typeof window === 'undefined') return DEFAULT_RECOMMENDATION_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_RECOMMENDATION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RecommendationSettings>;
    const validIds = new Set(Object.keys(RECOMMENDATION_CRITERIA_META));
    const seen = new Set<RecommendationCriterionId>();
    const criteria: RecommendationCriterionConfig[] = [];
    if (Array.isArray(parsed.criteria)) {
      for (const item of parsed.criteria) {
        if (item && validIds.has(item.id) && !seen.has(item.id)) {
          seen.add(item.id);
          criteria.push({ id: item.id, enabled: Boolean(item.enabled) });
        }
      }
    }
    for (const def of DEFAULT_RECOMMENDATION_SETTINGS.criteria) {
      if (!seen.has(def.id)) criteria.push({ ...def });
    }
    return {
      criteria,
      onlyActiveQueue:
        typeof parsed.onlyActiveQueue === 'boolean'
          ? parsed.onlyActiveQueue
          : DEFAULT_RECOMMENDATION_SETTINGS.onlyActiveQueue,
      topLimit: typeof parsed.topLimit === 'number' && parsed.topLimit >= 0 ? parsed.topLimit : 0,
    };
  } catch {
    return DEFAULT_RECOMMENDATION_SETTINGS;
  }
}

export function saveRecommendationSettings(settings: RecommendationSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

/** Calculate approximate age in years from tanggal_lahir or fallback to NIK DDMMYY digits. */
export function getCitizenAgeYears(record: ApplicantRecord, refDate = new Date()): number | null {
  let year = 0;
  let month = 0;
  let day = 0;

  const dob = String(record.tanggal_lahir || '').trim();
  const isoMatch = dob.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmyMatch = dob.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);

  if (isoMatch) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10);
    day = parseInt(isoMatch[3], 10);
  } else if (dmyMatch) {
    day = parseInt(dmyMatch[1], 10);
    month = parseInt(dmyMatch[2], 10);
    year = parseInt(dmyMatch[3], 10);
  } else {
    const nik = digitsOnly(record.nik);
    if (nik.length === 16) {
      let dd = parseInt(nik.slice(6, 8), 10);
      const mm = parseInt(nik.slice(8, 10), 10);
      const yy = parseInt(nik.slice(10, 12), 10);
      if (dd > 40) dd -= 40;
      const curTwoDigitYear = refDate.getFullYear() % 100;
      const fullYear = yy <= curTwoDigitYear ? 2000 + yy : 1900 + yy;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        day = dd;
        month = mm;
        year = fullYear;
      }
    }
  }

  if (!year || !month || !day || year < 1900 || year > refDate.getFullYear()) {
    return null;
  }

  let age = refDate.getFullYear() - year;
  const mDiff = refDate.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && refDate.getDate() < day)) {
    age--;
  }
  return age >= 0 && age <= 130 ? age : null;
}

function getDesilRank(record: ApplicantRecord): number {
  const norm = normalizeDesil(record.desil);
  return norm ? parseInt(norm, 10) : 99;
}

function getHouseholdSize(record: ApplicantRecord): number {
  return Math.max(
    Number(record.jumlah_anggota_kk || 0),
    Array.isArray(record.anggota_keluarga) ? record.anggota_keluarga.length : 0
  );
}

function compareByCriterion(
  a: ApplicantRecord,
  b: ApplicantRecord,
  criterion: RecommendationCriterionId,
  selectedMonth: string,
  kkPickupsMap?: Map<string, MonthlyKkPickupEntry>
): number {
  switch (criterion) {
    case 'desil':
      return getDesilRank(a) - getDesilRank(b);
    case 'pickup': {
      const sumA = getHouseholdPickupSummary(a, selectedMonth, kkPickupsMap);
      const sumB = getHouseholdPickupSummary(b, selectedMonth, kkPickupsMap);
      if (sumA.kkTotal !== sumB.kkTotal) return sumA.kkTotal - sumB.kkTotal;
      return sumA.ownCount - sumB.ownCount;
    }
    case 'age': {
      const ageA = getCitizenAgeYears(a);
      const ageB = getCitizenAgeYears(b);
      if (ageA === null && ageB === null) return 0;
      if (ageA === null) return 1;
      if (ageB === null) return -1;
      return ageB - ageA;
    }
    case 'queue': {
      const timeA = String(a.registered_at || a.queue_code || '');
      const timeB = String(b.registered_at || b.queue_code || '');
      return timeA.localeCompare(timeB);
    }
    case 'household':
      return getHouseholdSize(b) - getHouseholdSize(a);
  }
}

export function sortByRecommendation(
  items: ApplicantRecord[],
  settings: RecommendationSettings,
  selectedMonth: string,
  allItemsForKkLookup?: ApplicantRecord[]
): ApplicantRecord[] {
  const activeCriteria = settings.criteria.filter((c) => c.enabled).map((c) => c.id);
  const kkPickupsMap = buildMonthlyKkPickupsMap(
    allItemsForKkLookup || items,
    selectedMonth
  );
  const filtered = settings.onlyActiveQueue
    ? items.filter(
        (item) => item.status_antrean !== 'SUDAH AMBIL' && item.status_antrean !== 'DITOLAK'
      )
    : [...items];

  filtered.sort((a, b) => {
    for (const criterion of activeCriteria) {
      const cmp = compareByCriterion(a, b, criterion, selectedMonth, kkPickupsMap);
      if (cmp !== 0) return cmp;
    }
    return String(a.queue_code || '').localeCompare(String(b.queue_code || ''));
  });

  if (settings.topLimit > 0) {
    return filtered.slice(0, settings.topLimit);
  }
  return filtered;
}
