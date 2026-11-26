import {
  crossCheckKtpWithKk,
  digitsOnly,
  normalizeDate,
  normalizeGender,
  normalizeRtRw,
  upperText,
} from './validators';
import type { KkFields, KkMember, KtpFields, OcrExtractionResponse } from './types';

declare global {
  interface Window {
    Tesseract?: {
      recognize: (
        image: string,
        lang: string,
        opts?: Record<string, unknown>
      ) => Promise<{ data: { text: string } }>;
    };
  }
}

async function ensureTesseractLoaded(): Promise<NonNullable<Window['Tesseract']>> {
  if (typeof window === 'undefined') {
    throw new Error('OCR lokal hanya berjalan di browser.');
  }
  if (window.Tesseract) return window.Tesseract;

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[data-tesseract-cdn="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Gagal memuat Tesseract OCR.')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.dataset.tesseractCdn = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal mengunduh library OCR lokal dari CDN.'));
    document.head.appendChild(script);
  });

  if (!window.Tesseract) {
    throw new Error('Tesseract gagal diinisialisasi.');
  }
  return window.Tesseract;
}

function fixNumericOcrNoise(raw: string): string {
  return raw
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[Bb]/g, '8')
    .replace(/\D+/g, '');
}

function extract16DigitCandidates(text: string): string[] {
  const matches = text.match(/[0-9OoQDIl|!ZzSsBb\s-]{15,24}/g) || [];
  const results: string[] = [];
  for (const m of matches) {
    const digits = fixNumericOcrNoise(m);
    if (digits.length === 16 && !results.includes(digits)) {
      results.push(digits);
    }
  }
  return results;
}

function extractLabeledLine(lines: string[], regex: RegExp): string {
  for (const line of lines) {
    const m = line.match(regex);
    if (m && m[1]) {
      return upperText(m[1].replace(/^[:.\-\s]+/, ''));
    }
  }
  return '';
}

export function parseIndonesianKtpText(rawText: string): KtpFields {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const joined = lines.join('\n');
  const candidates = extract16DigitCandidates(joined);
  const nik = candidates[0] || '';

  let provinsi = '';
  let kabupaten_kota = '';
  for (const line of lines.slice(0, 5)) {
    const u = upperText(line);
    if (!provinsi && u.includes('PROVINSI')) {
      provinsi = u.replace(/^.*PROVINSI\s*/, '').trim();
    } else if (!kabupaten_kota && (u.includes('KABUPATEN') || u.includes('KOTA '))) {
      kabupaten_kota = u;
    }
  }

  const nama_lengkap = extractLabeledLine(lines, /NAMA\s*[:.;-]?\s*(.+)$/i);
  const ttlRaw = extractLabeledLine(lines, /TEMPAT\s*\/?\s*TGL\.?\s*LAHIR\s*[:.;-]?\s*(.+)$/i);
  let tempat_lahir = '';
  let tanggal_lahir = '';
  if (ttlRaw) {
    const dateMatch = ttlRaw.match(/(\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/);
    if (dateMatch) {
      tanggal_lahir = normalizeDate(dateMatch[1]);
      tempat_lahir = upperText(ttlRaw.slice(0, dateMatch.index).replace(/[,\s]+$/, ''));
    } else {
      tempat_lahir = ttlRaw;
    }
  }

  let jenis_kelamin = normalizeGender(extractLabeledLine(lines, /JENIS\s*KELAMIN\s*[:.;-]?\s*([A-Z\s-]+)/i));
  if (!jenis_kelamin) {
    const u = upperText(joined);
    if (u.includes('LAKI-LAKI') || u.includes('LAKI LAKI')) jenis_kelamin = 'LAKI-LAKI';
    else if (u.includes('PEREMPUAN')) jenis_kelamin = 'PEREMPUAN';
  }

  const golMatch = joined.match(/GOL\.?\s*DARAH\s*[:.;-]?\s*(AB|A|B|O|-)/i);
  const golongan_darah = golMatch ? upperText(golMatch[1]) : '';

  const alamat = extractLabeledLine(lines, /^ALAMAT\s*[:.;-]?\s*(.+)$/i);
  const rtrwRaw = extractLabeledLine(lines, /RT\s*\/?\s*RW\s*[:.;-]?\s*(.+)$/i);
  let rt = '';
  let rw = '';
  if (rtrwRaw) {
    const parts = rtrwRaw.split(/[/\\|\s]+/).filter(Boolean);
    if (parts[0]) rt = normalizeRtRw(parts[0]);
    if (parts[1]) rw = normalizeRtRw(parts[1]);
  }

  const dusunMatch = alamat.match(/(?:DSN|DUSUN|DK|DUKUH|KP)\.?\s+([A-Z0-9\s]+?)(?:,|$)/i);
  const dusun = dusunMatch ? upperText(dusunMatch[1]) : '';

  const desa_kelurahan = extractLabeledLine(lines, /KEL(?:URAHAN)?\s*\/?\s*DESA\s*[:.;-]?\s*(.+)$/i);
  const kecamatan = extractLabeledLine(lines, /KECAMATAN\s*[:.;-]?\s*(.+)$/i);
  const agama = extractLabeledLine(lines, /AGAMA\s*[:.;-]?\s*(.+)$/i);
  const status_perkawinan = extractLabeledLine(lines, /STATUS\s*PERKAWINAN\s*[:.;-]?\s*(.+)$/i);
  const pekerjaan = extractLabeledLine(lines, /PEKERJAAN\s*[:.;-]?\s*(.+)$/i);
  const kewarganegaraan = extractLabeledLine(lines, /KEWARGANEGARAAN\s*[:.;-]?\s*(.+)$/i) || 'WNI';
  const berlaku_hingga = extractLabeledLine(lines, /BERLAKU\s*HINGGA\s*[:.;-]?\s*(.+)$/i) || 'SEUMUR HIDUP';

  return {
    nik,
    nama_lengkap,
    tempat_lahir,
    tanggal_lahir,
    jenis_kelamin,
    golongan_darah,
    alamat,
    rt,
    rw,
    dusun,
    desa_kelurahan,
    kecamatan,
    kabupaten_kota,
    provinsi,
    agama,
    status_perkawinan,
    pekerjaan,
    kewarganegaraan,
    berlaku_hingga,
  };
}

export function parseIndonesianKkText(rawText: string): { kk: KkFields; anggota: KkMember[] } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const joined = lines.join('\n');
  const candidates = extract16DigitCandidates(joined);
  const no_kk = candidates[0] || '';

  const nama_kepala_keluarga = extractLabeledLine(lines, /NAMA\s*KEPALA\s*KELUARGA\s*[:.;-]?\s*(.+)$/i);
  const alamat = extractLabeledLine(lines, /ALAMAT\s*[:.;-]?\s*(.+)$/i);
  const desa_kelurahan = extractLabeledLine(lines, /DESA\s*\/?\s*KELURAHAN\s*[:.;-]?\s*(.+)$/i);
  const kecamatan = extractLabeledLine(lines, /KECAMATAN\s*[:.;-]?\s*(.+)$/i);
  const kabupaten_kota = extractLabeledLine(lines, /KABUPATEN\s*\/?\s*KOTA\s*[:.;-]?\s*(.+)$/i);
  const provinsi = extractLabeledLine(lines, /PROVINSI\s*[:.;-]?\s*(.+)$/i);
  const rtrwRaw = extractLabeledLine(lines, /RT\s*\/?\s*RW\s*[:.;-]?\s*(.+)$/i);
  let rt = '';
  let rw = '';
  if (rtrwRaw) {
    const parts = rtrwRaw.split(/[/\\|\s]+/).filter(Boolean);
    if (parts[0]) rt = normalizeRtRw(parts[0]);
    if (parts[1]) rw = normalizeRtRw(parts[1]);
  }

  const anggota: KkMember[] = [];
  const memberNiks = candidates.slice(1);
  memberNiks.forEach((nik, idx) => {
    const lineWithNik = lines.find((l) => fixNumericOcrNoise(l).includes(nik)) || '';
    const beforeNik = upperText(lineWithNik.split(/\d{6,}/)[0] || '').replace(/^\d+\s*/, '');
    anggota.push({
      no_urut: idx + 1,
      nik,
      nama_lengkap: beforeNik || `ANGGOTA ${idx + 1}`,
      jenis_kelamin: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      agama: '',
      pendidikan: '',
      jenis_pekerjaan: '',
      status_perkawinan: '',
      hubungan_keluarga: '',
      kewarganegaraan: 'WNI',
      nama_ayah: '',
      nama_ibu: '',
    });
  });

  return {
    kk: {
      no_kk,
      nama_kepala_keluarga,
      hubungan_pendaftar_kk: '',
      alamat,
      rt,
      rw,
      dusun: '',
      desa_kelurahan,
      kecamatan,
      kabupaten_kota,
      provinsi,
      kode_pos: digitsOnly(extractLabeledLine(lines, /KODE\s*POS\s*[:.;-]?\s*(\d+)/i)),
    },
    anggota,
  };
}

export async function runLocalOcrFallback(
  ktpDataUrl: string | null,
  kkDataUrl: string | null,
  onProgress?: (msg: string) => void
): Promise<OcrExtractionResponse> {
  const Tesseract = await ensureTesseractLoaded();

  let ktp: KtpFields = {
    nik: '',
    nama_lengkap: '',
    tempat_lahir: '',
    tanggal_lahir: '',
    jenis_kelamin: '',
    golongan_darah: '',
    alamat: '',
    rt: '',
    rw: '',
    dusun: '',
    desa_kelurahan: '',
    kecamatan: '',
    kabupaten_kota: '',
    provinsi: '',
    agama: '',
    status_perkawinan: '',
    pekerjaan: '',
    kewarganegaraan: 'WNI',
    berlaku_hingga: 'SEUMUR HIDUP',
  };

  let kk: KkFields = {
    no_kk: '',
    nama_kepala_keluarga: '',
    hubungan_pendaftar_kk: '',
    alamat: '',
    rt: '',
    rw: '',
    dusun: '',
    desa_kelurahan: '',
    kecamatan: '',
    kabupaten_kota: '',
    provinsi: '',
    kode_pos: '',
  };

  let anggota_keluarga: KkMember[] = [];

  if (ktpDataUrl) {
    onProgress?.('Membaca foto KTP secara lokal...');
    const res = await Tesseract.recognize(ktpDataUrl, 'ind+eng');
    ktp = parseIndonesianKtpText(res.data.text || '');
  }

  if (kkDataUrl) {
    onProgress?.('Membaca foto KK secara lokal...');
    const res = await Tesseract.recognize(kkDataUrl, 'ind+eng');
    const parsedKk = parseIndonesianKkText(res.data.text || '');
    kk = parsedKk.kk;
    anggota_keluarga = parsedKk.anggota;
  }

  const cross_check = crossCheckKtpWithKk(ktp.nik, ktp.nama_lengkap, anggota_keluarga);

  return {
    ok: true,
    source: 'ocr-lokal-tesseract',
    ktp,
    kk,
    anggota_keluarga,
    cross_check,
    notes: 'Hasil OCR lokal di browser — harap periksa ulang seluruh field terutama tabel anggota KK.',
  };
}
