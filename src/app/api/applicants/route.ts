import { NextResponse } from 'next/server';
import { normalizeDesil } from '@/lib/desil';
import { formatPickupDates, parsePickupDates } from '@/lib/pickupHistory';
import { getServerSession } from '@/lib/session';
import { readJsonBody, RequestBodyError, validateImageData } from '@/lib/requestBody';
import {
  checkDuplicateInSheet,
  listApplicantsFromSheet,
  saveApplicantToSheet,
} from '@/lib/sheets';
import type { ApplicantRecord, KkMember } from '@/lib/types';
import {
  cleanText,
  digitsOnly,
  isValid16Digit,
  LPG_TYPES,
  normalizeDate,
  normalizeGender,
  normalizePhone,
  normalizeRtRw,
  QUEUE_STATUSES,
  upperText,
  USER_CATEGORIES,
} from '@/lib/validators';
import { canUserAccessVillage, getResolvedVillageConfig } from '@/villages';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const [village, session] = await Promise.all([
    getResolvedVillageConfig(searchParams.get('desa')),
    getServerSession(),
  ]);
  if (!village) {
    return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
  }
  if (!canUserAccessVillage(village, session?.email)) {
    return NextResponse.json(
      { ok: false, error: 'Akses ditolak. Silakan login dengan akun Google yang terdaftar.' },
      { status: 403 }
    );
  }
  if (village.locked) {
    return NextResponse.json({ ok: false, error: 'Aplikasi sudah dikunci oleh admin.' }, { status: 423 });
  }

  const configured = Boolean((village.refreshToken && village.spreadsheetId) || village.gasWebappUrl);
  if (!configured) {
    return NextResponse.json({
      ok: true,
      configured: false,
      spreadsheet_url: '',
      drive_enabled: false,
      items: [],
    });
  }

  const mode = searchParams.get('mode') || 'list';

  try {
    if (mode === 'check_duplicate') {
      const nik = digitsOnly(searchParams.get('nik') || '');
      const noKk = digitsOnly(searchParams.get('no_kk') || '');
      const excludeCode = cleanText(searchParams.get('exclude_code') || '');
      if (!nik && !noKk) {
        return NextResponse.json({ ok: true, nik_duplicate: null, kk_duplicates: [] });
      }
      const res = await checkDuplicateInSheet(nik, noKk, excludeCode, village.slug);
      return NextResponse.json(res);
    }

    const data = await listApplicantsFromSheet(village.slug);
    return NextResponse.json({ ...data, configured: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil data Google Spreadsheet.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);

  try {
    const payload = await readJsonBody(req, 12 * 1024 * 1024);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new RequestBodyError('Format permintaan tidak valid.', 400);
    }
    const body = payload as Record<string, unknown>;
    const desaSlug = typeof body?.desa === 'string' ? body.desa : searchParams.get('desa');
    const [village, session] = await Promise.all([
      getResolvedVillageConfig(desaSlug),
      getServerSession(),
    ]);
    if (!village) {
      return NextResponse.json({ ok: false, error: 'Desa tidak ditemukan.' }, { status: 404 });
    }
    if (!canUserAccessVillage(village, session?.email)) {
      return NextResponse.json(
        { ok: false, error: 'Akses ditolak. Silakan login terlebih dahulu.' },
        { status: 403 }
      );
    }
    if (village.locked) {
      return NextResponse.json(
        { ok: false, error: 'Pendataan sudah ditutup dan aplikasi telah dikunci oleh admin.' },
        { status: 423 }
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

    if (!isValid16Digit(nik)) {
      return NextResponse.json({ ok: false, error: 'NIK pendaftar wajib tepat 16 digit angka.' }, { status: 422 });
    }
    if (!namaLengkap) {
      return NextResponse.json({ ok: false, error: 'Nama lengkap pendaftar wajib diisi.' }, { status: 422 });
    }
    if (noKk && !isValid16Digit(noKk)) {
      return NextResponse.json({ ok: false, error: 'No. KK harus tepat 16 digit angka (atau kosongkan jika belum ada).' }, { status: 422 });
    }
    validateImageData(body.ktp_base64);
    validateImageData(body.kk_base64);

    const rawMembers: Array<Record<string, unknown>> = Array.isArray(raw.anggota_keluarga)
      ? raw.anggota_keluarga
      : [];
    if (rawMembers.length > 100) {
      return NextResponse.json({ ok: false, error: 'Jumlah anggota KK melebihi batas 100 orang.' }, { status: 422 });
    }
    const members: KkMember[] = rawMembers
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

    const statusRaw = upperText(raw.status_antrean);
    const status = QUEUE_STATUSES.includes(statusRaw as ApplicantRecord['status_antrean'])
      ? (statusRaw as ApplicantRecord['status_antrean'])
      : 'MENUNGGU';

    const catRaw = cleanText(raw.kategori_pengguna);
    const kategori = USER_CATEGORIES.includes(catRaw as ApplicantRecord['kategori_pengguna'])
      ? (catRaw as ApplicantRecord['kategori_pengguna'])
      : 'Rumah Tangga';

    const lpgRaw = cleanText(raw.jenis_tabung);
    const jenisTabung = LPG_TYPES.includes(lpgRaw as ApplicantRecord['jenis_tabung'])
      ? (lpgRaw as ApplicantRecord['jenis_tabung'])
      : 'LPG 3 Kg (Subsidi)';

    const applicant: ApplicantRecord = {
      queue_code: cleanText(raw.queue_code) || undefined,
      registered_at: cleanText(raw.registered_at) || undefined,
      input_by: cleanText(raw.input_by),
      status_antrean: status,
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
      kecamatan: upperText(raw.kecamatan),
      kabupaten_kota: upperText(raw.kabupaten_kota),
      provinsi: upperText(raw.provinsi),
      agama: upperText(raw.agama),
      status_perkawinan: upperText(raw.status_perkawinan),
      pekerjaan: upperText(raw.pekerjaan),
      kewarganegaraan: upperText(raw.kewarganegaraan) || 'WNI',
      berlaku_hingga: upperText(raw.berlaku_hingga) || 'SEUMUR HIDUP',
      no_kk: noKk,
      nama_kepala_keluarga: upperText(raw.nama_kepala_keluarga),
      hubungan_pendaftar_kk: upperText(raw.hubungan_pendaftar_kk),
      jumlah_anggota_kk: members.length,
      no_hp: normalizePhone(raw.no_hp),
      kategori_pengguna: kategori,
      jenis_tabung: jenisTabung,
      jumlah_tabung: Math.max(1, Math.min(10, Number(raw.jumlah_tabung) || 1)),
      link_foto_ktp: cleanText(raw.link_foto_ktp),
      link_foto_kk: cleanText(raw.link_foto_kk),
      ocr_source: cleanText(raw.ocr_source) || 'manual',
      catatan: cleanText(raw.catatan),
      desil: normalizeDesil(raw.desil),
      ...(raw.nfc_uid !== undefined
        ? { nfc_uid: upperText(raw.nfc_uid).replace(/[^A-Z0-9:-]/g, '') }
        : {}),
      ...(raw.riwayat_ambil !== undefined
        ? { riwayat_ambil: formatPickupDates(parsePickupDates(String(raw.riwayat_ambil))) }
        : {}),
      anggota_keluarga: members,
    };

    const saved = await saveApplicantToSheet({
      applicant,
      ktp_base64: typeof body?.ktp_base64 === 'string' ? body.ktp_base64 : '',
      kk_base64: typeof body?.kk_base64 === 'string' ? body.kk_base64 : '',
      allow_duplicate_kk: Boolean(body?.allow_duplicate_kk),
      villageSlug: village.slug,
    });

    return NextResponse.json({
      ...saved,
      applicant: {
        ...applicant,
        queue_code: saved.queue_code,
        registered_at: saved.registered_at,
        updated_at: saved.updated_at,
        link_foto_ktp: saved.link_foto_ktp,
        link_foto_kk: saved.link_foto_kk,
      },
    });
  } catch (err) {
    const e = err as Error & { code?: string };
    const status = err instanceof RequestBodyError
      ? err.status
      : e.code === 'DUPLICATE_NIK' || e.code === 'DUPLICATE_KK' ? 409 : 500;
    return NextResponse.json({ ok: false, code: e.code || '', error: e.message }, { status });
  }
}
