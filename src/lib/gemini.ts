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

function buildPrompt(hasKtp: boolean, hasKk: boolean): string {
  const target =
    hasKtp && hasKk
      ? 'foto e-KTP Indonesia dan foto Kartu Keluarga (KK) Indonesia'
      : hasKtp
        ? 'foto e-KTP Indonesia'
        : 'foto Kartu Keluarga (KK) Indonesia';

  return `Anda adalah ahli pembaca dokumen kependudukan Indonesia (Dukcapil). Ekstrak isi ${target} yang dilampirkan secara sangat teliti, termasuk jika foto agak miring, redup, atau resolusi HP.

Aturan wajib:
1. Jangan mengarang data yang tidak terlihat. Jika kosong/tidak terbaca, isi "".
2. NIK dan No. KK harus 16 digit angka murni tanpa spasi/strip. Teliti karakter yang sering tertukar: 0 vs O, 1 vs I/l, 8 vs B, 5 vs S, 6 vs G.
3. Untuk e-KTP: baca baris header paling atas untuk provinsi (misal JAWA TIMUR / JAWA TENGAH / DIY) dan kabupaten_kota (misal KABUPATEN JEMBER / KABUPATEN SLEMAN). Pisahkan RT/RW menjadi 3 digit ("001", "002"). Jika pada alamat tertulis Dusun/Dukuh/Kp (misal DSN KRAJAN), salin nama dusun ke field dusun sekaligus pertahankan alamat lengkap di field alamat.
4. Tanggal lahir format DD-MM-YYYY atau YYYY-MM-DD.
5. Untuk Kartu Keluarga (KK):
   - Baca no_kk (16 digit di bawah tulisan KARTU KELUARGA), nama_kepala_keluarga, alamat, rt, rw, dusun, desa_kelurahan, kecamatan, kabupaten_kota, provinsi, kode_pos.
   - KK Indonesia punya TABEL ATAS (No, Nama Lengkap, NIK, JK, Tempat Lahir, Tgl Lahir, Agama, Pendidikan, Pekerjaan) dan TABEL BAWAH (No, Status Perkawinan, Hubungan Dalam Keluarga, Kewarganegaraan, Dokumen Imigrasi, Nama Ayah, Nama Ibu).
   - Gabungkan baris nomor ke-k tabel atas dan baris nomor ke-k tabel bawah untuk setiap anggota keluarga secara akurat tanpa tertukar baris!
6. Untuk hubungan_pendaftar_kk: jika KTP & KK sama-sama ada, cocokkan NIK pemilik KTP dengan daftar anggota KK dan isi status hubungannya (misal KEPALA KELUARGA, ISTRI, ANAK).
7. Pada catatan_pembacaan: sebutkan jika ada bagian foto buram/terpotong atau perbedaan antara KTP dan KK.

Kembalikan HANYA JSON sesuai schema.`;
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ktp: {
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
    },
    kk: {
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
    },
    anggota_keluarga: {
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
    },
    catatan_pembacaan: { type: 'STRING' },
  },
  required: ['ktp', 'kk', 'anggota_keluarga', 'catatan_pembacaan'],
};

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1] : trimmed;
}

async function callModel(
  model: string,
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ res: Response; usedModel: string }> {
  const endpoint = `${GEMINI_ENDPOINT_BASE}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });

  if (res.status === 400) {
    const errText = await res.clone().text();
    if (errText.toLowerCase().includes('schema')) {
      const fallbackPayload = {
        ...payload,
        generationConfig: {
          ...(payload.generationConfig as Record<string, unknown>),
        },
      };
      delete (fallbackPayload.generationConfig as Record<string, unknown>).responseSchema;
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fallbackPayload),
        signal: AbortSignal.timeout(35000),
      });
    }
  }

  return { res, usedModel: model };
}

export async function extractKtpAndKkWithGemini(
  ktpImage: ImageInput | null,
  kkImage: ImageInput | null
): Promise<OcrExtractionResponse> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const primaryModel = (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim();
  const candidateModels = Array.from(
    new Set([primaryModel, 'gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-3.7-flash'])
  );

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum diatur di environment server (.env.local / Vercel).');
  }
  if (!ktpImage && !kkImage) {
    throw new Error('Unggah minimal satu foto (KTP atau KK) untuk dibaca.');
  }

  const parts: Array<Record<string, unknown>> = [
    { text: buildPrompt(Boolean(ktpImage), Boolean(kkImage)) },
  ];

  if (ktpImage) {
    parts.push({ text: 'DOKUMEN 1: FOTO KTP PENDAFTAR' });
    parts.push({
      inlineData: {
        mimeType: ktpImage.mimeType,
        data: ktpImage.base64Data,
      },
    });
  }

  if (kkImage) {
    parts.push({ text: 'DOKUMEN 2: FOTO KARTU KELUARGA (KK)' });
    parts.push({
      inlineData: {
        mimeType: kkImage.mimeType,
        data: kkImage.base64Data,
      },
    });
  }

  const payload: Record<string, unknown> = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  let res: Response | null = null;
  let model = primaryModel;
  let lastErrorMsg = '';

  for (const candidate of candidateModels) {
    try {
      const attempt = await callModel(candidate, apiKey, payload);
      res = attempt.res;
      model = attempt.usedModel;
      if (res.ok) break;

      const errJson = await res.clone().json().catch(() => null);
      lastErrorMsg = errJson?.error?.message || `HTTP ${res.status}`;
      // Retry next model only for transient availability or deprecated-model responses
      if (res.status !== 404 && res.status !== 429 && res.status !== 503) {
        break;
      }
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Timeout menghubungi Gemini.';
      res = null;
    }
  }

  if (!res || !res.ok) {
    if (res?.status === 429) {
      throw new Error(`Antrean AI sedang padat (limit sementara Gemini): ${lastErrorMsg}. Coba klik Scan lagi beberapa detik lagi.`);
    }
    throw new Error(`Gagal memanggil Gemini API: ${lastErrorMsg || 'Tidak ada respons'}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Gemini tidak mengembalikan output JSON yang terbaca.');
  }

  const parsed = JSON.parse(stripCodeFence(rawText));
  const rawKtp = parsed?.ktp || {};
  const rawKk = parsed?.kk || {};
  const rawMembers: Array<Record<string, unknown>> = Array.isArray(parsed?.anggota_keluarga)
    ? parsed.anggota_keluarga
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
