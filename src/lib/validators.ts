import type { CrossCheckResult, KkMember, LpgType, QueueStatus, UserCategory } from './types';

export const QUEUE_STATUSES: QueueStatus[] = [
  'MENUNGGU',
  'TERVERIFIKASI',
  'DIHUBUNGI',
  'SUDAH AMBIL',
  'DITOLAK',
];

export const USER_CATEGORIES: UserCategory[] = [
  'Rumah Tangga',
  'Usaha Mikro',
  'Pengecer/Lainnya',
];

export const LPG_TYPES: LpgType[] = [
  'LPG 3 Kg (Subsidi)',
  'Bright Gas 5.5 Kg',
  'LPG 12 Kg',
];

export function cleanText(val: unknown): string {
  return String(val ?? '').replace(/\s+/g, ' ').trim();
}

export function upperText(val: unknown): string {
  return cleanText(val).toUpperCase();
}

export function digitsOnly(val: unknown): string {
  return String(val ?? '').replace(/\D+/g, '');
}

export function normalizeRtRw(val: unknown): string {
  const digits = digitsOnly(val);
  if (!digits) return '';
  return digits.slice(0, 3).padStart(3, '0');
}

export function normalizeDate(val: unknown): string {
  const raw = cleanText(val);
  if (!raw) return '';

  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const idMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (idMatch) {
    const day = Number(idMatch[1]);
    const month = Number(idMatch[2]);
    const year = Number(idMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return raw;
}

export function normalizeGender(val: unknown): string {
  const v = upperText(val);
  if (!v) return '';
  if (v.includes('LAKI') || v === 'L' || v === 'PRIA') return 'LAKI-LAKI';
  if (v.includes('PEREMPUAN') || v === 'P' || v.includes('WANITA')) return 'PEREMPUAN';
  return v;
}

export function normalizePhone(val: unknown): string {
  const digits = digitsOnly(val);
  if (!digits) return '';
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  return digits;
}

export function isValid16Digit(val: string): boolean {
  return /^\d{16}$/.test(val);
}

export function validateNikInfo(nik: string): { valid: boolean; hint: string } {
  if (!nik) return { valid: false, hint: 'Belum diisi (wajib 16 digit)' };
  if (!isValid16Digit(nik)) {
    return { valid: false, hint: `Baru ${nik.length} digit (harus 16 digit angka)` };
  }
  const prov = Number(nik.slice(0, 2));
  const rawDay = Number(nik.slice(6, 8));
  const month = Number(nik.slice(8, 10));
  const day = rawDay > 40 ? rawDay - 40 : rawDay;
  if (prov < 11 || day < 1 || day > 31 || month < 1 || month > 12) {
    return { valid: true, hint: '16 digit (periksa ulang angka tanggal lahir/wilayah pada KTP)' };
  }
  return { valid: true, hint: 'Format NIK 16 digit valid' };
}

export function crossCheckKtpWithKk(
  ktpNik: string,
  ktpName: string,
  members: KkMember[]
): CrossCheckResult {
  const cleanNik = digitsOnly(ktpNik);
  const cleanName = upperText(ktpName);

  if (!cleanNik || members.length === 0) {
    return {
      status: 'incomplete',
      message: 'NIK KTP atau tabel anggota KK belum lengkap untuk pencocokan silang.',
      matched_relation: '',
    };
  }

  for (const m of members) {
    if (digitsOnly(m.nik) === cleanNik) {
      const rel = upperText(m.hubungan_keluarga);
      const memberName = upperText(m.nama_lengkap);
      if (cleanName && memberName && cleanName !== memberName) {
        return {
          status: 'warning',
          message: `NIK cocok di KK (${rel || 'Anggota'}), tetapi ejaan nama berbeda: KTP "${cleanName}" vs KK "${memberName}".`,
          matched_relation: rel,
        };
      }
      return {
        status: 'matched',
        message: `NIK KTP cocok di dalam daftar anggota KK${rel ? ` (${rel})` : ''}.`,
        matched_relation: rel,
      };
    }
  }

  return {
    status: 'mismatch',
    message: 'Perhatian: NIK KTP belum ditemukan dalam daftar anggota KK. Periksa apakah KK sudah diperbarui atau foto NIK kurang jelas.',
    matched_relation: '',
  };
}
