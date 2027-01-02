import { NextResponse } from 'next/server';
import { normalizeDesil } from '@/lib/desil';
import { readJsonBody, RequestBodyError, validateImageData } from '@/lib/requestBody';
import { saveApplicantToSheet } from '@/lib/sheets';
import type { ApplicantRecord, KkMember } from '@/lib/types';
import {
  checkVillageResidency,
  cleanText,
  digitsOnly,
  isValid16Digit,
  normalizeDate,
  normalizeGender,
  normalizePhone,
  normalizeRtRw,
  upperText,
} from '@/lib/validators';
import { getResolvedVillageConfig } from '@/villages';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

// Simple in-memory rate limiter per IP (best-effort anti-spam)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 12;

function checkRateLimit(req: Request): boolean {
  const fwd = req.headers.get('x-forwarded-for') || '';
  const ip = fwd.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: Request) {
  if (!checkRateLimit(req)) {
    return NextResponse.json(
      { ok: false, error: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit.' },
      { status: 429 }
    );
  }

  try {
    const payload = await readJsonBody(req, 12 * 1024 * 1024);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new RequestBodyError('Format permintaan tidak valid.', 400);
    }
    const body = payload as Record<string, unknown>;
    const desaSlug = typeof body?.desa === 'string' ? body.desa : '';
    const village = await getResolvedVillageConfig(desaSlug);
    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (village.locked) {
      return NextResponse.json(
        { ok: false, error: 'Pendaftaran mandiri sedang ditutup oleh pengurus koperasi.' },
        { status: 423 }
      );
    }

    const configured = Boolean((village.refreshToken && village.spreadsheetId) || village.gasWebappUrl);
    if (!configured) {
      return NextResponse.json(
        { ok: false, error: 'Sistem penyimpanan desa belum dikonfigurasi oleh admin.' },
        { status: 503 }
      );
    }

    const raw = (
      body?.applicant && typeof body.applicant === 'object' && !Array.isArray(body.applicant)
        ? body.applicant
        : body
    ) as Record<string, unknown>;

    const nik = digitsOnly(raw.nik);
    const noKk = digitsOnly(raw.no_kk);
    const namaLengkap = upperText(raw.nama_lengkap);
    const noHp = normalizePhone(raw.no_hp || raw.no_wa);
    const desil = normalizeDesil(raw.desil);

    if (!isValid16Digit(nik)) {
      return NextResponse.json(
        { ok: false, error: 'NIK wajib tepat 16 digit angka.' },
        { status: 422 }
      );
    }
    if (!noHp || !/^08\d{8,12}$/.test(noHp)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Nomor WhatsApp aktif tidak valid (harus diawali 08 dan terdiri dari 10–14 digit).',
        },
        { status: 422 }
      );
    }
    if (!namaLengkap || namaLengkap.length < 3) {
      return NextResponse.json(
        { ok: false, error: 'Nama lengkap wajib diisi minimal 3 huruf sesuai KTP.' },
        { status: 422 }
      );
    }
    if (!noKk || !isValid16Digit(noKk)) {
      return NextResponse.json(
        { ok: false, error: 'Nomor Kartu Keluarga (KK) wajib tepat 16 digit angka.' },
        { status: 422 }
      );
    }

    const rawDesa = upperText(raw.desa_kelurahan);
    if (rawDesa) {
      const residency = checkVillageResidency(rawDesa, village.desa);
      if (residency.status === 'non_resident') {
        return NextResponse.json(
          {
            ok: false,
            code: 'NON_RESIDENT',
            error: `Pendaftaran ini khusus warga Desa ${village.desa}. Data KTP/KK terbaca Desa/Kelurahan "${residency.actualDesa}".`,
          },
          { status: 422 }
        );
      }
    }

    const ktpBase64 = typeof body?.ktp_base64 === 'string' ? body.ktp_base64 : '';
    const kkBase64 = typeof body?.kk_base64 === 'string' ? body.kk_base64 : '';
    if (!ktpBase64) {
      return NextResponse.json(
        { ok: false, error: 'Foto KTP wajib diunggah.' },
        { status: 422 }
      );
    }
    if (!kkBase64) {
      return NextResponse.json(
        { ok: false, error: 'Foto Kartu Keluarga (KK) wajib diunggah.' },
        { status: 422 }
      );
    }
    validateImageData(ktpBase64);
    validateImageData(kkBase64);

    const rawMembers: Array<Record<string, unknown>> = Array.isArray(raw.anggota_keluarga)
      ? raw.anggota_keluarga
      : [];
    const members: KkMember[] = rawMembers
      .slice(0, 100)
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && !Array.isArray(m)))
      .map((m, i) => ({
        no_urut: Number(m.no_urut) || i + 1,
        nik: digitsOnly(m.nik),
        nama_lengkap: upperText(m.nama_lengkap) || '(TANPA NAMA)',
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
      .filter((m) => m.nik !== '' || m.nama_lengkap !== '(TANPA NAMA)');

    const applicant: ApplicantRecord = {
      input_by: 'MANDIRI',
      status_antrean: 'MENUNGGU',
      nik,
      nama_lengkap: namaLengkap,
      tempat_lahir: upperText(raw.tempat_lahir),
      tanggal_lahir: normalizeDate(raw.tanggal_lahir),
      jenis_kelamin: normalizeGender(raw.jenis_kelamin),
      golongan_darah: upperText(raw.golongan_darah),
      alamat: upperText(raw.alamat),
      rt: normalizeRtRw(raw.rt),
      rw: normalizeRtRw(raw.rw),
      dusun: upperText(raw.dusun),
      desa_kelurahan: upperText(raw.desa_kelurahan) || village.desa,
      kecamatan: upperText(raw.kecamatan) || village.kecamatan,
      kabupaten_kota: upperText(raw.kabupaten_kota) || village.kabupaten,
      provinsi: upperText(raw.provinsi) || village.provinsi,
      agama: upperText(raw.agama),
      status_perkawinan: upperText(raw.status_perkawinan),
      pekerjaan: upperText(raw.pekerjaan),
      kewarganegaraan: upperText(raw.kewarganegaraan) || 'WNI',
      berlaku_hingga: upperText(raw.berlaku_hingga) || 'SEUMUR HIDUP',
      no_kk: noKk,
      nama_kepala_keluarga: upperText(raw.nama_kepala_keluarga),
      hubungan_pendaftar_kk: upperText(raw.hubungan_pendaftar_kk),
      jumlah_anggota_kk: members.length,
      no_hp: noHp,
      kategori_pengguna: 'Rumah Tangga',
      jenis_tabung: 'LPG 3 Kg (Subsidi)',
      jumlah_tabung: 1,
      link_foto_ktp: '',
      link_foto_kk: '',
      ocr_source: cleanText(raw.ocr_source) || 'mandiri',
      catatan: 'Pendaftaran mandiri via web warga',
      desil,
      anggota_keluarga: members,
    };

    const saved = await saveApplicantToSheet({
      applicant,
      ktp_base64: ktpBase64,
      kk_base64: kkBase64,
      allow_duplicate_kk: false,
      villageSlug: village.slug,
    });

    return NextResponse.json({
      ok: true,
      queue_code: saved.queue_code,
      registered_at: saved.registered_at,
      applicant: {
        queue_code: saved.queue_code,
        registered_at: saved.registered_at,
        nik: applicant.nik,
        nama_lengkap: applicant.nama_lengkap,
        no_kk: applicant.no_kk,
        no_hp: applicant.no_hp,
        alamat: applicant.alamat,
        rt: applicant.rt,
        rw: applicant.rw,
        desa_kelurahan: applicant.desa_kelurahan,
        desil: applicant.desil,
      },
    });
  } catch (err) {
    const e = err as Error & { code?: string };
    const status =
      err instanceof RequestBodyError
        ? err.status
        : e.code === 'DUPLICATE_NIK' || e.code === 'DUPLICATE_KK'
          ? 409
          : 500;
    return NextResponse.json(
      { ok: false, code: e.code || '', error: e.message || 'Gagal menyimpan pendaftaran.' },
      { status }
    );
  }
}
