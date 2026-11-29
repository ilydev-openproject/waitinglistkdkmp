import { requireResolvedVillage } from '@/villages';
import {
  cleanText,
  crossCheckKtpWithKk,
  digitsOnly,
  normalizeDate,
  normalizeGender,
  normalizeRtRw,
  upperText,
} from './validators';
import type { KkFields, KkMember, KtpFields, OcrExtractionResponse } from './types';

interface ImageInput {
  mimeType: string;
  base64Data: string;
}

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

function toIndonesianError(err: unknown, fallback = 'Gagal membaca foto dengan AI.'): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted') || lower.includes('abort')) {
    return 'Waktu pembacaan AI habis (koneksi atau server sedang lambat). Silakan coba lagi atau klik Pakai OCR Lokal.';
  }
  if (lower.includes('fetch failed') || lower.includes('network') || lower.includes('enotfound') || lower.includes('econn')) {
    return 'Gagal terhubung ke server AI. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (lower.includes('unexpected token') || lower.includes('json')) {
    return 'Format balasan server AI tidak lengkap. Silakan coba ulangi scan atau pakai OCR Lokal.';
  }
  if (lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('429')) {
    return 'Kuota permintaan AI sedang padat sementara. Tunggu beberapa detik lalu coba lagi, atau pakai OCR Lokal.';
  }
  if (lower.includes('high demand') || lower.includes('unavailable') || lower.includes('503')) {
    return 'Server model AI sedang sibuk sementara. Silakan coba lagi dalam beberapa detik.';
  }
  if (lower.includes('api key')) {
    return 'API Key Gemini tidak valid atau belum diatur dengan benar.';
  }

  return raw.trim() || fallback;
}

function buildPrompt(hasKtp: boolean, hasKk: boolean): string {
  if (hasKtp && !hasKk) {
    return `Ekstrak data e-KTP Indonesia dari foto ini ke JSON.
Aturan:
- Jangan mengarang data. Jika tidak terbaca, isi "".
- NIK harus 16 digit angka murni tanpa spasi/strip (periksa 0/O, 1/I/l, 8/B, 5/S).
- Baca baris teratas untuk provinsi dan kabupaten_kota.
- Pisahkan RT/RW menjadi 3 digit ("001", "002"). Jika alamat menyebut Dusun/Dukuh/Kp, isi juga field dusun.
- Format tanggal_lahir: DD-MM-YYYY atau YYYY-MM-DD.
Kembalikan HANYA JSON sesuai schema.`;
  }

  if (!hasKtp && hasKk) {
    return `Ekstrak data Kartu Keluarga (KK) Indonesia dari foto ini ke JSON.
Aturan:
- Jangan mengarang data. Jika tidak terbaca, isi "".
- no_kk dan NIK tiap anggota wajib 16 digit angka murni tanpa spasi/strip.
- KK punya TABEL ATAS (No, Nama, NIK, JK, Tempat/Tgl Lahir, Agama, Pendidikan, Pekerjaan) dan TABEL BAWAH (No, Status Kawin, Hubungan Keluarga, Kewarganegaraan, Nama Ayah, Nama Ibu). Gabungkan baris nomor ke-k tabel atas dan bawah dengan akurat!
- Format tanggal_lahir: DD-MM-YYYY atau YYYY-MM-DD.
Kembalikan HANYA JSON sesuai schema.`;
  }

  return `Ekstrak data e-KTP dan Kartu Keluarga (KK) Indonesia dari foto ini ke JSON.
- Jangan mengarang data yang tidak terlihat.
- NIK dan No. KK wajib 16 digit angka murni.
- Gabungkan baris nomor ke-k tabel atas dan tabel bawah KK secara akurat untuk anggota_keluarga.
Kembalikan HANYA JSON sesuai schema.`;
}

const KTP_SCHEMA_OBJECT = {
  type: 'OBJECT',
  properties: {
    nik: { type: 'STRING' },
    nama_lengkap: { type: 'STRING' },
    tempat_lahir: { type: 'STRING' },
    tanggal_lahir: { type: 'STRING' },
    jenis_kelamin: { type: 'STRING' },
    golongan_darah: { type: 'STRING' },
    alamat: { type: 'STRING' },
    rt: { type: 'STRING' },
    rw: { type: 'STRING' },
    dusun: { type: 'STRING' },
    desa_kelurahan: { type: 'STRING' },
    kecamatan: { type: 'STRING' },
    kabupaten_kota: { type: 'STRING' },
    provinsi: { type: 'STRING' },
    agama: { type: 'STRING' },
    status_perkawinan: { type: 'STRING' },
    pekerjaan: { type: 'STRING' },
    kewarganegaraan: { type: 'STRING' },
    berlaku_hingga: { type: 'STRING' },
  },
};

const KK_SCHEMA_OBJECT = {
  type: 'OBJECT',
  properties: {
    no_kk: { type: 'STRING' },
    nama_kepala_keluarga: { type: 'STRING' },
    hubungan_pendaftar_kk: { type: 'STRING' },
    alamat: { type: 'STRING' },
    rt: { type: 'STRING' },
    rw: { type: 'STRING' },
    dusun: { type: 'STRING' },
    desa_kelurahan: { type: 'STRING' },
    kecamatan: { type: 'STRING' },
    kabupaten_kota: { type: 'STRING' },
    provinsi: { type: 'STRING' },
    kode_pos: { type: 'STRING' },
  },
};

const MEMBERS_SCHEMA_ARRAY = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      no_urut: { type: 'INTEGER' },
      nama_lengkap: { type: 'STRING' },
      nik: { type: 'STRING' },
      jenis_kelamin: { type: 'STRING' },
      tempat_lahir: { type: 'STRING' },
      tanggal_lahir: { type: 'STRING' },
      agama: { type: 'STRING' },
      pendidikan: { type: 'STRING' },
      jenis_pekerjaan: { type: 'STRING' },
      status_perkawinan: { type: 'STRING' },
      hubungan_keluarga: { type: 'STRING' },
      kewarganegaraan: { type: 'STRING' },
      nama_ayah: { type: 'STRING' },
      nama_ibu: { type: 'STRING' },
    },
  },
};

function getSchemaForDocs(hasKtp: boolean, hasKk: boolean) {
  if (hasKtp && !hasKk) {
    return {
      type: 'OBJECT',
      properties: {
        ktp: KTP_SCHEMA_OBJECT,
        catatan_pembacaan: { type: 'STRING' },
      },
      required: ['ktp'],
    };
  }
  if (!hasKtp && hasKk) {
    return {
      type: 'OBJECT',
      properties: {
        kk: KK_SCHEMA_OBJECT,
        anggota_keluarga: MEMBERS_SCHEMA_ARRAY,
        catatan_pembacaan: { type: 'STRING' },
      },
      required: ['kk', 'anggota_keluarga'],
    };
  }
  return {
    type: 'OBJECT',
    properties: {
      ktp: KTP_SCHEMA_OBJECT,
      kk: KK_SCHEMA_OBJECT,
      anggota_keluarga: MEMBERS_SCHEMA_ARRAY,
      catatan_pembacaan: { type: 'STRING' },
    },
    required: ['ktp', 'kk', 'anggota_keluarga'],
  };
}

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1] : trimmed;
}

function buildPayloadForModel(
  model: string,
  parts: Array<Record<string, unknown>>,
  schema: Record<string, unknown>,
  includeThinkingMinimal: boolean,
  includeSchema: boolean
): Record<string, unknown> {
  const generationConfig: Record<string, unknown> = {
    temperature: 0.1,
    responseMimeType: 'application/json',
  };

  if (includeSchema) {
    generationConfig.responseSchema = schema;
  }

  // gemini-3-flash-preview thinks heavily by default unless thinkingLevel is minimal (~2x faster)
  if (includeThinkingMinimal && model.includes('gemini-3-flash') && !model.includes('lite')) {
    generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
  }

  return {
    contents: [{ parts }],
    generationConfig,
  };
}

async function callModel(
  model: string,
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  schema: Record<string, unknown>,
  timeoutMs: number
): Promise<{ res: Response; usedModel: string }> {
  const endpoint = `${GEMINI_ENDPOINT_BASE}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let includeThinking = true;
  let includeSchema = true;

  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildPayloadForModel(model, parts, schema, includeThinking, includeSchema)),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status === 400) {
    const errText = (await res.clone().text()).toLowerCase();
    if (errText.includes('thinking') || errText.includes('schema')) {
      if (errText.includes('thinking')) includeThinking = false;
      if (errText.includes('schema')) includeSchema = false;

      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayloadForModel(model, parts, schema, includeThinking, includeSchema)),
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
  }

  return { res, usedModel: model };
}

export async function extractKtpAndKkWithGemini(
  ktpImage: ImageInput | null,
  kkImage: ImageInput | null,
  villageSlug?: string
): Promise<OcrExtractionResponse> {
  const village = await requireResolvedVillage(villageSlug);
  const apiKey = village.geminiApiKey;
  const configuredModel = village.geminiModel;

  if (!apiKey) {
    throw new Error(
      `Gemini API Key belum diatur untuk ${village.kopdesName}. Isi di tab Koneksi atau ${village.envKeys.gemini}.`
    );
  }
  if (!ktpImage && !kkImage) {
    throw new Error('Unggah minimal satu foto (KTP atau KK) untuk dibaca.');
  }

  const hasKtp = Boolean(ktpImage);
  const hasKk = Boolean(kkImage);

  // gemini-3-flash-preview with thinkingLevel=minimal consistently completes KTP/KK in ~2.5-4s
  const defaultOrder = [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ];

  const candidateModels = Array.from(
    new Set(
      configuredModel ? [configuredModel, ...defaultOrder] : defaultOrder
    )
  );

  const parts: Array<Record<string, unknown>> = [{ text: buildPrompt(hasKtp, hasKk) }];

  if (ktpImage) {
    parts.push({ text: 'DOKUMEN: FOTO KTP' });
    parts.push({
      inlineData: {
        mimeType: ktpImage.mimeType,
        data: ktpImage.base64Data,
      },
    });
  }

  if (kkImage) {
    parts.push({ text: 'DOKUMEN: FOTO KARTU KELUARGA (KK)' });
    parts.push({
      inlineData: {
        mimeType: kkImage.mimeType,
        data: kkImage.base64Data,
      },
    });
  }

  const schema = getSchemaForDocs(hasKtp, hasKk);
  let res: Response | null = null;
  let model = candidateModels[0];
  let lastErr: unknown = null;

  for (const candidate of candidateModels) {
    try {
      const attempt = await callModel(candidate, apiKey, parts, schema, 9500);
      res = attempt.res;
      model = attempt.usedModel;
      if (res.ok) break;

      const errJson = await res.clone().json().catch(() => null);
      lastErr = new Error(errJson?.error?.message || `HTTP ${res.status}`);
      if (res.status !== 404 && res.status !== 429 && res.status !== 503) {
        break;
      }
    } catch (err) {
      lastErr = err;
      res = null;
    }
  }

  if (!res || !res.ok) {
    throw new Error(toIndonesianError(lastErr));
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('AI tidak mengembalikan hasil pembacaan yang valid. Coba foto ulang lebih jelas.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(stripCodeFence(rawText));
  } catch {
    throw new Error('Hasil pembacaan AI terpotong atau tidak lengkap. Silakan coba lagi.');
  }

  const rawKtp = (typeof parsed?.ktp === 'object' && parsed.ktp !== null ? parsed.ktp : {}) as Record<string, unknown>;
  const rawKk = (typeof parsed?.kk === 'object' && parsed.kk !== null ? parsed.kk : {}) as Record<string, unknown>;
  const rawMembers = Array.isArray(parsed?.anggota_keluarga)
    ? (parsed.anggota_keluarga as Array<Record<string, unknown>>)
    : [];

  const kk: KkFields = {
    no_kk: digitsOnly(rawKk.no_kk),
    nama_kepala_keluarga: upperText(rawKk.nama_kepala_keluarga),
    hubungan_pendaftar_kk: upperText(rawKk.hubungan_pendaftar_kk),
    alamat: upperText(rawKk.alamat),
    rt: normalizeRtRw(rawKk.rt),
    rw: normalizeRtRw(rawKk.rw),
    dusun: upperText(rawKk.dusun),
    desa_kelurahan: upperText(rawKk.desa_kelurahan),
    kecamatan: upperText(rawKk.kecamatan),
    kabupaten_kota: upperText(rawKk.kabupaten_kota),
    provinsi: upperText(rawKk.provinsi),
    kode_pos: digitsOnly(rawKk.kode_pos),
  };

  const ktp: KtpFields = {
    nik: digitsOnly(rawKtp.nik),
    nama_lengkap: upperText(rawKtp.nama_lengkap),
    tempat_lahir: upperText(rawKtp.tempat_lahir),
    tanggal_lahir: normalizeDate(rawKtp.tanggal_lahir),
    jenis_kelamin: normalizeGender(rawKtp.jenis_kelamin),
    golongan_darah: upperText(rawKtp.golongan_darah),
    alamat: upperText(rawKtp.alamat) || kk.alamat,
    rt: normalizeRtRw(rawKtp.rt) || kk.rt,
    rw: normalizeRtRw(rawKtp.rw) || kk.rw,
    dusun: upperText(rawKtp.dusun) || kk.dusun,
    desa_kelurahan: upperText(rawKtp.desa_kelurahan) || kk.desa_kelurahan,
    kecamatan: upperText(rawKtp.kecamatan) || kk.kecamatan,
    kabupaten_kota: upperText(rawKtp.kabupaten_kota) || kk.kabupaten_kota,
    provinsi: upperText(rawKtp.provinsi) || kk.provinsi,
    agama: upperText(rawKtp.agama),
    status_perkawinan: upperText(rawKtp.status_perkawinan),
    pekerjaan: upperText(rawKtp.pekerjaan),
    kewarganegaraan: upperText(rawKtp.kewarganegaraan) || 'WNI',
    berlaku_hingga: upperText(rawKtp.berlaku_hingga) || 'SEUMUR HIDUP',
  };

  const anggota_keluarga: KkMember[] = rawMembers
    .map((m, idx) => ({
      no_urut: Number(m.no_urut) || idx + 1,
      nik: digitsOnly(m.nik),
      nama_lengkap: upperText(m.nama_lengkap),
      jenis_kelamin: normalizeGender(m.jenis_kelamin),
      tempat_lahir: upperText(m.tempat_lahir),
      tanggal_lahir: normalizeDate(m.tanggal_lahir),
      agama: upperText(m.agama),
      pendidikan: upperText(m.pendidikan),
      jenis_pekerjaan: upperText(m.jenis_pekerjaan),
      status_perkawinan: upperText(m.status_perkawinan),
      hubungan_keluarga: upperText(m.hubungan_keluarga),
      kewarganegaraan: upperText(m.kewarganegaraan) || 'WNI',
      nama_ayah: upperText(m.nama_ayah),
      nama_ibu: upperText(m.nama_ibu),
    }))
    .filter((m) => m.nama_lengkap !== '' || m.nik !== '');

  const cross_check = crossCheckKtpWithKk(ktp.nik, ktp.nama_lengkap, anggota_keluarga);
  if (!kk.hubungan_pendaftar_kk && cross_check.matched_relation) {
    kk.hubungan_pendaftar_kk = cross_check.matched_relation;
  }

  return {
    ok: true,
    source: `gemini:${model}`,
    ktp,
    kk,
    anggota_keluarga,
    cross_check,
    notes: cleanText(parsed?.catatan_pembacaan),
  };
}
