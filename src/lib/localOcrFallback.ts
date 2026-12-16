import {
  crossCheckKtpWithKk,
  digitsOnly,
  normalizeDate,
  normalizeGender,
  normalizeRtRw,
  upperText,
} from './validators';
import type { KkFields, KkMember, KtpFields, OcrExtractionResponse } from './types';

interface TesseractWorkerLike {
  recognize: (image: string | HTMLCanvasElement) => Promise<{ data: { text: string } }>;
  setParameters?: (params: Record<string, string | number>) => Promise<unknown>;
  terminate?: () => Promise<unknown>;
}

declare global {
  interface Window {
    Tesseract?: {
      recognize: (
        image: string | HTMLCanvasElement,
        lang: string,
        opts?: Record<string, unknown>
      ) => Promise<{ data: { text: string } }>;
      createWorker?: (langs: string | string[]) => Promise<TesseractWorkerLike>;
    };
  }
}

let cachedWorkerPromise: Promise<TesseractWorkerLike> | null = null;
let workerQueue: Promise<unknown> = Promise.resolve();

function enqueueWorkerTask<T>(task: () => Promise<T>): Promise<T> {
  const run = workerQueue.then(task, task);
  workerQueue = run.catch(() => {});
  return run;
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

type OcrPassParams = {
  digitsOnly?: boolean;
  psm?: string;
};

async function getOcrRunner(): Promise<
  (image: string | HTMLCanvasElement, params?: OcrPassParams) => Promise<string>
> {
  const Tesseract = await ensureTesseractLoaded();
  if (typeof Tesseract.createWorker === 'function') {
    if (!cachedWorkerPromise) {
      cachedWorkerPromise = Tesseract.createWorker('ind+eng').catch((err) => {
        cachedWorkerPromise = null;
        throw err;
      });
    }
    try {
      const worker = await cachedWorkerPromise;
      return (img, params) =>
        enqueueWorkerTask(async () => {
          if (typeof worker.setParameters === 'function') {
            try {
              await worker.setParameters({
                tessedit_char_whitelist: params?.digitsOnly ? '0123456789' : '',
                tessedit_pageseg_mode: params?.psm || '6',
                preserve_interword_spaces: params?.digitsOnly ? '0' : '1',
              });
            } catch {
              // ignore unsupported parameter errors
            }
          }
          const res = await worker.recognize(img);
          return res?.data?.text || '';
        });
    } catch {
      cachedWorkerPromise = null;
    }
  }
  return (img) =>
    enqueueWorkerTask(async () => {
      const res = await Tesseract.recognize(img, 'ind+eng');
      return res?.data?.text || '';
    });
}

type PreprocessOptions = {
  threshold?: 'none' | 'adaptive';
  roi?: 'full' | 'ktp-text' | 'ktp-nik' | 'ktp-nik-wide' | 'kk-no';
  targetWidth?: number;
};

/**
 * Local adaptive integral-image thresholding handles shadows, flash glare,
 * and cyan-blue gradients on Indonesian e-KTPs far better than a global cutoff.
 */
function applyAdaptiveBoxThreshold(lums: Uint8Array, w: number, h: number, cBias = 13): Uint8Array {
  const stride = w + 1;
  const integral = new Float64Array(stride * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += lums[rowOff + x];
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  const out = new Uint8Array(w * h);
  const r = Math.max(10, Math.min(28, Math.round(Math.min(w, h) * 0.03)));

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    const r0 = y0 * stride;
    const r1 = (y1 + 1) * stride;
    const rowOff = y * w;

    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum = integral[r1 + x1 + 1] - integral[r0 + x1 + 1] - integral[r1 + x0] + integral[r0 + x0];
      const localMean = sum / area;
      out[rowOff + x] = lums[rowOff + x] < localMean - cBias ? 0 : 255;
    }
  }
  return out;
}

/**
 * Preprocess document image on an offscreen canvas (ROI crop, high-quality upscale,
 * grayscale contrast stretch, optional adaptive binary threshold).
 */
async function preprocessImageForOcr(
  input: string | HTMLCanvasElement,
  opts: PreprocessOptions = {}
): Promise<HTMLCanvasElement | string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return input;
  try {
    let srcCanvas: HTMLCanvasElement | null = null;
    let srcW = 0;
    let srcH = 0;

    if (typeof input === 'string') {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gagal memuat gambar OCR.'));
        el.src = input;
      });
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return input;

      const c = document.createElement('canvas');
      c.width = srcW;
      c.height = srcH;
      const cctx = c.getContext('2d');
      if (!cctx) return input;
      cctx.drawImage(img, 0, 0, srcW, srcH);
      srcCanvas = c;
    } else {
      srcCanvas = input;
      srcW = input.width;
      srcH = input.height;
      if (!srcW || !srcH) return input;
    }

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (opts.roi === 'ktp-text') {
      // Crop left 72% of e-KTP so the right-side photo, signature & stamp never pollute Nama/Desa
      sx = 0;
      sy = 0;
      sw = Math.round(srcW * 0.72);
      sh = srcH;
    } else if (opts.roi === 'ktp-nik') {
      sx = Math.round(srcW * 0.16);
      sy = Math.round(srcH * 0.13);
      sw = Math.round(srcW * 0.58);
      sh = Math.round(srcH * 0.19);
    } else if (opts.roi === 'ktp-nik-wide') {
      sx = Math.round(srcW * 0.12);
      sy = Math.round(srcH * 0.10);
      sw = Math.round(srcW * 0.66);
      sh = Math.round(srcH * 0.28);
    } else if (opts.roi === 'kk-no') {
      sx = Math.round(srcW * 0.18);
      sy = Math.round(srcH * 0.05);
      sw = Math.round(srcW * 0.64);
      sh = Math.round(srcH * 0.22);
    }

    const desiredLongest = opts.targetWidth ?? (opts.roi && opts.roi !== 'full' ? 1400 : 1750);
    const longest = Math.max(sw, sh);
    let scale = 1;
    if (longest < desiredLongest) {
      scale = Math.min(3.2, desiredLongest / longest);
    } else if (longest > 2300) {
      scale = 2100 / longest;
    }

    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return input;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;
    const lums = new Uint8Array(w * h);

    // Weight red slightly higher on KTP cyan cards so dark text pops out from cyan gradient
    const contrast = opts.threshold === 'adaptive' ? 1.35 : 1.45;
    const intercept = 128 * (1 - contrast);

    for (let i = 0, p = 0; i < px.length; i += 4, p++) {
      const lum = 0.36 * px[i] + 0.52 * px[i + 1] + 0.12 * px[i + 2];
      lums[p] = Math.max(0, Math.min(255, Math.round(lum * contrast + intercept)));
    }

    const outLums =
      opts.threshold === 'adaptive' ? applyAdaptiveBoxThreshold(lums, w, h, 14) : lums;

    for (let i = 0, p = 0; i < px.length; i += 4, p++) {
      const v = outLums[p];
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  } catch {
    return input;
  }
}

function fixNumericOcrNoise(raw: string): string {
  return raw
    .replace(/[OoQDU]/g, '0')
    .replace(/[Il|!i]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ee]/g, '3')
    .replace(/[Aa]/g, '4')
    .replace(/[Ss$]/g, '5')
    .replace(/[Ggb]/g, '6')
    .replace(/[Tt]/g, '7')
    .replace(/[B]/g, '8')
    .replace(/\D+/g, '');
}

export function isValidIndonesianNik(nik: string): boolean {
  if (!/^\d{16}$/.test(nik)) return false;
  if (nik.endsWith('0000')) return false;
  const prov = parseInt(nik.slice(0, 2), 10);
  if (prov < 11 || prov > 94) return false;
  let dd = parseInt(nik.slice(6, 8), 10);
  const mm = parseInt(nik.slice(8, 10), 10);
  if (dd > 40) dd -= 40;
  return dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
}

function score16DigitCandidate(
  digits: string,
  realDigitCount: number,
  fromLabeledLine: boolean
): number {
  let score = 0;
  const prov = parseInt(digits.slice(0, 2), 10);
  if (prov >= 11 && prov <= 94) score += 3;
  if (isValidIndonesianNik(digits)) score += 5;
  if (fromLabeledLine) score += 2;
  if (realDigitCount >= 14) score += 3;
  else if (realDigitCount >= 11) score += 1;
  return score;
}

function extract16DigitCandidates(text: string, allowPureDigitLines = false): string[] {
  const scored: { digits: string; score: number }[] = [];
  const seen = new Set<string>();

  const pushCandidate = (digits: string, rawToken: string, fromLabeledLine: boolean) => {
    const realDigits = (rawToken.match(/\d/g) || []).length;
    if (!allowPureDigitLines && realDigits < 10) return;

    const consider = (sub: string) => {
      if (sub.length !== 16 || seen.has(sub)) return;
      seen.add(sub);
      scored.push({
        digits: sub,
        score: score16DigitCandidate(sub, realDigits, fromLabeledLine),
      });
    };

    if (digits.length === 16) {
      consider(digits);
    } else if (digits.length > 16 && digits.length <= 24) {
      for (let i = 0; i <= digits.length - 16; i++) {
        const sub = digits.slice(i, i + 16);
        const prov = parseInt(sub.slice(0, 2), 10);
        if (prov >= 11 && prov <= 94) {
          consider(sub);
        }
      }
      if (scored.length === 0) {
        consider(digits.slice(0, 16));
      }
    }
  };

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const hasNikLabel = /(?:N[I1L]K|MK|NO\.?)\b/i.test(line);
    const cleanLine = line.replace(/^\s*(?:N[I1L]K|MK|NO\.?)\s*[:.;=\-]?\s*/i, '');

    // Strict digit-first runs (e.g. "3318 0147 0394 0004")
    const numericRuns = cleanLine.match(/\d[\d\s.\-]{12,26}\d/g) || [];
    for (const m of numericRuns) {
      pushCandidate(digitsOnly(m), m, hasNikLabel);
    }

    // Noisy digit runs containing mostly digits + common OCR lookalikes
    const noisyRuns = cleanLine.match(/[0-9][0-9OoQDUl|!iZzEeAaSs$GgbTtB\s.,\-]{12,28}/g) || [];
    for (const m of noisyRuns) {
      pushCandidate(fixNumericOcrNoise(m), m, hasNikLabel);
    }

    if (hasNikLabel || allowPureDigitLines) {
      pushCandidate(fixNumericOcrNoise(cleanLine), cleanLine, hasNikLabel);
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.digits);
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
      .replace(/^[:.;=\-|\s]+/, '')
      .replace(/[|_=~]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function stripRightSideSignatureNoise(val: string): string {
  return val
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b.*$/, '')
    .replace(/\s+(?:GOL\.?\s*DARAH|SEUMUR\s*HIDUP)\b.*$/, '')
    .trim();
}

function extractLabeledLine(lines: string[], regex: RegExp): string {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(regex);
    if (m && m[1]) {
      const cleaned = cleanFieldValue(m[1]);
      if (cleaned) return cleaned;
    }
    // Handle case where label is alone at end of line and value wraps onto next line
    const labelOnly = lines[i].match(new RegExp(regex.source.replace(/\s*\(\.\+\)\$$/, ''), 'i'));
    if (labelOnly && lines[i + 1] && !/:/.test(lines[i + 1])) {
      const nextCleaned = cleanFieldValue(lines[i + 1]);
      if (nextCleaned && nextCleaned.length >= 2) return nextCleaned;
    }
  }
  return '';
}

function normalizeReligionOcr(val: string): string {
  const u = upperText(stripRightSideSignatureNoise(val));
  if (/1SLAM|ISLAM|ISLAN/.test(u)) return 'ISLAM';
  if (/KR[1I]STEN/.test(u)) return 'KRISTEN';
  if (/KAT[O0]L[1I]K/.test(u)) return 'KATOLIK';
  if (/H[1I]NDU/.test(u)) return 'HINDU';
  if (/BUD+HA/.test(u)) return 'BUDDHA';
  if (/K[O0]NGHUCU/.test(u)) return 'KONGHUCU';
  return u;
}

function normalizeMaritalOcr(val: string): string {
  const u = upperText(stripRightSideSignatureNoise(val));
  if (/BELUM\s*KAW[1I]N/.test(u)) return 'BELUM KAWIN';
  if (/CERA[1I]\s*H[1I]DUP/.test(u)) return 'CERAI HIDUP';
  if (/CERA[1I]\s*MAT[1I]/.test(u)) return 'CERAI MATI';
  if (/KAW[1I]N/.test(u)) return 'KAWIN';
  return u;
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
  for (const line of lines.slice(0, 9)) {
    const u = upperText(line);
    if (!provinsi && /PROV[I1L]NS[I1L]/i.test(u)) {
      provinsi = cleanFieldValue(u.replace(/^.*PROV[I1L]NS[I1L]\s*/, ''));
    } else if (!kabupaten_kota && /(?:KABUPATEN|KAB\.|KOTA)\s+[A-Z]/i.test(u)) {
      kabupaten_kota = cleanFieldValue(u.replace(/^.*?(?=(?:KABUPATEN|KAB\.|KOTA)\b)/i, ''));
    }
  }

  let nama_lengkap = extractLabeledLine(
    lines,
    /(?:NAMA|Narna|Hama|N4MA|Nema|Namo)\s*[:.;=\-]?\s*(.+)$/i
  );
  nama_lengkap = nama_lengkap.replace(/[^A-Z\s'.,-]/g, '').replace(/\s+/g, ' ').trim();

  const ttlRaw = extractLabeledLine(
    lines,
    /(?:TEMPAT|Tempa[tlb]|T[ea]mpat)?\s*[/\\|I]?\s*(?:TGL|Tg[1li])\.?\s*(?:LAHIR|Lah[il]r)\s*[:.;=\-]?\s*(.+)$/i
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

  const rawGender = extractLabeledLine(
    lines,
    /JEN[I1L]S\s*KELAM[I1L]N\s*[:.;=\-]?\s*(.+)$/i
  );
  let jenis_kelamin = normalizeGender(stripRightSideSignatureNoise(rawGender).replace(/1/g, 'I'));
  if (!jenis_kelamin) {
    const u = upperText(joined).replace(/LAK[I1][-\s]*LAK[I1]/g, 'LAKI-LAKI');
    if (u.includes('LAKI-LAKI')) jenis_kelamin = 'LAKI-LAKI';
    else if (u.includes('PEREMPUAN')) jenis_kelamin = 'PEREMPUAN';
    else if (nikDerived.jenis_kelamin) jenis_kelamin = nikDerived.jenis_kelamin;
  }

  const golMatch = joined.match(/GOL\.?\s*DARAH\s*[:.;=\-]?\s*(AB|A|B|O|-)/i);
  const golongan_darah = golMatch ? upperText(golMatch[1]) : '';

  const alamat = stripRightSideSignatureNoise(
    extractLabeledLine(lines, /A[L1I]AMAT\s*[:.;=\-]?\s*(.+)$/i)
  );
  const rtrwRaw = extractLabeledLine(lines, /RT\s*[/\\|I1]?\s*RW\s*[:.;=\-]?\s*(.+)$/i);
  let rt = '';
  let rw = '';
  if (rtrwRaw) {
    const cleanedSlash = rtrwRaw.replace(/\b(\d{2,3})[1Il|](\d{2,3})\b/, '$1/$2');
    const parts = cleanedSlash.split(/[/\\|\s-]+/).filter(Boolean);
    if (parts[0]) rt = normalizeRtRw(fixNumericOcrNoise(parts[0]) || parts[0]);
    if (parts[1]) rw = normalizeRtRw(fixNumericOcrNoise(parts[1]) || parts[1]);
  }
  if (!rt || !rw) {
    const inlineRtRw = joined.match(/\b([0-9Oo]{2,3})\s*[/\\|]\s*([0-9Oo]{2,3})\b/);
    if (inlineRtRw) {
      if (!rt) rt = normalizeRtRw(fixNumericOcrNoise(inlineRtRw[1]));
      if (!rw) rw = normalizeRtRw(fixNumericOcrNoise(inlineRtRw[2]));
    }
  }

  const dusunMatch = alamat.match(/(?:DSN|DUSUN|DK|DUKUH|KP)\.?\s+([A-Z0-9\s]+?)(?:,|$)/i);
  const dusun = dusunMatch ? upperText(dusunMatch[1]) : '';

  const desa_kelurahan = stripRightSideSignatureNoise(
    extractLabeledLine(
      lines,
      /(?:KE[L1V](?:URAHAN)?\s*[/\\|.]?\s*DESA|DESA\s*[:.;=\-])\s*[:.;=\-]?\s*(.+)$/i
    )
  );
  const kecamatan = stripRightSideSignatureNoise(
    extractLabeledLine(lines, /KEC(?:AMAT[AO]N)?\.?\s*[:.;=\-]?\s*(.+)$/i)
  );
  const agama = normalizeReligionOcr(
    extractLabeledLine(lines, /AGAM[AO]\s*[:.;=\-]?\s*(.+)$/i)
  );
  const status_perkawinan = normalizeMaritalOcr(
    extractLabeledLine(lines, /STATUS\s*PERKAW[I1L]NAN\s*[:.;=\-]?\s*(.+)$/i)
  );
  const pekerjaan = stripRightSideSignatureNoise(
    extractLabeledLine(lines, /PEKERJ[A4][AO]N\s*[:.;=\-]?\s*(.+)$/i)
  );
  const kewarganegaraan =
    stripRightSideSignatureNoise(
      extractLabeledLine(lines, /KEWARGANEGARA[AO]N\s*[:.;=\-]?\s*(.+)$/i)
    ) || 'WNI';
  const berlaku_hingga =
    stripRightSideSignatureNoise(
      extractLabeledLine(lines, /BERLAKU\s*H[I1L]NGGA\s*[:.;=\-]?\s*(.+)$/i)
    ) || 'SEUMUR HIDUP';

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

  const noKkLine = lines
    .slice(0, 10)
    .find((l) => /NO\.?\s*[:.;]?\s*[0-9Oo]{8,}/i.test(l) || /KARTU\s*KELUARGA/i.test(l));
  const noKkFromHeader = noKkLine ? extract16DigitCandidates(noKkLine)[0] : '';
  const no_kk = noKkFromHeader || candidates[0] || '';

  const nama_kepala_keluarga = extractLabeledLine(
    lines,
    /NAMA\s*KEPALA\s*KELUARGA\s*[:.;-]?\s*(.+)$/i
  );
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

function mergeKtpPasses(primary: KtpFields, secondary: KtpFields): KtpFields {
  const bestNik = isValidIndonesianNik(primary.nik)
    ? primary.nik
    : isValidIndonesianNik(secondary.nik)
      ? secondary.nik
      : primary.nik.length === 16
        ? primary.nik
        : secondary.nik;

  const pick = (a: string, b: string) =>
    a && a.trim().length >= 2 ? a : b && b.trim().length >= 2 ? b : a || b;

  return {
    nik: bestNik,
    nama_lengkap:
      secondary.nama_lengkap.length > primary.nama_lengkap.length && primary.nama_lengkap.length < 3
        ? secondary.nama_lengkap
        : pick(primary.nama_lengkap, secondary.nama_lengkap),
    tempat_lahir: pick(primary.tempat_lahir, secondary.tempat_lahir),
    tanggal_lahir: primary.tanggal_lahir || secondary.tanggal_lahir,
    jenis_kelamin: primary.jenis_kelamin || secondary.jenis_kelamin,
    golongan_darah: primary.golongan_darah || secondary.golongan_darah,
    alamat: pick(primary.alamat, secondary.alamat),
    rt: primary.rt || secondary.rt,
    rw: primary.rw || secondary.rw,
    dusun: pick(primary.dusun, secondary.dusun),
    desa_kelurahan: pick(primary.desa_kelurahan, secondary.desa_kelurahan),
    kecamatan: pick(primary.kecamatan, secondary.kecamatan),
    kabupaten_kota: pick(primary.kabupaten_kota, secondary.kabupaten_kota),
    provinsi: pick(primary.provinsi, secondary.provinsi),
    agama: primary.agama || secondary.agama,
    status_perkawinan: primary.status_perkawinan || secondary.status_perkawinan,
    pekerjaan: primary.pekerjaan || secondary.pekerjaan,
    kewarganegaraan: primary.kewarganegaraan || secondary.kewarganegaraan || 'WNI',
    berlaku_hingga: primary.berlaku_hingga || secondary.berlaku_hingga || 'SEUMUR HIDUP',
  };
}

function mergeKkPasses(
  primary: { kk: KkFields; anggota: KkMember[] },
  secondary: { kk: KkFields; anggota: KkMember[] }
): { kk: KkFields; anggota: KkMember[] } {
  const no_kk = isValidIndonesianNik(primary.kk.no_kk)
    ? primary.kk.no_kk
    : isValidIndonesianNik(secondary.kk.no_kk)
      ? secondary.kk.no_kk
      : primary.kk.no_kk || secondary.kk.no_kk;

  const pick = (a: string, b: string) => (a && a.trim() ? a : b);
  return {
    kk: {
      no_kk,
      nama_kepala_keluarga: pick(primary.kk.nama_kepala_keluarga, secondary.kk.nama_kepala_keluarga),
      hubungan_pendaftar_kk: pick(primary.kk.hubungan_pendaftar_kk, secondary.kk.hubungan_pendaftar_kk),
      alamat: pick(primary.kk.alamat, secondary.kk.alamat),
      rt: primary.kk.rt || secondary.kk.rt,
      rw: primary.kk.rw || secondary.kk.rw,
      dusun: pick(primary.kk.dusun, secondary.kk.dusun),
      desa_kelurahan: pick(primary.kk.desa_kelurahan, secondary.kk.desa_kelurahan),
      kecamatan: pick(primary.kk.kecamatan, secondary.kk.kecamatan),
      kabupaten_kota: pick(primary.kk.kabupaten_kota, secondary.kk.kabupaten_kota),
      provinsi: pick(primary.kk.provinsi, secondary.kk.provinsi),
      kode_pos: primary.kk.kode_pos || secondary.kk.kode_pos,
    },
    anggota:
      secondary.anggota.length > primary.anggota.length ? secondary.anggota : primary.anggota,
  };
}

/**
 * Run Pure OCR on a DataURL or cropped Canvas.
 * `fastMode: true` skips extra fallback passes for quick live-camera previews.
 */
export async function runPureOcrOnInput(
  ktpInput: string | HTMLCanvasElement | null,
  kkInput: string | HTMLCanvasElement | null,
  onProgress?: (msg: string) => void,
  opts?: { fastMode?: boolean }
): Promise<OcrExtractionResponse> {
  const runOcr = await getOcrRunner();
  const fastMode = Boolean(opts?.fastMode);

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

  if (ktpInput) {
    onProgress?.('Membaca teks KTP dengan Pure OCR...');
    const grayKtp = await preprocessImageForOcr(ktpInput, {
      threshold: 'none',
      roi: 'ktp-text',
      targetWidth: fastMode ? 1200 : 1750,
    });
    const fullText = await runOcr(grayKtp, { psm: '6' });
    ktp = parseIndonesianKtpText(fullText);

    // Always verify NIK with dedicated digit-whitelisted adaptive pass (unless fast preview already got valid NIK)
    if (!fastMode || !isValidIndonesianNik(ktp.nik)) {
      onProgress?.('Memperjelas angka NIK KTP...');
      const nikBand = await preprocessImageForOcr(ktpInput, {
        threshold: 'adaptive',
        roi: 'ktp-nik',
        targetWidth: 1400,
      });
      const nikText = await runOcr(nikBand, { digitsOnly: true, psm: '6' });
      const bandCandidates = extract16DigitCandidates(nikText, true);

      let chosenNik = bandCandidates[0] || '';
      if (!isValidIndonesianNik(chosenNik) && !fastMode) {
        const nikWide = await preprocessImageForOcr(ktpInput, {
          threshold: 'adaptive',
          roi: 'ktp-nik-wide',
          targetWidth: 1600,
        });
        const wideText = await runOcr(nikWide, { digitsOnly: true, psm: '6' });
        const wideCandidates = extract16DigitCandidates(wideText, true);
        if (wideCandidates[0] && (isValidIndonesianNik(wideCandidates[0]) || !chosenNik)) {
          chosenNik = wideCandidates[0];
        }
      }

      if (chosenNik && (isValidIndonesianNik(chosenNik) || !isValidIndonesianNik(ktp.nik))) {
        ktp.nik = chosenNik;
        const derived = deriveFromNik(ktp.nik);
        if (!ktp.tanggal_lahir && derived.tanggal_lahir) ktp.tanggal_lahir = derived.tanggal_lahir;
        if (!ktp.jenis_kelamin && derived.jenis_kelamin) ktp.jenis_kelamin = derived.jenis_kelamin;
      }
    }

    // If key fields are still sparse on full capture, run adaptive binary left-card pass and merge
    if (
      !fastMode &&
      (!ktp.nama_lengkap || !ktp.alamat || !ktp.desa_kelurahan || !isValidIndonesianNik(ktp.nik))
    ) {
      onProgress?.('Menajamkan pembacaan detail KTP...');
      const binKtp = await preprocessImageForOcr(ktpInput, {
        threshold: 'adaptive',
        roi: 'ktp-text',
        targetWidth: 1850,
      });
      const binText = await runOcr(binKtp, { psm: '6' });
      const parsedBin = parseIndonesianKtpText(binText);
      ktp = mergeKtpPasses(ktp, parsedBin);
      if (ktp.nik.length === 16) {
        const derived = deriveFromNik(ktp.nik);
        if (!ktp.tanggal_lahir && derived.tanggal_lahir) ktp.tanggal_lahir = derived.tanggal_lahir;
        if (!ktp.jenis_kelamin && derived.jenis_kelamin) ktp.jenis_kelamin = derived.jenis_kelamin;
      }
    }
  }

  if (kkInput) {
    onProgress?.('Membaca teks KK dengan Pure OCR...');
    const grayKk = await preprocessImageForOcr(kkInput, {
      threshold: 'none',
      roi: 'full',
      targetWidth: fastMode ? 1400 : 1950,
    });
    const fullText = await runOcr(grayKk, { psm: '6' });
    let parsedKk = parseIndonesianKkText(fullText);

    if (!isValidIndonesianNik(parsedKk.kk.no_kk)) {
      onProgress?.('Memperjelas No. KK...');
      const noKkBand = await preprocessImageForOcr(kkInput, {
        threshold: 'adaptive',
        roi: 'kk-no',
        targetWidth: 1500,
      });
      const noText = await runOcr(noKkBand, { digitsOnly: true, psm: '6' });
      const noCandidates = extract16DigitCandidates(noText, true);
      if (noCandidates[0]) {
        parsedKk.kk.no_kk = noCandidates[0];
      }
    }

    if (!fastMode && (!parsedKk.kk.no_kk || parsedKk.anggota.length === 0)) {
      onProgress?.('Menajamkan tabel anggota KK...');
      const binKk = await preprocessImageForOcr(kkInput, {
        threshold: 'adaptive',
        roi: 'full',
        targetWidth: 2050,
      });
      const binText = await runOcr(binKk, { psm: '6' });
      parsedKk = mergeKkPasses(parsedKk, parseIndonesianKkText(binText));
    }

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

export async function runLocalOcrFallback(
  ktpDataUrl: string | null,
  kkDataUrl: string | null,
  onProgress?: (msg: string) => void
): Promise<OcrExtractionResponse> {
  return runPureOcrOnInput(ktpDataUrl, kkDataUrl, onProgress, { fastMode: false });
}
