'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Eraser,
  Expand,
  Flame,
  FolderOpen,
  IdCard,
  Loader2,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { processImageInBrowser, type PreparedImage } from '@/lib/imageUtils';
import { runLocalOcrFallback } from '@/lib/localOcrFallback';
import type {
  ApplicantRecord,
  CrossCheckResult,
  DuplicateCheckResponse,
  HealthStatus,
  KkMember,
  OcrExtractionResponse,
} from '@/lib/types';
import {
  LPG_TYPES,
  QUEUE_STATUSES,
  USER_CATEGORIES,
  validateNikInfo,
} from '@/lib/validators';
import { FamilyMembersTable } from './FamilyMembersTable';

interface ImageSlot {
  originalDataUrl: string;
  rotation: number;
  prepared: PreparedImage;
}

interface ScanAndInputFormProps {
  health: HealthStatus;
  managerName: string;
  editingRecord: ApplicantRecord | null;
  onCancelEdit: () => void;
  onSavedSuccess: () => void;
}

const DRAFT_STORAGE_KEY = 'kopdes_pakem_form_draft_v1';

function makeEmptyRecord(defaults: HealthStatus['defaults'], managerName: string): ApplicantRecord {
  return {
    input_by: managerName,
    status_antrean: 'MENUNGGU',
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
    desa_kelurahan: defaults.desa || 'PAKEM',
    kecamatan: defaults.kecamatan || '',
    kabupaten_kota: defaults.kabupaten || '',
    provinsi: defaults.provinsi || '',
    agama: '',
    status_perkawinan: '',
    pekerjaan: '',
    kewarganegaraan: 'WNI',
    berlaku_hingga: 'SEUMUR HIDUP',
    no_kk: '',
    nama_kepala_keluarga: '',
    hubungan_pendaftar_kk: '',
    jumlah_anggota_kk: 0,
    no_hp: '',
    kategori_pengguna: 'Rumah Tangga',
    jenis_tabung: 'LPG 3 Kg (Subsidi)',
    jumlah_tabung: 1,
    link_foto_ktp: '',
    link_foto_kk: '',
    ocr_source: 'manual',
    catatan: '',
    anggota_keluarga: [],
  };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function ScanAndInputForm({
  health,
  managerName,
  editingRecord,
  onCancelEdit,
  onSavedSuccess,
}: ScanAndInputFormProps) {
  const [form, setForm] = useState<ApplicantRecord>(() =>
    makeEmptyRecord(health.defaults, managerName)
  );
  const [ktpSlot, setKtpSlot] = useState<ImageSlot | null>(null);
  const [kkSlot, setKkSlot] = useState<ImageSlot | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanMode, setScanMode] = useState<'ai' | 'local' | null>(null);
  const [scanMessage, setScanMessage] = useState<string>('');
  const [crossCheck, setCrossCheck] = useState<CrossCheckResult | null>(null);
  const [ocrNotes, setOcrNotes] = useState<string>('');

  const [dupResult, setDupResult] = useState<DuplicateCheckResponse | null>(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const [allowDuplicateKk, setAllowDuplicateKk] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successInfo, setSuccessInfo] = useState<{
    queueCode: string;
    nama: string;
    sheetUrl: string;
  } | null>(null);

  // Sync manager name when updated from header
  useEffect(() => {
    if (!editingRecord && managerName) {
      setForm((prev) => ({ ...prev, input_by: managerName }));
    }
  }, [managerName, editingRecord]);

  // Populate when editing an existing row
  useEffect(() => {
    if (editingRecord) {
      setForm({
        ...editingRecord,
        anggota_keluarga: editingRecord.anggota_keluarga || [],
      });
      setKtpSlot(null);
      setKkSlot(null);
      setCrossCheck(null);
      setOcrNotes('');
      setErrorMsg('');
      setSuccessInfo(null);
    }
  }, [editingRecord]);

  // Restore draft on mount (only if not editing)
  useEffect(() => {
    if (editingRecord) return;
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setForm((prev) => ({
            ...prev,
            ...parsed,
            input_by: managerName || parsed.input_by || '',
          }));
        }
      }
    } catch {
      // Ignore draft parse errors
    }
  }, [editingRecord, managerName]);

  // Auto-save form text draft to prevent accidental phone refresh loss
  useEffect(() => {
    if (editingRecord) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
    } catch {
      // Ignore quota errors
    }
  }, [form, editingRecord]);

  // Debounced duplicate check when NIK (16 digits) or No. KK (16 digits) changes
  useEffect(() => {
    if (!health.sheet_configured) return;
    const nikReady = form.nik.length === 16;
    const kkReady = form.no_kk.length === 16;
    if (!nikReady && !kkReady) {
      setDupResult(null);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingDup(true);
      try {
        const params = new URLSearchParams({
          mode: 'check_duplicate',
          nik: nikReady ? form.nik : '',
          no_kk: kkReady ? form.no_kk : '',
          exclude_code: form.queue_code || '',
        });
        const res = await fetch(`/api/applicants?${params.toString()}`);
        const data = await res.json();
        if (data?.ok) {
          setDupResult(data);
        }
      } catch {
        // Ignore silent check errors
      } finally {
        setCheckingDup(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [form.nik, form.no_kk, form.queue_code, health.sheet_configured]);

  const updateField = <K extends keyof ApplicantRecord>(key: K, value: ApplicantRecord[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectImage = async (kind: 'ktp' | 'kk', file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const originalDataUrl = await readAsDataUrl(file);
      const prepared = await processImageInBrowser(originalDataUrl, 0);
      const slot: ImageSlot = { originalDataUrl, rotation: 0, prepared };
      if (kind === 'ktp') setKtpSlot(slot);
      else setKkSlot(slot);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleRotateImage = async (kind: 'ktp' | 'kk') => {
    const slot = kind === 'ktp' ? ktpSlot : kkSlot;
    if (!slot) return;
    const nextRot = (slot.rotation + 90) % 360;
    try {
      const prepared = await processImageInBrowser(slot.originalDataUrl, nextRot);
      const updated: ImageSlot = { ...slot, rotation: nextRot, prepared };
      if (kind === 'ktp') setKtpSlot(updated);
      else setKkSlot(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memutar foto.');
    }
  };

  const applyExtractionToForm = (res: OcrExtractionResponse) => {
    setForm((prev) => {
      const next: ApplicantRecord = {
        ...prev,
        nik: res.ktp.nik || prev.nik,
        nama_lengkap: res.ktp.nama_lengkap || prev.nama_lengkap,
        tempat_lahir: res.ktp.tempat_lahir || prev.tempat_lahir,
        tanggal_lahir: res.ktp.tanggal_lahir || prev.tanggal_lahir,
        jenis_kelamin: res.ktp.jenis_kelamin || prev.jenis_kelamin,
        golongan_darah: res.ktp.golongan_darah || prev.golongan_darah,
        alamat: res.ktp.alamat || res.kk.alamat || prev.alamat,
        rt: res.ktp.rt || res.kk.rt || prev.rt,
        rw: res.ktp.rw || res.kk.rw || prev.rw,
        dusun: res.ktp.dusun || res.kk.dusun || prev.dusun,
        desa_kelurahan:
          res.ktp.desa_kelurahan ||
          res.kk.desa_kelurahan ||
          prev.desa_kelurahan ||
          health.defaults.desa ||
          'PAKEM',
        kecamatan:
          res.ktp.kecamatan || res.kk.kecamatan || prev.kecamatan || health.defaults.kecamatan,
        kabupaten_kota:
          res.ktp.kabupaten_kota ||
          res.kk.kabupaten_kota ||
          prev.kabupaten_kota ||
          health.defaults.kabupaten,
        provinsi:
          res.ktp.provinsi || res.kk.provinsi || prev.provinsi || health.defaults.provinsi,
        agama: res.ktp.agama || prev.agama,
        status_perkawinan: res.ktp.status_perkawinan || prev.status_perkawinan,
        pekerjaan: res.ktp.pekerjaan || prev.pekerjaan,
        kewarganegaraan: res.ktp.kewarganegaraan || prev.kewarganegaraan || 'WNI',
        berlaku_hingga: res.ktp.berlaku_hingga || prev.berlaku_hingga || 'SEUMUR HIDUP',
        no_kk: res.kk.no_kk || prev.no_kk,
        nama_kepala_keluarga: res.kk.nama_kepala_keluarga || prev.nama_kepala_keluarga,
        hubungan_pendaftar_kk: res.kk.hubungan_pendaftar_kk || prev.hubungan_pendaftar_kk,
        anggota_keluarga:
          res.anggota_keluarga && res.anggota_keluarga.length > 0
            ? res.anggota_keluarga
            : prev.anggota_keluarga,
        jumlah_anggota_kk:
          res.anggota_keluarga && res.anggota_keluarga.length > 0
            ? res.anggota_keluarga.length
            : prev.anggota_keluarga.length,
        ocr_source: res.source,
      };
      return next;
    });
    setCrossCheck(res.cross_check);
    setOcrNotes(res.notes || '');
  };

  const handleScanAi = async () => {
    if (!ktpSlot && !kkSlot) {
      setErrorMsg('Pilih atau ambil foto KTP / KK terlebih dahulu sebelum memindai.');
      return;
    }
    setErrorMsg('');
    setSuccessInfo(null);
    setIsScanning(true);
    setScanMode('ai');
    setScanMessage('Mengirim foto ke Gemini AI untuk diuraikan...');

    try {
      const res = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ktp_image: ktpSlot?.prepared.dataUrl || '',
          kk_image: kkSlot?.prepared.dataUrl || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal membaca foto dengan Gemini AI.');
      }
      applyExtractionToForm(data as OcrExtractionResponse);
      setScanMessage('Foto berhasil dibaca dan diuraikan ke field!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memindai foto.');
      setScanMessage('');
    } finally {
      setIsScanning(false);
      setScanMode(null);
    }
  };

  const handleScanLocal = async () => {
    if (!ktpSlot && !kkSlot) {
      setErrorMsg('Pilih atau ambil foto KTP / KK terlebih dahulu.');
      return;
    }
    setErrorMsg('');
    setSuccessInfo(null);
    setIsScanning(true);
    setScanMode('local');
    setScanMessage('Memuat mesin OCR lokal browser...');

    try {
      const result = await runLocalOcrFallback(
        ktpSlot?.prepared.dataUrl || null,
        kkSlot?.prepared.dataUrl || null,
        (msg) => setScanMessage(msg)
      );
      applyExtractionToForm(result);
      setScanMessage('OCR lokal selesai. Periksa kembali hasil pembacaan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR lokal gagal dijalankan.');
      setScanMessage('');
    } finally {
      setIsScanning(false);
      setScanMode(null);
    }
  };

  const handleResetForm = () => {
    setForm(makeEmptyRecord(health.defaults, managerName));
    setKtpSlot(null);
    setKkSlot(null);
    setCrossCheck(null);
    setOcrNotes('');
    setDupResult(null);
    setAllowDuplicateKk(false);
    setErrorMsg('');
    setScanMessage('');
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (editingRecord) onCancelEdit();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessInfo(null);

    if (!health.sheet_configured) {
      setErrorMsg(
        'Google Spreadsheet belum terhubung. Buka tab "Panduan & Koneksi" untuk memasang GAS_WEBAPP_URL terlebih dahulu.'
      );
      return;
    }

    if (form.nik.length !== 16) {
      setErrorMsg('NIK wajib tepat 16 digit angka.');
      return;
    }
    if (!form.nama_lengkap.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (form.no_kk && form.no_kk.length !== 16) {
      setErrorMsg('No. KK harus tepat 16 digit angka (atau kosongkan jika belum ada).');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        applicant: {
          ...form,
          input_by: form.input_by || managerName || 'Petugas KDKMP',
          jumlah_anggota_kk: form.anggota_keluarga.length,
        },
        ktp_base64: ktpSlot?.prepared.dataUrl || '',
        kk_base64: kkSlot?.prepared.dataUrl || '',
        allow_duplicate_kk: allowDuplicateKk,
      };

      const res = await fetch('/api/applicants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal menyimpan data ke Google Spreadsheet.');
      }

      setSuccessInfo({
        queueCode: data.queue_code,
        nama: form.nama_lengkap,
        sheetUrl: data.spreadsheet_url || '',
      });

      // Reset cleanly for the next citizen
      setForm(makeEmptyRecord(health.defaults, managerName));
      setKtpSlot(null);
      setKkSlot(null);
      setCrossCheck(null);
      setOcrNotes('');
      setDupResult(null);
      setAllowDuplicateKk(false);
      setScanMessage('');
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      onSavedSuccess();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setIsSaving(false);
    }
  };

  const nikCheck = validateNikInfo(form.nik);

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pb-24 sm:pb-10">
      {/* Editing Notice */}
      {editingRecord && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div>
            Sedang mengedit data antrean{' '}
            <span className="font-mono font-bold">{editingRecord.queue_code}</span> (
            <strong>{editingRecord.nama_lengkap}</strong>).
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-xs ring-1 ring-amber-300 hover:bg-amber-100"
          >
            Batal Edit
          </button>
        </div>
      )}

      {/* Save Success Banner */}
      {successInfo && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 shadow-xs">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div className="flex-1">
              <p className="text-sm font-bold sm:text-base">
                Tersimpan ke Google Spreadsheet!
              </p>
              <p className="mt-0.5 text-sm text-emerald-800">
                Warga <strong>{successInfo.nama}</strong> berhasil masuk antrean dengan kode{' '}
                <span className="inline-block rounded-md bg-emerald-200/70 px-2 py-0.5 font-mono font-bold">
                  {successInfo.queueCode}
                </span>
                . Form sudah dikosongkan untuk warga berikutnya.
              </p>
              {successInfo.sheetUrl && (
                <a
                  href={successInfo.sheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  Buka Google Spreadsheet →
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Error Banner */}
      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="flex-1">{errorMsg}</div>
          <button type="button" onClick={() => setErrorMsg('')} className="text-red-500 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* STEP 1: FOTO KTP & KK */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg">
              <Camera className="h-5 w-5 text-red-700" />
              1. Foto KTP & Kartu Keluarga (KK)
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              Ambil foto langsung dari kamera HP atau pilih foto kiriman WhatsApp/Galeri. Foto otomatis dikompresi ringan.
            </p>
          </div>
          {(ktpSlot || kkSlot || form.nik || form.nama_lengkap) && (
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <Eraser className="h-3.5 w-3.5" />
              Bersihkan Form
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* KTP CARD */}
          <PhotoUploadCard
            title="Foto e-KTP Pendaftar"
            subtitle="Usahakan tulisan NIK, Nama & Alamat terbaca jelas"
            slot={ktpSlot}
            onSelectFile={(file) => handleSelectImage('ktp', file)}
            onRotate={() => handleRotateImage('ktp')}
            onClear={() => setKtpSlot(null)}
            onZoom={() => ktpSlot && setLightboxUrl(ktpSlot.prepared.dataUrl)}
          />

          {/* KK CARD */}
          <PhotoUploadCard
            title="Foto Kartu Keluarga (KK)"
            subtitle="Pastikan No. KK atas & tabel anggota keluarga terlihat"
            slot={kkSlot}
            onSelectFile={(file) => handleSelectImage('kk', file)}
            onRotate={() => handleRotateImage('kk')}
            onClear={() => setKkSlot(null)}
            onZoom={() => kkSlot && setLightboxUrl(kkSlot.prepared.dataUrl)}
          />
        </div>

        {/* SCAN BUTTONS */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={isScanning || (!ktpSlot && !kkSlot) || !health.gemini_configured}
            onClick={handleScanAi}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {isScanning && scanMode === 'ai' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sedang Membaca Foto...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Baca Foto KTP & KK Otomatis (AI Gemini)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isScanning || (!ktpSlot && !kkSlot)}
            onClick={handleScanLocal}
            title="Cadangan jika kuota AI sedang padat atau API Key belum diisi"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {isScanning && scanMode === 'local' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                OCR Lokal...
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4 text-slate-600" />
                OCR Lokal (Cadangan)
              </>
            )}
          </button>
        </div>

        {!health.gemini_configured && (
          <p className="mt-2 text-xs font-medium text-amber-700">
            Catatan: `GEMINI_API_KEY` belum terpasang di server. Anda tetap bisa pakai tombol{' '}
            <strong>OCR Lokal (Cadangan)</strong> atau ketik manual, lalu isi API Key di Vercel / `.env.local` agar AI Gemini aktif.
          </p>
        )}

        {scanMessage && (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-900 sm:text-sm">
            {scanMessage}
            {ocrNotes && <div className="mt-1 text-xs text-blue-800">Catatan AI: {ocrNotes}</div>}
          </div>
        )}

        {crossCheck && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold sm:text-sm ${
              crossCheck.status === 'matched'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : crossCheck.status === 'warning' || crossCheck.status === 'mismatch'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Pencocokan KTP & KK: {crossCheck.message}
          </div>
        )}
      </section>

      {/* DUPLICATE ALERT BANNER */}
      {(checkingDup || dupResult?.nik_duplicate || (dupResult?.kk_duplicates?.length || 0) > 0) && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {checkingDup && (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memeriksa apakah NIK / No. KK sudah ada di Google Spreadsheet...
            </div>
          )}

          {dupResult?.nik_duplicate && (
            <div className="flex items-start gap-2.5 text-red-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-bold">
                  Peringatan Duplikat NIK!
                </p>
                <p className="text-xs sm:text-sm">
                  {dupResult.nik_duplicate.via_kk_member
                    ? `NIK ini sudah tercatat sebagai anggota keluarga di antrean kode ${dupResult.nik_duplicate.queue_code} (${dupResult.nik_duplicate.nama_lengkap}).`
                    : `NIK ini sudah terdaftar atas nama ${dupResult.nik_duplicate.nama_lengkap} (Kode ${dupResult.nik_duplicate.queue_code}, Status: ${dupResult.nik_duplicate.status_antrean}${dupResult.nik_duplicate.input_by ? `, oleh ${dupResult.nik_duplicate.input_by}` : ''}).`}
                </p>
              </div>
            </div>
          )}

          {(dupResult?.kk_duplicates?.length || 0) > 0 && (
            <div className="mt-2 flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="font-bold">
                  No. KK ini sudah dipakai oleh pendaftar lain:
                </p>
                <ul className="mt-1 list-disc pl-4 text-xs sm:text-sm">
                  {dupResult!.kk_duplicates.map((item) => (
                    <li key={item.queue_code}>
                      <strong>{item.nama_lengkap}</strong> (NIK {item.nik}, Kode {item.queue_code},{' '}
                      Status: {item.status_antrean})
                    </li>
                  ))}
                </ul>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 ring-1 ring-amber-300">
                  <input
                    type="checkbox"
                    checked={allowDuplicateKk}
                    onChange={(e) => setAllowDuplicateKk(e.target.checked)}
                    className="h-4 w-4 rounded accent-red-700"
                  />
                  Izinkan No. KK sama (pengecualian khusus)
                </label>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STEP 2A: DATA KTP */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg">
          <IdCard className="h-5 w-5 text-red-700" />
          2. Data KTP Pendaftar
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>NIK (16 Digit) *</span>
              <span
                className={`text-[11px] font-semibold ${
                  nikCheck.valid ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {form.nik.length}/16
              </span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              required
              value={form.nik}
              onChange={(e) => updateField('nik', e.target.value.replace(/\D+/g, '').slice(0, 16))}
              placeholder="35xxxxxxxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
            <p className={`mt-1 text-[11px] ${nikCheck.valid ? 'text-emerald-700' : 'text-slate-500'}`}>
              {nikCheck.hint}
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Nama Lengkap (Sesuai KTP) *
            </label>
            <input
              type="text"
              required
              value={form.nama_lengkap}
              onChange={(e) => updateField('nama_lengkap', e.target.value.toUpperCase())}
              placeholder="CONTOH: BUDI SANTOSO"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tempat Lahir</label>
            <input
              type="text"
              value={form.tempat_lahir}
              onChange={(e) => updateField('tempat_lahir', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tanggal Lahir</label>
            <input
              type="date"
              value={form.tanggal_lahir}
              onChange={(e) => updateField('tanggal_lahir', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Jenis Kelamin</label>
              <select
                value={form.jenis_kelamin}
                onChange={(e) => updateField('jenis_kelamin', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
              >
                <option value="">-- Pilih --</option>
                <option value="LAKI-LAKI">LAKI-LAKI</option>
                <option value="PEREMPUAN">PEREMPUAN</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Gol. Darah</label>
              <input
                type="text"
                maxLength={4}
                value={form.golongan_darah}
                onChange={(e) => updateField('golongan_darah', e.target.value.toUpperCase())}
                placeholder="- / A / B / O"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-700">Alamat Jalan / Dukuh</label>
            <input
              type="text"
              value={form.alamat}
              onChange={(e) => updateField('alamat', e.target.value.toUpperCase())}
              placeholder="CONTOH: DUSUN KRAJAN"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">RT</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                value={form.rt}
                onChange={(e) => updateField('rt', e.target.value.replace(/\D+/g, '').slice(0, 3))}
                placeholder="001"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-base sm:text-sm focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">RW</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                value={form.rw}
                onChange={(e) => updateField('rw', e.target.value.replace(/\D+/g, '').slice(0, 3))}
                placeholder="002"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-base sm:text-sm focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Dusun</label>
              <input
                type="text"
                value={form.dusun}
                onChange={(e) => updateField('dusun', e.target.value.toUpperCase())}
                placeholder="KRAJAN"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Desa / Kelurahan</label>
            <input
              type="text"
              value={form.desa_kelurahan}
              onChange={(e) => updateField('desa_kelurahan', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Kecamatan</label>
            <input
              type="text"
              value={form.kecamatan}
              onChange={(e) => updateField('kecamatan', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Kabupaten / Kota</label>
            <input
              type="text"
              value={form.kabupaten_kota}
              onChange={(e) => updateField('kabupaten_kota', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Provinsi</label>
            <input
              type="text"
              value={form.provinsi}
              onChange={(e) => updateField('provinsi', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Agama</label>
            <input
              type="text"
              value={form.agama}
              onChange={(e) => updateField('agama', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Status Perkawinan</label>
            <input
              type="text"
              value={form.status_perkawinan}
              onChange={(e) => updateField('status_perkawinan', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Pekerjaan</label>
            <input
              type="text"
              value={form.pekerjaan}
              onChange={(e) => updateField('pekerjaan', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Kewarganegaraan</label>
            <input
              type="text"
              value={form.kewarganegaraan}
              onChange={(e) => updateField('kewarganegaraan', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Berlaku Hingga</label>
            <input
              type="text"
              value={form.berlaku_hingga}
              onChange={(e) => updateField('berlaku_hingga', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* STEP 2B: DATA KARTU KELUARGA & ANGGOTA */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg">
          <Users className="h-5 w-5 text-red-700" />
          3. Data Kartu Keluarga (KK)
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>No. KK (16 Digit)</span>
              <span
                className={`text-[11px] font-semibold ${
                  form.no_kk.length === 16 ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                {form.no_kk.length}/16
              </span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={form.no_kk}
              onChange={(e) => updateField('no_kk', e.target.value.replace(/\D+/g, '').slice(0, 16))}
              placeholder="16 digit No. KK"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Nama Kepala Keluarga</label>
            <input
              type="text"
              value={form.nama_kepala_keluarga}
              onChange={(e) => updateField('nama_kepala_keluarga', e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hubungan Pendaftar dlm KK</label>
            <input
              type="text"
              value={form.hubungan_pendaftar_kk}
              onChange={(e) => updateField('hubungan_pendaftar_kk', e.target.value.toUpperCase())}
              placeholder="KEPALA KELUARGA / ISTRI / ANAK"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
            />
          </div>
        </div>

        <FamilyMembersTable
          members={form.anggota_keluarga}
          applicantNik={form.nik}
          onChange={(members: KkMember[]) =>
            setForm((prev) => ({
              ...prev,
              anggota_keluarga: members,
              jumlah_anggota_kk: members.length,
            }))
          }
        />
      </section>

      {/* STEP 3: DETAIL WAITING LIST GAS LPG */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg">
          <Flame className="h-5 w-5 text-red-700" />
          4. Data Waiting List Pembelian Gas LPG
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">No. HP / WhatsApp Warga</label>
            <input
              type="tel"
              inputMode="tel"
              value={form.no_hp}
              onChange={(e) => updateField('no_hp', e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Kategori Pengguna</label>
            <select
              value={form.kategori_pengguna}
              onChange={(e) =>
                updateField('kategori_pengguna', e.target.value as ApplicantRecord['kategori_pengguna'])
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            >
              {USER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Jenis Tabung LPG</label>
            <select
              value={form.jenis_tabung}
              onChange={(e) =>
                updateField('jenis_tabung', e.target.value as ApplicantRecord['jenis_tabung'])
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            >
              {LPG_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Jumlah Tabung</label>
            <input
              type="number"
              min={1}
              max={10}
              value={form.jumlah_tabung}
              onChange={(e) => updateField('jumlah_tabung', Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Status Antrean</label>
            <select
              value={form.status_antrean}
              onChange={(e) =>
                updateField('status_antrean', e.target.value as ApplicantRecord['status_antrean'])
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            >
              {QUEUE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Petugas / Manager Input</label>
            <input
              type="text"
              value={form.input_by}
              onChange={(e) => updateField('input_by', e.target.value)}
              placeholder="Nama Manager KDKMP"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-bold text-slate-700">Catatan Tambahan</label>
            <input
              type="text"
              value={form.catatan}
              onChange={(e) => updateField('catatan', e.target.value)}
              placeholder="Contoh: Titip di warung Pak RT / foto KTP buram sebagian"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* SUBMIT BAR */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur-md sm:static sm:rounded-2xl sm:border sm:p-4 sm:shadow-xs">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="hidden text-xs text-slate-500 sm:block">
            Data akan tersimpan aman secara antre (`LockService`) langsung ke Google Spreadsheet.
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-400 sm:w-auto"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan ke Google Spreadsheet...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                {editingRecord
                  ? 'Simpan Perubahan ke Spreadsheet'
                  : 'Simpan & Lanjut Warga Berikutnya'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* IMAGE ZOOM LIGHTBOX */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -right-2 -top-2 rounded-full bg-white p-2 text-slate-900 shadow-lg"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Preview dokumen"
              className="max-h-[86vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </form>
  );
}

interface PhotoUploadCardProps {
  title: string;
  subtitle: string;
  slot: ImageSlot | null;
  onSelectFile: (file: File | undefined) => void;
  onRotate: () => void;
  onClear: () => void;
  onZoom: () => void;
}

function PhotoUploadCard({
  title,
  subtitle,
  slot,
  onSelectFile,
  onRotate,
  onClear,
  onZoom,
}: PhotoUploadCardProps) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        {slot && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
            {slot.prepared.sizeKb} KB
          </span>
        )}
      </div>

      {slot ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
            <img
              src={slot.prepared.dataUrl}
              alt={title}
              className="h-48 w-full cursor-pointer object-contain"
              onClick={onZoom}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRotate}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Putar 90°
            </button>
            <button
              type="button"
              onClick={onZoom}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Expand className="h-3.5 w-3.5" />
              Perbesar
            </button>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white p-4 text-center">
          <p className="mb-3 text-xs font-medium text-slate-500">
            Pilih sumber foto dokumen:
          </p>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2.5 text-xs font-bold text-red-800 ring-1 ring-red-200 transition hover:bg-red-100">
              <Camera className="h-4 w-4" />
              Kamera HP
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  onSelectFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-200">
              <FolderOpen className="h-4 w-4" />
              Galeri / WA
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  onSelectFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
