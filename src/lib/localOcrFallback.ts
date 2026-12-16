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
    throw new Error('Pure OCR hanya berjalan di browser.');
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
    script.onerror = () => reject(new Error('Gagal mengunduh library Pure OCR dari CDN.'));
    document.head.appendChild(script);
  });

  if (!window.Tesseract) {
    throw new Error('Tesseract gagal diinisialisasi.');
  }
  return window.Tesseract;
}

/**
 * Preprocess document photo on an offscreen canvas (upscale small text, grayscale,
 * and contrast stretch) before passing to Tesseract OCR. Original color photo is kept intact for Drive.
 */
async function preprocessImageForOcr(dataUrl: string): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar OCR.'));
      el.src = dataUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return dataUrl;

    // Target ~1400..2000px on the longest side for crisp glyph recognition
    const longest = Math.max(srcW, srcH);
    let scale = 1;
    if (longest < 1400) scale = Math.min(2.2, 1600 / longest);
    else if (longest > 2200) scale = 2000 / longest;

    const w = Math.round(srcW * scale);
    const h = Math.round(srcH * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;
    // Grayscale + moderate contrast stretch (helps blue e-KTP background & small KK font)
    const contrast = 1.45;
    const intercept = 128 * (1 - contrast);
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const boosted = Math.max(0, Math.min(255, lum * contrast + intercept));
      px[i] = boosted;
      px[i + 1] = boosted;
      px[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return dataUrl;
  }
}

function fixNumericOcrNoise(raw: string): string {
  return raw
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Aa]/g, '4')
    .replace(/[Ss]/g, '5')
    .replace(/[Gg]/g, '6')
    .replace(/[Bb]/g, '8')
    .replace(/\D+/g, '');
}

function extract16DigitCandidates(text: string): string[] {
  const matches = text.match(/[0-9OoQDIl|!ZzSsBbGg\s.-]{15,24}/g) || [];
  const results: string[] = [];
  for (const m of matches) {
    const digits = fixNumericOcrNoise(m);
    if (digits.length === 16 && !results.includes(digits)) {
      results.push(digits);
    }
  }
  return results;
}

function deriveFromNik(nik: string): { tanggal_lahir: string; jenis_kelamin: string } {
  const clean = digitsOnly(nik);
  if (clean.length !== 16) return { tanggal_lahir: '', jenis_kelamin: '' };
  let dd = parseInt(clean.slice(6, 8), 10);
  const mm = parseInt(clean.slice(8, 10), 10);
  const yy = parseInt(clean.slice(10, 12), 10);
  if (Number.isNaN(dd) || Number.isNaN(mm) || Number.isNaN(yy)) {
    return { tanggal_lahir: '', jenis_kelamin: '' };
  }
  const jenis_kelamin = dd > 40 ? 'PEREMPUAN' : 'LAKI-LAKI';
  if (dd > 40) dd -= 40;
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) {
    return { tanggal_lahir: '', jenis_kelamin };
  }
  const curTwoDigitYear = new Date().getFullYear() % 100;
  const fullYear = yy <= curTwoDigitYear ? 2000 + yy : 1900 + yy;
  const tanggal_lahir = `${fullYear}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return { tanggal_lahir, jenis_kelamin };
}

function cleanFieldValue(val: string): string {
  return upperText(
    val
      .replace(/^[:.;=\-\s]+/, '')
      .replace(/[|_=~]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function extractLabeledLine(lines: string[], regex: RegExp): string {
  for (const line of lines) {
    const m = line.match(regex);
    if (m && m[1]) {
      const cleaned = cleanFieldValue(m[1]);
      if (cleaned) return cleaned;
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
  const nikDerived = deriveFromNik(nik);

  let provinsi = '';
  let kabupaten_kota = '';
  for (const line of lines.slice(0, 6)) {
    const u = upperText(line);
    if (!provinsi && /PROV[I1L]NS[I1L]/i.test(u)) {
      provinsi = cleanFieldValue(u.replace(/^.*PROV[I1L]NS[I1L]\s*/, ''));
    } else if (!kabupaten_kota && /(KABUPATEN|KOTA\s+)/i.test(u)) {
      kabupaten_kota = cleanFieldValue(u);
    }
  }

  const nama_lengkap = extractLabeledLine(
    lines,
    /(?:NAMA|Narna|N4MA)\s*[:.;=\-]?\s*(.+)$/i
  );
  const ttlRaw = extractLabeledLine(
    lines,
    /(?:TEMPAT|Tempal|Tempa[tv])\s*\/?\s*(?:TGL|Tgl|Tgi)\.?\s*(?:LAHIR|Lah[il]r)\s*[:.;=\-]?\s*(.+)$/i
  );
  let tempat_lahir = '';
  let tanggal_lahir = '';
  if (ttlRaw) {
    const dateMatch = ttlRaw.match(/(\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{4})/);
    if (dateMatch) {
      tanggal_lahir = normalizeDate(dateMatch[1].replace(/\s+/g, ''));
      tempat_lahir = cleanFieldValue(ttlRaw.slice(0, dateMatch.index).replace(/[,\s]+$/, ''));
    } else {
      tempat_lahir = ttlRaw;
    }
  }
  if (!tanggal_lahir && nikDerived.tanggal_lahir) {
    tanggal_lahir = nikDerived.tanggal_lahir;
  }

  let jenis_kelamin = normalizeGender(
    extractLabeledLine(lines, /JEN[I1L]S\s*KELAM[I1L]N\s*[:.;=\-]?\s*([A-Z\s-]+)/i)
  );
  if (!jenis_kelamin) {
    const u = upperText(joined);
    if (u.includes('LAKI-LAKI') || u.includes('LAKI LAKI')) jenis_kelamin = 'LAKI-LAKI';
    else if (u.includes('PEREMPUAN')) jenis_kelamin = 'PEREMPUAN';
    else if (nikDerived.jenis_kelamin) jenis_kelamin = nikDerived.jenis_kelamin;
  }

  const golMatch = joined.match(/GOL\.?\s*DARAH\s*[:.;=\-]?\s*(AB|A|B|O|-)/i);
  const golongan_darah = golMatch ? upperText(golMatch[1]) : '';

  const alamat = extractLabeledLine(lines, /^A[L1I]AMAT\s*[:.;=\-]?\s*(.+)$/i);
  const rtrwRaw = extractLabeledLine(lines, /RT\s*[/\\|I]?\s*RW\s*[:.;=\-]?\s*(.+)$/i);
  let rt = '';
  let rw = '';
  if (rtrwRaw) {
    const parts = rtrwRaw.split(/[/\\|\s-]+/).filter(Boolean);
    if (parts[0]) rt = normalizeRtRw(fixNumericOcrNoise(parts[0]) || parts[0]);
    if (parts[1]) rw = normalizeRtRw(fixNumericOcrNoise(parts[1]) || parts[1]);
  } else {
    const inlineRtRw = joined.match(/\b([0-9Oo]{3})\s*[/\\|]\s*([0-9Oo]{3})\b/);
    if (inlineRtRw) {
      rt = normalizeRtRw(fixNumericOcrNoise(inlineRtRw[1]));
      rw = normalizeRtRw(fixNumericOcrNoise(inlineRtRw[2]));
    }
  }

  const dusunMatch = alamat.match(/(?:DSN|DUSUN|DK|DUKUH|KP)\.?\s+([A-Z0-9\s]+?)(?:,|$)/i);
  const dusun = dusunMatch ? upperText(dusunMatch[1]) : '';

  const desa_kelurahan = extractLabeledLine(
    lines,
    /KE[L1](?:URAHAN)?\s*\/?\s*DESA\s*[:.;=\-]?\s*(.+)$/i
  );
  const kecamatan = extractLabeledLine(lines, /KECAMAT[AO]N\s*[:.;=\-]?\s*(.+)$/i);
  const agama = extractLabeledLine(lines, /AGAM[AO]\s*[:.;=\-]?\s*(.+)$/i);
  const status_perkawinan = extractLabeledLine(
    lines,
    /STATUS\s*PERKAW[I1L]NAN\s*[:.;=\-]?\s*(.+)$/i
  );
  const pekerjaan = extractLabeledLine(lines, /PEKERJA[AO]N\s*[:.;=\-]?\s*(.+)$/i);
  const kewarganegaraan =
    extractLabeledLine(lines, /KEWARGANEGARA[AO]N\s*[:.;=\-]?\s*(.+)$/i) || 'WNI';
  const berlaku_hingga =
    extractLabeledLine(lines, /BERLAKU\s*H[I1L]NGGA\s*[:.;=\-]?\s*(.+)$/i) || 'SEUMUR HIDUP';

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

  // Prefer the 16-digit number near "No." / top of KK if available
  const noKkLine = lines.slice(0, 8).find((l) => /NO\.?\s*[:.;]?\s*[0-9Oo]{8,}/i.test(l) || /KARTU\s*KELUARGA/i.test(l));
  const noKkFromHeader = noKkLine ? extract16DigitCandidates(noKkLine)[0] : '';
  const no_kk = noKkFromHeader || candidates[0] || '';

  const nama_kepala_keluarga = extractLabeledLine(lines, /NAMA\s*KEPALA\s*KELUARGA\s*[:.;-]?\s*(.+)$/i);
  const alamat = extractLabeledLine(lines, /^ALAMAT\s*[:.;-]?\s*(.+)$/i);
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
  const memberNiks = candidates.filter((c) => c !== no_kk);
  memberNiks.forEach((nik, idx) => {
    const lineWithNik = lines.find((l) => fixNumericOcrNoise(l).includes(nik)) || '';
    const beforeNik = cleanFieldValue(
      (lineWithNik.split(/\d{6,}/)[0] || '').replace(/^\d+\s*[.)]?\s*/, '')
    );
    const derived = deriveFromNik(nik);
    const upperLine = upperText(lineWithNik);
    let jenis_kelamin = derived.jenis_kelamin;
    if (upperLine.includes('LAKI-LAKI') || upperLine.includes('LAKI LAKI')) {
      jenis_kelamin = 'LAKI-LAKI';
    } else if (upperLine.includes('PEREMPUAN')) {
      jenis_kelamin = 'PEREMPUAN';
    }

    const dateMatch = lineWithNik.match(/(\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/);
    const tanggal_lahir = dateMatch ? normalizeDate(dateMatch[1]) : derived.tanggal_lahir;

    let hubungan_keluarga = '';
    if (upperLine.includes('KEPALA KELUARGA')) hubungan_keluarga = 'KEPALA KELUARGA';
    else if (upperLine.includes('ISTRI')) hubungan_keluarga = 'ISTRI';
    else if (upperLine.includes('ANAK')) hubungan_keluarga = 'ANAK';
    else if (upperLine.includes('FAMILI')) hubungan_keluarga = 'FAMILI LAIN';
    else if (upperLine.includes('ORANG TUA')) hubungan_keluarga = 'ORANG TUA';

    anggota.push({
      no_urut: idx + 1,
      nik,
      nama_lengkap: beforeNik || `ANGGOTA ${idx + 1}`,
      jenis_kelamin,
      tempat_lahir: '',
      tanggal_lahir,
      agama: '',
      pendidikan: '',
      jenis_pekerjaan: '',
      status_perkawinan: '',
      hubungan_keluarga,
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
    onProgress?.('Memproses foto KTP dengan Pure OCR...');
    const processedKtp = await preprocessImageForOcr(ktpDataUrl);
    const res = await Tesseract.recognize(processedKtp, 'ind+eng');
    ktp = parseIndonesianKtpText(res.data.text || '');
  }

  if (kkDataUrl) {
    onProgress?.('Memproses foto KK dengan Pure OCR...');
    const processedKk = await preprocessImageForOcr(kkDataUrl);
    const res = await Tesseract.recognize(processedKk, 'ind+eng');
    const parsedKk = parseIndonesianKkText(res.data.text || '');
    kk = parsedKk.kk;
    anggota_keluarga = parsedKk.anggota;
  }

  const cross_check = crossCheckKtpWithKk(ktp.nik, ktp.nama_lengkap, anggota_keluarga);

  return {
    ok: true,
    source: 'pure-ocr-tesseract',
    ktp,
    kk,
    anggota_keluarga,
    cross_check,
    notes: 'Hasil Pure OCR (Tesseract) — silakan periksa kembali kesesuaian NIK, Nama, dan anggota KK.',
  };
}
