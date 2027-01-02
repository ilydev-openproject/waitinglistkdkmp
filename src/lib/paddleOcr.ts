import { crossCheckKtpWithKk, digitsOnly, isValid16Digit } from './validators';
import { parseIndonesianKkText, parseIndonesianKtpText } from './localOcrFallback';
import type { KkFields, KkMember, KtpFields, OcrExtractionResponse } from './types';

/**
 * Browser OCR with PP-OCRv6 (PaddleOCR ONNX models) through onnxruntime-web.
 * No generative AI and no server API key: models run fully in the browser.
 */

const MODEL_BASE = '/ocr';
const DET_MODEL = 'PP-OCRv6_small_det';
const REC_MODEL = 'PP-OCRv6_small_rec';

interface PaddleItem {
  text: string;
  score?: number;
  poly?: number[][];
}

interface PaddleOcrInstance {
  predict: (
    image: Blob | File | HTMLCanvasElement,
    params?: Record<string, unknown>
  ) => Promise<Array<{ items: PaddleItem[] }>>;
}

let ocrPromise: Promise<PaddleOcrInstance> | null = null;

async function getOcr(): Promise<PaddleOcrInstance> {
  if (typeof window === 'undefined') {
    throw new Error('PP-OCR hanya berjalan di browser.');
  }
  if (!ocrPromise) {
    ocrPromise = (async () => {
      const { PaddleOCR } = await import('@paddleocr/paddleocr-js');
      const ocr = await PaddleOCR.create({
        textDetectionModelName: DET_MODEL,
        textDetectionModelAsset: { url: `${MODEL_BASE}/${DET_MODEL}_onnx_infer.tar` },
        textRecognitionModelName: REC_MODEL,
        textRecognitionModelAsset: { url: `${MODEL_BASE}/${REC_MODEL}_onnx_infer.tar` },
        ortOptions: {
          backend: 'wasm',
          wasmPaths: `${MODEL_BASE}/ort/`,
          numThreads: 1,
          simd: true,
        },
      });
      return ocr as unknown as PaddleOcrInstance;
    })().catch((err) => {
      ocrPromise = null;
      throw err;
    });
  }
  return ocrPromise;
}

/** Rebuild readable lines from OCR boxes (group by vertical position, then sort left to right). */
export function itemsToText(items: PaddleItem[]): string {
  const lines: Array<{
    mid: number;
    height: number;
    parts: Array<{ x: number; text: string }>;
  }> = [];

  for (const item of items) {
    const text = String(item.text || '').trim();
    if (!text) continue;
    const poly = Array.isArray(item.poly) ? item.poly : [];
    const xs = poly.map((p) => Number(p[0]) || 0);
    const ys = poly.map((p) => Number(p[1]) || 0);
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxY = ys.length ? Math.max(...ys) : 0;
    const minY = ys.length ? Math.min(...ys) : 0;
    const mid = (minY + maxY) / 2;
    const height = Math.max(8, maxY - minY);

    let line = lines.find(
      (l) => Math.abs(l.mid - mid) <= Math.max(l.height, height) * 0.6
    );
    if (!line) {
      line = { mid, height, parts: [] };
      lines.push(line);
    } else {
      line.mid = (line.mid * line.parts.length + mid) / (line.parts.length + 1);
    }
    line.parts.push({ x: minX, text });
  }

  return lines
    .sort((a, b) => a.mid - b.mid)
    .map((l) =>
      l.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.text)
        .join(' ')
    )
    .join('\n');
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

async function recognizeToText(
  ocr: PaddleOcrInstance,
  dataUrl: string
): Promise<string> {
  const blob = await dataUrlToBlob(dataUrl);
  const results = await ocr.predict(blob, {
    textDetLimitSideLen: 1280,
    textDetLimitType: 'max',
    textDetBoxThresh: 0.5,
    textDetUnclipRatio: 1.6,
  });
  const items = results?.[0]?.items || [];
  return itemsToText(items);
}

export interface KtpScanResult {
  ktp: KtpFields;
  ready: boolean;
}

export interface KkScanResult {
  kk: KkFields;
  anggota: KkMember[];
  ready: boolean;
}

/** Scan a single KTP frame. `ready` is true when NIK and name are readable. */
export async function scanKtpImage(dataUrl: string): Promise<KtpScanResult> {
  const ocr = await getOcr();
  const text = await recognizeToText(ocr, dataUrl);
  const ktp = parseIndonesianKtpText(text);
  const ready =
    isValid16Digit(digitsOnly(ktp.nik)) && ktp.nama_lengkap.trim().length >= 3;
  return { ktp, ready };
}

/** Scan a single KK frame. `ready` is true when No. KK or the family list is readable. */
export async function scanKkImage(dataUrl: string): Promise<KkScanResult> {
  const ocr = await getOcr();
  const text = await recognizeToText(ocr, dataUrl);
  const parsed = parseIndonesianKkText(text);
  const ready =
    isValid16Digit(digitsOnly(parsed.kk.no_kk)) ||
    (parsed.kk.nama_kepala_keluarga.trim().length >= 3 && parsed.anggota.length > 0);
  return { kk: parsed.kk, anggota: parsed.anggota, ready };
}

export async function runPaddleOcr(
  ktpDataUrl: string | null,
  kkDataUrl: string | null,
  onProgress?: (msg: string) => void
): Promise<OcrExtractionResponse> {
  onProgress?.('Menyiapkan mesin OCR PP-OCRv6...');
  const ocr = await getOcr();

  const ktpText = ktpDataUrl
    ? await (async () => {
        onProgress?.('Membaca teks KTP...');
        return recognizeToText(ocr, ktpDataUrl);
      })()
    : '';

  const kkText = kkDataUrl
    ? await (async () => {
        onProgress?.('Membaca teks Kartu Keluarga...');
        return recognizeToText(ocr, kkDataUrl);
      })()
    : '';

  const ktp = parseIndonesianKtpText(ktpText);
  const parsedKk = parseIndonesianKkText(kkText);

  const ktpFilled =
    ktp.desa_kelurahan || ktp.kecamatan || ktp.alamat
      ? ktp
      : {
          ...ktp,
          alamat: ktp.alamat || parsedKk.kk.alamat,
          rt: ktp.rt || parsedKk.kk.rt,
          rw: ktp.rw || parsedKk.kk.rw,
          desa_kelurahan: ktp.desa_kelurahan || parsedKk.kk.desa_kelurahan,
          kecamatan: ktp.kecamatan || parsedKk.kk.kecamatan,
          kabupaten_kota: ktp.kabupaten_kota || parsedKk.kk.kabupaten_kota,
          provinsi: ktp.provinsi || parsedKk.kk.provinsi,
        };

  const cross_check = crossCheckKtpWithKk(
    ktpFilled.nik,
    ktpFilled.nama_lengkap,
    parsedKk.anggota
  );

  return {
    ok: true,
    source: 'ppocrv6-local',
    ktp: ktpFilled,
    kk: parsedKk.kk,
    anggota_keluarga: parsedKk.anggota,
    cross_check,
    notes:
      'Hasil OCR PP-OCRv6 (tanpa AI, diproses di HP). Periksa kembali NIK, Nama, dan anggota KK.',
  };
}
