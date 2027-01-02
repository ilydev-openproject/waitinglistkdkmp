'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eraser,
  Expand,
  FolderOpen,
  IdCard,
  Loader2,
  Minus,
  Plus,
  RotateCw,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { processImageInBrowser, type PreparedImage } from '@/lib/imageUtils';
import { runLocalOcrFallback } from '@/lib/localOcrFallback';
import { runPaddleOcr } from '@/lib/paddleOcr';
import type {
  ApplicantRecord,
  CrossCheckResult,
  DuplicateCheckResponse,
  HealthStatus,
  KkMember,
  OcrExtractionResponse,
} from '@/lib/types';
import {
  checkKtpKkDiscrepancies,
  checkVillageResidency,
  crossCheckKtpWithKk,
  LPG_TYPES,
  QUEUE_STATUSES,
  USER_CATEGORIES,
  validateNikInfo,
} from '@/lib/validators';
import { BoxSelect, type BoxSelectOption } from './BoxSelect';
import { CameraOcrScannerModal } from './CameraOcrScannerModal';
import { CekDesilWidget } from './CekDesilWidget';
import { DESIL_VALUES, getDesilMeta } from '@/lib/desil';
import { FamilyMembersTable } from './FamilyMembersTable';
import { LoadingProgressPopup } from './LoadingProgressPopup';

interface ImageSlot {
  originalDataUrl: string;
  rotation: number;
  prepared: PreparedImage;
}

type CardScanStatus = 'idle' | 'scanning' | 'done' | 'error';
type FormPhase = 'ktp' | 'desil' | 'kk';

interface ScanAndInputFormProps {
  health: HealthStatus;
  editingRecord: ApplicantRecord | null;
  onCancelEdit: () => void;
  onSavedSuccess: () => void;
}

const STATUS_OPTIONS: BoxSelectOption<ApplicantRecord['status_antrean']>[] = [
  { value: 'MENUNGGU', label: 'MENUNGGU', dotClass: 'bg-amber-500' },
  { value: 'TERVERIFIKASI', label: 'TERVERIFIKASI', dotClass: 'bg-blue-500' },
  { value: 'DIHUBUNGI', label: 'DIHUBUNGI', dotClass: 'bg-purple-500' },
  { value: 'SUDAH AMBIL', label: 'SUDAH AMBIL', dotClass: 'bg-emerald-500' },
  { value: 'DITOLAK', label: 'DITOLAK', dotClass: 'bg-[#CC2331]' },
];

function makeEmptyRecord(defaults: HealthStatus['defaults']): ApplicantRecord {
  return {
    input_by: '',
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
    desil: '',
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
  editingRecord,
  onCancelEdit,
  onSavedSuccess,
}: ScanAndInputFormProps) {
  const desaSlug = health.slug || 'pakem';
  const draftStorageKey = `kopdes_${desaSlug}_form_draft_v1`;
  const [phase, setPhase] = useState<FormPhase>('ktp');
  const [form, setForm] = useState<ApplicantRecord>(() =>
    makeEmptyRecord(health.defaults)
  );
  const [ktpSlot, setKtpSlot] = useState<ImageSlot | null>(null);
  const [kkSlot, setKkSlot] = useState<ImageSlot | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [cameraModalKind, setCameraModalKind] = useState<'ktp' | 'kk' | null>(null);

  const [ktpScanStatus, setKtpScanStatus] = useState<CardScanStatus>('idle');
  const [kkScanStatus, setKkScanStatus] = useState<CardScanStatus>('idle');
  const [ktpScanNote, setKtpScanNote] = useState('');
  const [kkScanNote, setKkScanNote] = useState('');

  const [showFullKtpDetails, setShowFullKtpDetails] = useState(false);
  const [crossCheck, setCrossCheck] = useState<CrossCheckResult | null>(null);
  const [kkMeta, setKkMeta] = useState<{
    alamat?: string;
    rt?: string;
    rw?: string;
    desa_kelurahan?: string;
  } | null>(null);
  const [ocrNotes, setOcrNotes] = useState<string>('');

  const [dupResult, setDupResult] = useState<DuplicateCheckResponse | null>(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const [allowDuplicateKk, setAllowDuplicateKk] = useState(false);
  const [allowNonResident, setAllowNonResident] = useState(false);
  const [allowKkMismatch, setAllowKkMismatch] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successInfo, setSuccessInfo] = useState<{
    queueCode: string;
    nama: string;
    sheetUrl: string;
  } | null>(null);

  const ktpScanReqId = useRef(0);
  const kkScanReqId = useRef(0);

  useEffect(() => {
    if (editingRecord) {
      setForm({
        ...editingRecord,
        anggota_keluarga: editingRecord.anggota_keluarga || [],
      });
      setPhase('ktp');
      setKtpSlot(null);
      setKkSlot(null);
      setKtpScanStatus('idle');
      setKkScanStatus('idle');
      setKtpScanNote('');
      setKkScanNote('');
      setCrossCheck(null);
      setKkMeta(null);
      setOcrNotes('');
      setAllowNonResident(false);
      setAllowKkMismatch(false);
      setErrorMsg('');
      setSuccessInfo(null);
      setShowFullKtpDetails(true);
    }
  }, [editingRecord]);

  useEffect(() => {
    if (editingRecord) return;
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setForm((prev) => ({
            ...prev,
            ...parsed,
          }));
        }
      }
    } catch {
      // ignore
    }
  }, [editingRecord, draftStorageKey]);

  useEffect(() => {
    if (editingRecord) return;
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(form));
    } catch {
      // ignore
    }
  }, [form, editingRecord, draftStorageKey]);

  useEffect(() => {
    if (!form.nik && form.anggota_keluarga.length === 0) {
      setCrossCheck(null);
      return;
    }
    if (form.nik.length === 16 && form.anggota_keluarga.length > 0) {
      const res = crossCheckKtpWithKk(form.nik, form.nama_lengkap, form.anggota_keluarga);
      setCrossCheck(res);
      if (res.matched_relation) {
        setForm((prev) =>
          prev.hubungan_pendaftar_kk
            ? prev
            : { ...prev, hubungan_pendaftar_kk: res.matched_relation }
        );
      }
    }
  }, [form.nik, form.nama_lengkap, form.anggota_keluarga]);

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
          desa: desaSlug,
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
        // ignore
      } finally {
        setCheckingDup(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [form.nik, form.no_kk, form.queue_code, health.sheet_configured, desaSlug]);

  const updateField = <K extends keyof ApplicantRecord>(key: K, value: ApplicantRecord[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const mergeExtraction = (kind: 'ktp' | 'kk', res: OcrExtractionResponse) => {
    if (kind === 'ktp') {
      setAllowNonResident(false);
    } else {
      setKkMeta({
        alamat: res.kk.alamat,
        rt: res.kk.rt,
        rw: res.kk.rw,
        desa_kelurahan: res.kk.desa_kelurahan,
      });
      setAllowKkMismatch(false);
    }

    setForm((prev) => {
      if (kind === 'ktp') {
        return {
          ...prev,
          nik: res.ktp.nik || prev.nik,
          nama_lengkap: res.ktp.nama_lengkap || prev.nama_lengkap,
          tempat_lahir: res.ktp.tempat_lahir || prev.tempat_lahir,
          tanggal_lahir: res.ktp.tanggal_lahir || prev.tanggal_lahir,
          jenis_kelamin: res.ktp.jenis_kelamin || prev.jenis_kelamin,
          golongan_darah: res.ktp.golongan_darah || prev.golongan_darah,
          alamat: res.ktp.alamat || prev.alamat,
          rt: res.ktp.rt || prev.rt,
          rw: res.ktp.rw || prev.rw,
          dusun: res.ktp.dusun || prev.dusun,
          desa_kelurahan:
            res.ktp.desa_kelurahan || prev.desa_kelurahan || health.defaults.desa || 'PAKEM',
          kecamatan: res.ktp.kecamatan || prev.kecamatan || health.defaults.kecamatan,
          kabupaten_kota: res.ktp.kabupaten_kota || prev.kabupaten_kota || health.defaults.kabupaten,
          provinsi: res.ktp.provinsi || prev.provinsi || health.defaults.provinsi,
          agama: res.ktp.agama || prev.agama,
          status_perkawinan: res.ktp.status_perkawinan || prev.status_perkawinan,
          pekerjaan: res.ktp.pekerjaan || prev.pekerjaan,
          kewarganegaraan: res.ktp.kewarganegaraan || prev.kewarganegaraan || 'WNI',
          berlaku_hingga: res.ktp.berlaku_hingga || prev.berlaku_hingga || 'SEUMUR HIDUP',
          ocr_source: res.source,
        };
      }

      const members =
        res.anggota_keluarga && res.anggota_keluarga.length > 0
          ? res.anggota_keluarga
          : prev.anggota_keluarga;

      return {
        ...prev,
        no_kk: res.kk.no_kk || prev.no_kk,
        nama_kepala_keluarga: res.kk.nama_kepala_keluarga || prev.nama_kepala_keluarga,
        hubungan_pendaftar_kk: res.kk.hubungan_pendaftar_kk || prev.hubungan_pendaftar_kk,
        alamat: prev.alamat || res.kk.alamat,
        rt: prev.rt || res.kk.rt,
        rw: prev.rw || res.kk.rw,
        dusun: prev.dusun || res.kk.dusun,
        desa_kelurahan: prev.desa_kelurahan || res.kk.desa_kelurahan || health.defaults.desa || 'PAKEM',
        kecamatan: prev.kecamatan || res.kk.kecamatan || health.defaults.kecamatan,
        kabupaten_kota: prev.kabupaten_kota || res.kk.kabupaten_kota || health.defaults.kabupaten,
        provinsi: prev.provinsi || res.kk.provinsi || health.defaults.provinsi,
        anggota_keluarga: members,
        jumlah_anggota_kk: members.length,
        ocr_source: res.source,
      };
    });

    if (res.notes) setOcrNotes(res.notes);
  };

  const runAutoScanForSlot = async (kind: 'ktp' | 'kk', dataUrl: string) => {
    const reqId =
      kind === 'ktp' ? ++ktpScanReqId.current : ++kkScanReqId.current;
    const setStatus = kind === 'ktp' ? setKtpScanStatus : setKkScanStatus;
    const setNote = kind === 'ktp' ? setKtpScanNote : setKkScanNote;
    const isCurrent = () =>
      kind === 'ktp' ? ktpScanReqId.current === reqId : kkScanReqId.current === reqId;

    setStatus('scanning');
    setNote('Membaca dokumen dengan AI OCR...');

    try {
      const res = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desa: desaSlug,
          ktp_image: kind === 'ktp' ? dataUrl : undefined,
          kk_image: kind === 'kk' ? dataUrl : undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | (OcrExtractionResponse & { error?: string })
        | null;

      if (!isCurrent()) return;
      if (res.ok && json?.ok) {
        mergeExtraction(kind, json);
        setStatus('done');
        if (kind === 'ktp') {
          setNote(
            json.ktp.nik
              ? `Terbaca AI • ${json.ktp.nama_lengkap || json.ktp.nik}`
              : 'Terbaca AI (cek NIK)'
          );
        } else {
          const count = json.anggota_keluarga?.length || 0;
          setNote(count > 0 ? `Terbaca AI • ${count} anggota` : 'Terbaca AI');
        }
        return;
      }
    } catch {
      // fallback to local Pure OCR below
    }

    if (!isCurrent()) return;
    setNote('AI sibuk, membaca dengan PP-OCRv6 lokal...');

    try {
      let result: OcrExtractionResponse;
      try {
        result = await runPaddleOcr(
          kind === 'ktp' ? dataUrl : null,
          kind === 'kk' ? dataUrl : null,
          (msg) => {
            if (isCurrent()) setNote(msg);
          }
        );
      } catch {
        result = await runLocalOcrFallback(
          kind === 'ktp' ? dataUrl : null,
          kind === 'kk' ? dataUrl : null,
          (msg) => {
            if (isCurrent()) setNote(msg);
          }
        );
      }

      if (!isCurrent()) return;
      mergeExtraction(kind, result);
      setStatus('done');
      if (kind === 'ktp') {
        setNote(
          result.ktp.nik
            ? `Terbaca OCR • ${result.ktp.nama_lengkap || result.ktp.nik}`
            : 'Terbaca OCR (cek NIK)'
        );
      } else {
        const count = result.anggota_keluarga?.length || 0;
        setNote(count > 0 ? `Terbaca OCR • ${count} anggota` : 'Terbaca OCR');
      }
    } catch (err) {
      if (!isCurrent()) return;
      const rawMsg = err instanceof Error ? err.message : String(err ?? '');
      setStatus('error');
      setNote(rawMsg || 'Gagal membaca foto dokumen.');
    }
  };

  const runLocalFallbackForSlot = async (kind: 'ktp' | 'kk', dataUrl: string) => {
    const reqId =
      kind === 'ktp' ? ++ktpScanReqId.current : ++kkScanReqId.current;
    const setStatus = kind === 'ktp' ? setKtpScanStatus : setKkScanStatus;
    const setNote = kind === 'ktp' ? setKtpScanNote : setKkScanNote;
    const isCurrent = () =>
      kind === 'ktp' ? ktpScanReqId.current === reqId : kkScanReqId.current === reqId;

    setStatus('scanning');
    setNote('Membaca PP-OCRv6 lokal...');

    try {
      let result: OcrExtractionResponse;
      try {
        result = await runPaddleOcr(
          kind === 'ktp' ? dataUrl : null,
          kind === 'kk' ? dataUrl : null,
          (msg) => {
            if (isCurrent()) setNote(msg);
          }
        );
      } catch {
        result = await runLocalOcrFallback(
          kind === 'ktp' ? dataUrl : null,
          kind === 'kk' ? dataUrl : null,
          (msg) => {
            if (isCurrent()) setNote(msg);
          }
        );
      }

      if (!isCurrent()) return;
      mergeExtraction(kind, result);
      setStatus('done');
      if (kind === 'ktp') {
        setNote(
          result.ktp.nik
            ? `Terbaca OCR • ${result.ktp.nama_lengkap || result.ktp.nik}`
            : 'Terbaca OCR (cek NIK)'
        );
      } else {
        const count = result.anggota_keluarga?.length || 0;
        setNote(count > 0 ? `Terbaca OCR • ${count} anggota` : 'Terbaca OCR');
      }
    } catch (err) {
      if (!isCurrent()) return;
      const rawMsg = err instanceof Error ? err.message : String(err ?? '');
      setStatus('error');
      setNote(rawMsg || 'Gagal membaca foto dengan Pure OCR.');
    }
  };

  const handleSelectImage = async (kind: 'ktp' | 'kk', file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setSuccessInfo(null);
    try {
      const originalDataUrl = await readAsDataUrl(file);
      const maxDim = kind === 'ktp' ? 1280 : 1500;
      const prepared = await processImageInBrowser(originalDataUrl, 0, maxDim, 0.8);
      const slot: ImageSlot = { originalDataUrl, rotation: 0, prepared };
      if (kind === 'ktp') setKtpSlot(slot);
      else setKkSlot(slot);

      void runAutoScanForSlot(kind, prepared.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleCameraCaptured = async (
    kind: 'ktp' | 'kk',
    dataUrl: string,
    ocr: OcrExtractionResponse
  ) => {
    setCameraModalKind(null);
    setErrorMsg('');
    setSuccessInfo(null);
    try {
      const maxDim = kind === 'ktp' ? 1280 : 1500;
      const prepared = await processImageInBrowser(dataUrl, 0, maxDim, 0.8);
      const slot: ImageSlot = { originalDataUrl: dataUrl, rotation: 0, prepared };
      if (kind === 'ktp') {
        setKtpSlot(slot);
        setKtpScanStatus('done');
        setKtpScanNote(
          ocr.ktp.nik
            ? `Auto-Capture • ${ocr.ktp.nama_lengkap || ocr.ktp.nik}`
            : 'Auto-Capture (cek NIK)'
        );
      } else {
        setKkSlot(slot);
        setKkScanStatus('done');
        const count = ocr.anggota_keluarga?.length || 0;
        setKkScanNote(count > 0 ? `Auto-Capture • ${count} anggota` : 'Auto-Capture');
      }
      mergeExtraction(kind, ocr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses hasil kamera.');
    }
  };

  const handleRotateImage = async (kind: 'ktp' | 'kk') => {
    const slot = kind === 'ktp' ? ktpSlot : kkSlot;
    if (!slot) return;
    const nextRot = (slot.rotation + 90) % 360;
    try {
      const maxDim = kind === 'ktp' ? 1280 : 1500;
      const prepared = await processImageInBrowser(slot.originalDataUrl, nextRot, maxDim, 0.8);
      const updated: ImageSlot = { ...slot, rotation: nextRot, prepared };
      if (kind === 'ktp') setKtpSlot(updated);
      else setKkSlot(updated);

      void runAutoScanForSlot(kind, prepared.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memutar foto.');
    }
  };

  const handleClearImage = (kind: 'ktp' | 'kk') => {
    if (kind === 'ktp') {
      ktpScanReqId.current++;
      setKtpSlot(null);
      setKtpScanStatus('idle');
      setKtpScanNote('');
      setAllowNonResident(false);
    } else {
      kkScanReqId.current++;
      setKkSlot(null);
      setKkScanStatus('idle');
      setKkScanNote('');
      setKkMeta(null);
      setAllowKkMismatch(false);
    }
  };

  const handleResetForm = () => {
    ktpScanReqId.current++;
    kkScanReqId.current++;
    setForm(makeEmptyRecord(health.defaults));
    setPhase('ktp');
    setKtpSlot(null);
    setKkSlot(null);
    setKtpScanStatus('idle');
    setKkScanStatus('idle');
    setKtpScanNote('');
    setKkScanNote('');
    setCrossCheck(null);
    setKkMeta(null);
    setOcrNotes('');
    setDupResult(null);
    setAllowDuplicateKk(false);
    setAllowNonResident(false);
    setAllowKkMismatch(false);
    setErrorMsg('');
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    if (editingRecord) onCancelEdit();
  };

  const validateKtpAndProceed = (nextPhase: 'desil' | 'kk' = 'desil') => {
    setErrorMsg('');
    if (ktpScanStatus === 'scanning') {
      setErrorMsg('Tunggu sebentar, Pure OCR masih membaca foto KTP...');
      return;
    }
    if (form.nik.length !== 16) {
      setErrorMsg('Validasi KTP: NIK wajib tepat 16 digit angka.');
      return;
    }
    if (!form.nama_lengkap.trim()) {
      setErrorMsg('Validasi KTP: Nama lengkap wajib diisi.');
      return;
    }
    if (dupResult?.nik_duplicate) {
      setErrorMsg('NIK ini sudah terdaftar di Google Spreadsheet. Periksa peringatan duplikat di atas.');
      return;
    }
    if (residencyCheck.status === 'non_resident' && !allowNonResident) {
      setErrorMsg(
        `Validasi KTP: ${residencyCheck.message} Periksa Desa/Kelurahan atau centang konfirmasi pada peringatan di bawah.`
      );
      return;
    }

    setPhase(nextPhase);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessInfo(null);

    if (!health.sheet_configured) {
      setErrorMsg(
        'Google Spreadsheet belum terhubung. Buka tab "Koneksi" untuk mengatur GAS_WEBAPP_URL.'
      );
      return;
    }

    if (form.nik.length !== 16) {
      setPhase('ktp');
      setErrorMsg('NIK wajib tepat 16 digit angka.');
      return;
    }
    if (!form.nama_lengkap.trim()) {
      setPhase('ktp');
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (residencyCheck.status === 'non_resident' && !allowNonResident) {
      setPhase('ktp');
      setErrorMsg(
        `Validasi KTP: ${residencyCheck.message} Centang konfirmasi pada Tahap 1 untuk melanjutkan.`
      );
      return;
    }
    if (form.no_kk && form.no_kk.length !== 16) {
      setErrorMsg('No. KK harus tepat 16 digit angka (atau kosongkan jika tidak memakai KK).');
      return;
    }
    if (ktpKkCheck?.status === 'mismatch' && !allowKkMismatch) {
      setErrorMsg(
        'Ditemukan ketidaksesuaian data KTP dengan KK. Periksa daftar perbedaan atau centang persetujuan sebelum menyimpan.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        desa: desaSlug,
        applicant: {
          ...form,
          input_by: '',
          jumlah_anggota_kk: form.anggota_keluarga.length,
        },
        ktp_base64: ktpSlot?.prepared.dataUrl || '',
        kk_base64: kkSlot?.prepared.dataUrl || '',
        allow_duplicate_kk: allowDuplicateKk,
      };

      const res = await fetch(`/api/applicants?desa=${encodeURIComponent(desaSlug)}`, {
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

      handleResetForm();
      onSavedSuccess();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setIsSaving(false);
    }
  };

  const renderDesilSection = () => (
    <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#F8F8FA] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Desil Cek Bansos (Opsional)
          </label>
          <p className="text-[11px] text-zinc-500">
            Desil 1–4 Hijau • Desil 5–6 Kuning • Desil 7–10 Merah
          </p>
        </div>
        <a
          href="https://cekbansos.kemensos.go.id/"
          target="_blank"
          rel="noreferrer"
          onClick={() => {
            const text = form.nama_lengkap || form.nik;
            if (text && typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(text).catch(() => {});
            }
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#141416] transition hover:bg-zinc-50"
        >
          Cek di Kemensos ↗
        </a>
      </div>

      <CekDesilWidget
        nik={form.nik}
        currentDesil={form.desil}
        autoLoad
        onDesilDetected={(desil) => updateField('desil', desil)}
      />

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => updateField('desil', '')}
          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
            !form.desil
              ? 'border-[#141416] bg-[#141416] text-white'
              : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
          }`}
        >
          Belum
        </button>
        {DESIL_VALUES.map((d) => {
          const meta = getDesilMeta(d);
          const active = form.desil === d;
          const activeCls =
            meta.tier === 'green'
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : meta.tier === 'yellow'
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-[#CC2331] bg-[#CC2331] text-white';
          const idleCls =
            meta.tier === 'green'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : meta.tier === 'yellow'
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-red-200 bg-red-50 text-[#CC2331] hover:bg-red-100';
          return (
            <button
              key={d}
              type="button"
              onClick={() => updateField('desil', d)}
              className={`min-w-[38px] rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition ${
                active ? activeCls : idleCls
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );

  const nikCheck = validateNikInfo(form.nik);
  const expectedDesa = health.defaults.desa || 'PAKEM';
  const residencyCheck = checkVillageResidency(form.desa_kelurahan, expectedDesa);
  const hasKkData = Boolean(
    kkMeta || form.anggota_keluarga.length > 0 || form.no_kk.trim() || kkSlot
  );
  const ktpKkCheck = hasKkData
    ? checkKtpKkDiscrepancies({
        ktp: {
          nik: form.nik,
          nama_lengkap: form.nama_lengkap,
          jenis_kelamin: form.jenis_kelamin,
          tanggal_lahir: form.tanggal_lahir,
          alamat: form.alamat,
          rt: form.rt,
          rw: form.rw,
          desa_kelurahan: form.desa_kelurahan,
        },
        kkMeta,
        members: form.anggota_keluarga,
      })
    : null;
  const ktpValid = form.nik.length === 16 && Boolean(form.nama_lengkap.trim());
  const secondaryDetailValues = [
    form.tempat_lahir,
    form.tanggal_lahir,
    form.jenis_kelamin,
    form.golongan_darah,
    form.kecamatan,
    form.kabupaten_kota,
    form.provinsi,
    form.agama,
    form.status_perkawinan,
    form.pekerjaan,
    form.kewarganegaraan,
    form.berlaku_hingga,
  ];
  const filledSecondaryCount = secondaryDetailValues.filter((v) =>
    Boolean(String(v || '').trim())
  ).length;

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-28 sm:pb-10">
      {/* SLEEK WIZARD STEP BAR */}
      <div className="kdkmp-card overflow-hidden p-1.5">
        <div className="grid grid-cols-3 gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setPhase('ktp')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 font-bold transition active:scale-[0.98] ${
              phase === 'ktp'
                ? 'bg-[#CC2331] text-white shadow-xs'
                : 'bg-[#F8F8FA] text-[#141416] hover:bg-zinc-100'
            }`}
          >
            <span
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                phase === 'ktp'
                  ? 'bg-white text-[#CC2331]'
                  : ktpValid
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 text-zinc-600'
              }`}
            >
              {ktpValid && phase !== 'ktp' ? <Check className="h-3 w-3" /> : '1'}
            </span>
            <span className="truncate">KTP</span>
          </button>

          <button
            type="button"
            onClick={() => validateKtpAndProceed('desil')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 font-bold transition active:scale-[0.98] ${
              phase === 'desil'
                ? 'bg-[#CC2331] text-white shadow-xs'
                : 'bg-[#F8F8FA] text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <span
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                phase === 'desil'
                  ? 'bg-white text-[#CC2331]'
                  : form.desil
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 text-zinc-600'
              }`}
            >
              {form.desil && phase !== 'desil' ? <Check className="h-3 w-3" /> : '2'}
            </span>
            <span className="truncate">Cek Desil</span>
          </button>

          <button
            type="button"
            onClick={() => validateKtpAndProceed('kk')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 font-bold transition active:scale-[0.98] ${
              phase === 'kk'
                ? 'bg-[#CC2331] text-white shadow-xs'
                : 'bg-[#F8F8FA] text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <span
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                phase === 'kk' ? 'bg-white text-[#CC2331]' : 'bg-zinc-200 text-zinc-600'
              }`}
            >
              3
            </span>
            <span className="truncate">KK &amp; LPG</span>
          </button>
        </div>

        {/* Smooth thin progress bar */}
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-100">
          <div
            className={`h-full rounded-full bg-[#CC2331] transition-all duration-300 ${
              phase === 'ktp' ? 'w-1/3' : phase === 'desil' ? 'w-2/3' : 'w-full'
            }`}
          />
        </div>
      </div>

      {/* EDITING BANNER */}
      {editingRecord && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div>
            Edit antrean <span className="font-mono font-bold">{editingRecord.queue_code}</span> —{' '}
            <strong>{editingRecord.nama_lengkap}</strong>
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
          >
            Batal Edit
          </button>
        </div>
      )}

      {/* SUCCESS BANNER */}
      {successInfo && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="flex-1 text-sm">
              <p className="font-extrabold">Tersimpan ke Google Spreadsheet</p>
              <p className="mt-0.5 text-emerald-800">
                <strong>{successInfo.nama}</strong> masuk antrean{' '}
                <span className="rounded-md bg-white px-2 py-0.5 font-mono font-bold text-emerald-900 ring-1 ring-emerald-200">
                  {successInfo.queueCode}
                </span>
                . Form siap untuk warga berikutnya.
              </p>
              {successInfo.sheetUrl && (
                <a
                  href={successInfo.sheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-bold text-emerald-800 underline hover:text-emerald-950"
                >
                  Lihat Google Spreadsheet →
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ERROR BANNER */}
      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CC2331]" />
          <div className="flex-1 font-medium">{errorMsg}</div>
          <button type="button" onClick={() => setErrorMsg('')} className="text-red-500 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ================= PHASE 1: KTP ================= */}
      {phase === 'ktp' && (
        <>
          <section className="kdkmp-card p-4 sm:p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F3] text-[#CC2331]">
                  <IdCard className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
                    Foto e-KTP Pendaftar
                  </h2>
                  <p className="text-[11px] text-zinc-500 sm:text-xs">
                    Pure OCR otomatis membaca foto begitu dipilih
                  </p>
                </div>
              </div>
              {(ktpSlot || kkSlot || form.nik || form.nama_lengkap) && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-[#F8F8FA] px-3 py-1.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>

            <PhotoUploadCard
              label="Foto e-KTP"
              hint="Arahkan kamera ke KTP — otomatis jepret saat NIK terbaca"
              icon={<IdCard className="h-6 w-6 text-zinc-400" />}
              slot={ktpSlot}
              scanStatus={ktpScanStatus}
              scanNote={ktpScanNote}
              onOpenCamera={() => setCameraModalKind('ktp')}
              onSelectFile={(file) => handleSelectImage('ktp', file)}
              onRotate={() => handleRotateImage('ktp')}
              onRetry={() => ktpSlot && void runAutoScanForSlot('ktp', ktpSlot.prepared.dataUrl)}
              onFallbackLocal={() =>
                ktpSlot && void runLocalFallbackForSlot('ktp', ktpSlot.prepared.dataUrl)
              }
              onClear={() => handleClearImage('ktp')}
              onZoom={() => ktpSlot && setLightboxUrl(ktpSlot.prepared.dataUrl)}
            />
          </section>

          {/* DUPLICATE NIK CHECK */}
          {(checkingDup || dupResult?.nik_duplicate) && (
            <section className="rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-sm text-amber-950">
              {checkingDup && (
                <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Mengecek duplikat NIK di Spreadsheet...
                </div>
              )}
              {dupResult?.nik_duplicate && (
                <div className="flex items-start gap-2.5 text-red-900">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CC2331]" />
                  <div>
                    <p className="text-sm font-bold">NIK Sudah Terdaftar!</p>
                    <p className="text-xs sm:text-sm">
                      {dupResult.nik_duplicate.via_kk_member
                        ? `NIK ini sudah tercatat di anggota KK kode ${dupResult.nik_duplicate.queue_code} (${dupResult.nik_duplicate.nama_lengkap}).`
                        : `Terdaftar atas nama ${dupResult.nik_duplicate.nama_lengkap} (${dupResult.nik_duplicate.queue_code}, status ${dupResult.nik_duplicate.status_antrean}).`}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* VERIFIKASI FIELD KTP */}
          <section className="kdkmp-card p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
                  Validasi Data KTP
                </h2>
                <p className="text-[11px] text-zinc-500 sm:text-xs">
                  NIK (16 digit) & Nama Lengkap wajib terisi sebelum lanjut ke KK.
                </p>
              </div>
              {ktpScanStatus === 'scanning' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-2.5 py-1 text-[11px] font-bold text-[#CC2331]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Membaca...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  <span>NIK Pendaftar *</span>
                  <span className={`tabular-nums ${nikCheck.valid ? 'text-emerald-600' : 'text-[#CC2331]'}`}>
                    {form.nik.length}/16 {nikCheck.valid ? '✓' : ''}
                  </span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  required
                  value={form.nik}
                  onChange={(e) =>
                    updateField('nik', e.target.value.replace(/\D+/g, '').slice(0, 16))
                  }
                  placeholder="16 digit NIK"
                  className="kdkmp-field font-mono text-base tabular-nums sm:text-sm"
                />
                <p className={`mt-1 text-[11px] ${nikCheck.valid ? 'text-emerald-600' : 'text-zinc-400'}`}>
                  {nikCheck.hint}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={form.nama_lengkap}
                  onChange={(e) => updateField('nama_lengkap', e.target.value.toUpperCase())}
                  placeholder="NAMA SESUAI KTP"
                  className="kdkmp-field text-base uppercase sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Alamat
                </label>
                <input
                  type="text"
                  value={form.alamat}
                  onChange={(e) => updateField('alamat', e.target.value.toUpperCase())}
                  placeholder="Dusun / Jalan"
                  className="kdkmp-field text-base uppercase sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    RT
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    value={form.rt}
                    onChange={(e) =>
                      updateField('rt', e.target.value.replace(/\D+/g, '').slice(0, 3))
                    }
                    placeholder="001"
                    className="kdkmp-field font-mono text-base tabular-nums sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    RW
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    value={form.rw}
                    onChange={(e) =>
                      updateField('rw', e.target.value.replace(/\D+/g, '').slice(0, 3))
                    }
                    placeholder="002"
                    className="kdkmp-field font-mono text-base tabular-nums sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Dusun
                  </label>
                  <input
                    type="text"
                    value={form.dusun}
                    onChange={(e) => updateField('dusun', e.target.value.toUpperCase())}
                    placeholder="KRAJAN"
                    className="kdkmp-field text-base uppercase sm:text-sm"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  <span>Desa / Kelurahan (Domisili KTP)</span>
                  {residencyCheck.status === 'resident' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 normal-case">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Warga Desa {residencyCheck.expectedDesa}
                    </span>
                  )}
                  {residencyCheck.status === 'non_resident' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#CC2331] normal-case">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Bukan Warga Desa {residencyCheck.expectedDesa}
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={form.desa_kelurahan}
                  onChange={(e) => {
                    setAllowNonResident(false);
                    updateField('desa_kelurahan', e.target.value.toUpperCase());
                  }}
                  placeholder={expectedDesa}
                  className={`kdkmp-field text-base uppercase sm:text-sm ${
                    residencyCheck.status === 'non_resident'
                      ? '!border-red-400 !bg-red-50/50 text-red-950 focus:!border-[#CC2331]'
                      : ''
                  }`}
                />
              </div>
            </div>

            {/* ALERT KTP BUKAN WARGA DESA */}
            {residencyCheck.status === 'non_resident' && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-red-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CC2331]" />
                <div className="flex-1">
                  <p className="text-sm font-extrabold text-[#CC2331]">
                    Peringatan: KTP Bukan Warga Desa {residencyCheck.expectedDesa}!
                  </p>
                  <p className="mt-0.5 text-xs text-red-900">
                    Desa/Kelurahan pada KTP tercatat{' '}
                    <strong>&ldquo;{residencyCheck.actualDesa}&rdquo;</strong>, bukan warga Desa{' '}
                    <strong>{residencyCheck.expectedDesa}</strong>. Periksa kembali foto KTP atau
                    konfirmasi jika memang diizinkan mendaftar.
                  </p>
                  <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-red-950 ring-1 ring-red-300">
                    <input
                      type="checkbox"
                      checked={allowNonResident}
                      onChange={(e) => setAllowNonResident(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#CC2331]"
                    />
                    Izinkan tetap lanjut (pengecualian warga luar Desa {residencyCheck.expectedDesa})
                  </label>
                </div>
              </div>
            )}

            {/* COLLAPSIBLE FULL KTP DETAILS */}
            <div className="mt-4 border-t border-zinc-100 pt-3.5">
              <button
                type="button"
                onClick={() => setShowFullKtpDetails((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl bg-[#F8F8FA] px-4 py-3 text-left transition hover:bg-zinc-100"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#141416]">
                    Detail Lengkap KTP & Wilayah
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-zinc-600 ring-1 ring-black/[0.06]">
                    {filledSecondaryCount}/{secondaryDetailValues.length}
                  </span>
                </div>
                {showFullKtpDetails ? (
                  <ChevronUp className="h-4 w-4 text-zinc-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-500" />
                )}
              </button>

              {showFullKtpDetails && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Tempat Lahir
                    </label>
                    <input
                      type="text"
                      value={form.tempat_lahir}
                      onChange={(e) => updateField('tempat_lahir', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Tanggal Lahir
                    </label>
                    <input
                      type="date"
                      value={form.tanggal_lahir}
                      onChange={(e) => updateField('tanggal_lahir', e.target.value)}
                      className="kdkmp-field text-base sm:text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Jenis Kelamin
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['LAKI-LAKI', 'PEREMPUAN'] as const).map((jk) => {
                          const active = form.jenis_kelamin === jk;
                          return (
                            <button
                              key={jk}
                              type="button"
                              onClick={() => updateField('jenis_kelamin', jk)}
                              className={`min-h-[46px] rounded-xl border px-2 text-xs font-bold transition active:scale-[0.98] ${
                                active
                                  ? 'border-[#CC2331] bg-[#FDF2F3] text-[#CC2331]'
                                  : 'border-[#E4E4E8] bg-[#F8F8FA] text-zinc-600 hover:bg-white'
                              }`}
                            >
                              {jk === 'LAKI-LAKI' ? 'Laki-Laki' : 'Perempuan'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Gol. Darah
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={form.golongan_darah}
                        onChange={(e) =>
                          updateField('golongan_darah', e.target.value.toUpperCase())
                        }
                        placeholder="-"
                        className="kdkmp-field text-base uppercase sm:text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Kecamatan
                    </label>
                    <input
                      type="text"
                      value={form.kecamatan}
                      onChange={(e) => updateField('kecamatan', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Kabupaten / Kota
                    </label>
                    <input
                      type="text"
                      value={form.kabupaten_kota}
                      onChange={(e) => updateField('kabupaten_kota', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Provinsi
                    </label>
                    <input
                      type="text"
                      value={form.provinsi}
                      onChange={(e) => updateField('provinsi', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Agama
                    </label>
                    <input
                      type="text"
                      value={form.agama}
                      onChange={(e) => updateField('agama', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Status Perkawinan
                    </label>
                    <input
                      type="text"
                      value={form.status_perkawinan}
                      onChange={(e) =>
                        updateField('status_perkawinan', e.target.value.toUpperCase())
                      }
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Pekerjaan
                    </label>
                    <input
                      type="text"
                      value={form.pekerjaan}
                      onChange={(e) => updateField('pekerjaan', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Kewarganegaraan
                    </label>
                    <input
                      type="text"
                      value={form.kewarganegaraan}
                      onChange={(e) => updateField('kewarganegaraan', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Berlaku Hingga
                    </label>
                    <input
                      type="text"
                      value={form.berlaku_hingga}
                      onChange={(e) => updateField('berlaku_hingga', e.target.value.toUpperCase())}
                      className="kdkmp-field text-base uppercase sm:text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* FROSTED BOTTOM BAR TAHAP 1 */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.06] bg-white/90 px-3.5 py-3 backdrop-blur-xl sm:static sm:rounded-2xl sm:border sm:p-4 sm:shadow-xs">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
              <div className="hidden items-center gap-2 text-xs sm:flex">
                <ReadinessChip label="NIK 16 digit" ok={form.nik.length === 16} />
                <ReadinessChip label="Nama KTP" ok={Boolean(form.nama_lengkap.trim())} />
                <ReadinessChip
                  label={`Warga ${residencyCheck.expectedDesa || 'PAKEM'}`}
                  ok={residencyCheck.status !== 'non_resident'}
                />
              </div>

              <button
                type="button"
                onClick={() => validateKtpAndProceed('desil')}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-6 text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(204,35,49,0.25)] transition hover:bg-[#B01B27] active:scale-[0.98] sm:w-auto sm:rounded-xl"
              >
                <span>Validasi KTP &amp; Cek Desil</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* ================= PHASE 2: CEK DESIL BANSOS ================= */}
      {phase === 'desil' && (
        <>
          <section className="kdkmp-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.05] bg-[#F8F8FA] px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-extrabold text-[#141416]">{form.nama_lengkap || '-'}</p>
                <p className="font-mono text-[11px] text-zinc-500">NIK: {form.nik || '-'}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhase('ktp')}
                className="rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"
              >
                Ubah KTP
              </button>
            </div>

            {renderDesilSection()}
          </section>

          {/* FROSTED BOTTOM BAR TAHAP 2 (DESIL) */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.06] bg-white/90 px-3.5 py-3 backdrop-blur-xl sm:static sm:rounded-2xl sm:border sm:p-4 sm:shadow-xs">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('ktp')}
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-4 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] sm:rounded-xl sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>

              <button
                type="button"
                onClick={() => {
                  setPhase('kk');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-6 text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(204,35,49,0.25)] transition hover:bg-[#B01B27] active:scale-[0.98] sm:flex-none sm:rounded-xl"
              >
                <span>Lanjut ke KK &amp; LPG</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* ================= PHASE 2: KK (OPSIONAL) & LPG ================= */}
      {phase === 'kk' && (
        <>
          {/* RINGKASAN KTP TERVALIDASI */}
          <section
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
              residencyCheck.status === 'non_resident'
                ? 'border-amber-300 bg-amber-50/90'
                : 'border-emerald-200/90 bg-emerald-50/80'
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  KTP Tervalidasi
                </span>
                {residencyCheck.status === 'non_resident' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-[#CC2331]">
                    <AlertTriangle className="h-3 w-3" />
                    Luar Desa {residencyCheck.expectedDesa} ({residencyCheck.actualDesa})
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-sm font-extrabold text-[#141416]">
                {form.nama_lengkap}
              </p>
              <p className="truncate font-mono text-xs text-zinc-600">
                {form.nik} {form.alamat ? `• ${form.alamat}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase('ktp')}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-zinc-800 shadow-2xs ring-1 ring-black/[0.08] transition hover:bg-zinc-50 active:scale-[0.97]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ubah
            </button>
          </section>

          {/* DATA KK (OPSIONAL) */}
          <section className="kdkmp-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F3] text-[#CC2331]">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
                      Kartu Keluarga (KK)
                    </h2>
                    <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-500">
                      Opsional
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 sm:text-xs">
                    Boleh dilewati jika warga hanya membawa KTP.
                  </p>
                </div>
              </div>
              {kkScanStatus === 'scanning' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-2.5 py-1 text-[11px] font-bold text-[#CC2331]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Membaca KK...
                </span>
              )}
            </div>

            <PhotoUploadCard
              label="Foto Kartu Keluarga (Opsional)"
              hint="Otomatis membaca No. KK & anggota keluarga"
              icon={<Users className="h-6 w-6 text-zinc-400" />}
              slot={kkSlot}
              scanStatus={kkScanStatus}
              scanNote={kkScanNote}
              onOpenCamera={() => setCameraModalKind('kk')}
              onSelectFile={(file) => handleSelectImage('kk', file)}
              onRotate={() => handleRotateImage('kk')}
              onRetry={() => kkSlot && void runAutoScanForSlot('kk', kkSlot.prepared.dataUrl)}
              onFallbackLocal={() =>
                kkSlot && void runLocalFallbackForSlot('kk', kkSlot.prepared.dataUrl)
              }
              onClear={() => handleClearImage('kk')}
              onZoom={() => kkSlot && setLightboxUrl(kkSlot.prepared.dataUrl)}
            />

            {(ocrNotes || crossCheck || ktpKkCheck) && (
              <div className="space-y-2">
                {ocrNotes && (
                  <div className="rounded-xl border border-zinc-200 bg-[#F8F8FA] px-3.5 py-2 text-xs text-zinc-600">
                    <strong className="text-[#141416]">Catatan OCR:</strong> {ocrNotes}
                  </div>
                )}

                {ktpKkCheck?.status === 'mismatch' ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-red-950">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CC2331]" />
                    <div className="flex-1">
                      <p className="text-sm font-extrabold text-[#CC2331]">
                        Ketidaksesuaian Data KTP dengan KK ({ktpKkCheck.issues.length} perbedaan)
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-red-900">
                        {ktpKkCheck.issues.map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                      <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-red-950 ring-1 ring-red-300">
                        <input
                          type="checkbox"
                          checked={allowKkMismatch}
                          onChange={(e) => setAllowKkMismatch(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#CC2331]"
                        />
                        Tetap simpan meskipun data KTP &amp; KK berbeda
                      </label>
                    </div>
                  </div>
                ) : ktpKkCheck?.status === 'matched' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      Data KTP &amp; KK sesuai
                      {ktpKkCheck.matched_relation ? ` (${ktpKkCheck.matched_relation})` : ''}. NIK,
                      identitas, dan data wilayah cocok.
                    </span>
                  </div>
                ) : crossCheck ? (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                      crossCheck.status === 'matched'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : crossCheck.status === 'warning' || crossCheck.status === 'mismatch'
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : 'border-zinc-200 bg-[#F8F8FA] text-zinc-600'
                    }`}
                  >
                    {crossCheck.message}
                  </div>
                ) : null}
              </div>
            )}

            {(checkingDup || (dupResult?.kk_duplicates?.length || 0) > 0) && (
              <div className="rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 text-sm text-amber-950">
                {checkingDup && (
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Mengecek No. KK di Spreadsheet...
                  </div>
                )}
                {(dupResult?.kk_duplicates?.length || 0) > 0 && (
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div className="flex-1">
                      <p className="text-sm font-bold">No. KK sudah dipakai pendaftar lain:</p>
                      <ul className="mt-1 list-disc pl-4 text-xs">
                        {dupResult!.kk_duplicates.map((item) => (
                          <li key={item.queue_code}>
                            <strong>{item.nama_lengkap}</strong> (NIK {item.nik}, {item.queue_code},{' '}
                            {item.status_antrean}
                            {(item.monthly_pickups || 0) > 0
                              ? ` • Sudah ambil ${item.monthly_pickups}x bln ini`
                              : ''}
                            )
                          </li>
                        ))}
                      </ul>
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 ring-1 ring-amber-300">
                        <input
                          type="checkbox"
                          checked={allowDuplicateKk}
                          onChange={(e) => setAllowDuplicateKk(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#CC2331]"
                        />
                        Izinkan No. KK sama (pengecualian khusus)
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  <span>No. KK</span>
                  <span className={`tabular-nums ${form.no_kk.length === 16 ? 'text-emerald-600' : 'text-zinc-400'}`}>
                    {form.no_kk.length}/16
                  </span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={form.no_kk}
                  onChange={(e) =>
                    updateField('no_kk', e.target.value.replace(/\D+/g, '').slice(0, 16))
                  }
                  placeholder="16 digit (opsional)"
                  className="kdkmp-field font-mono text-base tabular-nums sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Kepala Keluarga
                </label>
                <input
                  type="text"
                  value={form.nama_kepala_keluarga}
                  onChange={(e) => updateField('nama_kepala_keluarga', e.target.value.toUpperCase())}
                  placeholder="Opsional"
                  className="kdkmp-field text-base uppercase sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Hubungan dlm KK
                </label>
                <input
                  type="text"
                  value={form.hubungan_pendaftar_kk}
                  onChange={(e) => updateField('hubungan_pendaftar_kk', e.target.value.toUpperCase())}
                  placeholder="KEPALA / ISTRI"
                  className="kdkmp-field text-base uppercase sm:text-sm"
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

          {/* KEBUTUHAN GAS LPG & KONTAK */}
          <section className="kdkmp-card space-y-4 p-4 sm:p-5">
            <div>
              <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
                Kebutuhan Gas LPG & Kontak
              </h2>
              <p className="text-[11px] text-zinc-500 sm:text-xs">
                Ketuk kotak pilihan sesuai kebutuhan warga.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  No. HP / WhatsApp Warga
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={form.no_hp}
                  onChange={(e) => updateField('no_hp', e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="kdkmp-field text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Jumlah Tabung
                </label>
                <div className="inline-flex h-[46px] items-center rounded-2xl border border-[#E4E4E8] bg-[#F8F8FA] p-1">
                  <button
                    type="button"
                    onClick={() => updateField('jumlah_tabung', Math.max(1, form.jumlah_tabung - 1))}
                    className="flex h-9 w-10 items-center justify-center rounded-xl bg-white text-[#141416] shadow-2xs ring-1 ring-black/[0.05] transition active:scale-[0.95]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-base font-extrabold tabular-nums text-[#141416]">
                    {form.jumlah_tabung}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateField('jumlah_tabung', Math.min(10, form.jumlah_tabung + 1))}
                    className="flex h-9 w-10 items-center justify-center rounded-xl bg-white text-[#141416] shadow-2xs ring-1 ring-black/[0.05] transition active:scale-[0.95]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Kategori Box Cards */}
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Kategori Pengguna
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {USER_CATEGORIES.map((cat) => {
                  const active = form.kategori_pengguna === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => updateField('kategori_pengguna', cat)}
                      className={`flex min-h-[46px] items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition active:scale-[0.98] ${
                        active
                          ? 'border-[#CC2331] bg-[#FDF2F3] text-[#CC2331] ring-1 ring-[#CC2331]/15'
                          : 'border-[#E4E4E8] bg-[#F8F8FA] text-zinc-700 hover:bg-white'
                      }`}
                    >
                      <span>{cat}</span>
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-md border ${
                          active
                            ? 'border-[#CC2331] bg-[#CC2331] text-white'
                            : 'border-zinc-300 bg-white'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jenis Tabung Box Cards */}
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Jenis Tabung LPG
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {LPG_TYPES.map((type) => {
                  const active = form.jenis_tabung === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => updateField('jenis_tabung', type)}
                      className={`flex min-h-[46px] items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition active:scale-[0.98] ${
                        active
                          ? 'border-[#141416] bg-[#141416] text-white shadow-xs'
                          : 'border-[#E4E4E8] bg-[#F8F8FA] text-zinc-700 hover:bg-white'
                      }`}
                    >
                      <span>{type}</span>
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-md border ${
                          active
                            ? 'border-white bg-white text-[#141416]'
                            : 'border-zinc-300 bg-white'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Status Antrean
                </label>
                <BoxSelect
                  value={form.status_antrean}
                  options={STATUS_OPTIONS.filter((o) => QUEUE_STATUSES.includes(o.value))}
                  onChange={(val) => updateField('status_antrean', val)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Catatan
                </label>
                <input
                  type="text"
                  value={form.catatan}
                  onChange={(e) => updateField('catatan', e.target.value)}
                  placeholder="Opsional..."
                  className="kdkmp-field text-base sm:text-sm"
                />
              </div>
            </div>
          </section>

          {/* FROSTED BOTTOM BAR TAHAP 3 (KK & LPG) */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.06] bg-white/90 px-3.5 py-3 backdrop-blur-xl sm:static sm:rounded-2xl sm:border sm:p-4 sm:shadow-xs">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('desil')}
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-4 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] sm:rounded-xl sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>

              <button
                type="submit"
                disabled={isSaving || kkScanStatus === 'scanning'}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(5,150,105,0.25)] transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-zinc-300 sm:flex-none sm:rounded-xl"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {editingRecord ? 'Simpan Perubahan' : 'Simpan ke Spreadsheet'}
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}

      {/* LIGHTBOX */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -right-2 -top-2 rounded-full bg-white p-2 text-[#141416] shadow-lg"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Preview dokumen"
              className="max-h-[86vh] w-auto rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      {/* POPUP LOADING > 3 DETIK */}
      <LoadingProgressPopup
        active={isSaving || ktpScanStatus === 'scanning' || kkScanStatus === 'scanning'}
        kind={isSaving ? 'upload' : 'scan'}
        title={
          isSaving
            ? ktpSlot || kkSlot
              ? 'Mengunggah Foto & Menyimpan Data'
              : 'Menyimpan Data ke Spreadsheet'
            : ktpScanStatus === 'scanning'
              ? 'Membaca Foto e-KTP'
              : 'Membaca Foto Kartu Keluarga'
        }
        subtitle={
          isSaving
            ? ktpSlot || kkSlot
              ? 'Mengarsipkan foto ke Google Drive dan mencatat data antrean ke Google Spreadsheet...'
              : 'Mengirim dan mencatat data antrean warga ke Google Spreadsheet...'
            : ktpScanStatus === 'scanning'
              ? 'Pure OCR sedang membaca NIK, nama lengkap, alamat, dan wilayah desa pada KTP...'
              : 'Pure OCR sedang mengekstrak No. KK dan tabel daftar anggota keluarga...'
        }
        delayMs={3000}
        secondaryAction={null}
      />

      <CameraOcrScannerModal
        open={Boolean(cameraModalKind)}
        mode={cameraModalKind || 'ktp'}
        desaSlug={desaSlug}
        onClose={() => setCameraModalKind(null)}
        onCaptured={({ dataUrl, ocr }) => {
          if (cameraModalKind) {
            void handleCameraCaptured(cameraModalKind, dataUrl, ocr);
          }
        }}
        onFallbackFileSelect={(file) => {
          if (cameraModalKind) {
            void handleSelectImage(cameraModalKind, file);
          }
        }}
      />
    </form>
  );
}

function ReadinessChip({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
        ok
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-zinc-200 bg-[#F8F8FA] text-zinc-500'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-zinc-300'}`} />
      {label}
    </span>
  );
}

interface PhotoUploadCardProps {
  label: string;
  hint: string;
  icon: React.ReactNode;
  slot: ImageSlot | null;
  scanStatus: CardScanStatus;
  scanNote: string;
  onOpenCamera: () => void;
  onSelectFile: (file: File | undefined) => void;
  onRotate: () => void;
  onRetry: () => void;
  onFallbackLocal: () => void;
  onClear: () => void;
  onZoom: () => void;
}

function PhotoUploadCard({
  label,
  hint,
  icon,
  slot,
  scanStatus,
  scanNote,
  onOpenCamera,
  onSelectFile,
  onRotate,
  onRetry,
  onFallbackLocal,
  onClear,
  onZoom,
}: PhotoUploadCardProps) {
  return (
    <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-3">
      {slot ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
            <img
              src={slot.prepared.dataUrl}
              alt={label}
              onClick={onZoom}
              className="h-48 w-full cursor-pointer object-contain sm:h-52"
            />
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
              {slot.prepared.sizeKb} KB
            </span>
            {scanStatus === 'scanning' && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-[2px]">
                <span className="inline-flex items-center gap-2 rounded-2xl border border-[#CC2331]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#CC2331] shadow-md">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {scanNote || 'Membaca otomatis...'}
                </span>
              </div>
            )}
            <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={onRotate}
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#141416] shadow-md ring-1 ring-black/[0.08] backdrop-blur-xs transition active:scale-[0.96]"
              >
                <RotateCw className="h-3 w-3" />
                Putar
              </button>
              <button
                type="button"
                onClick={onZoom}
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#141416] shadow-md ring-1 ring-black/[0.08] backdrop-blur-xs transition active:scale-[0.96]"
              >
                <Expand className="h-3 w-3" />
                Zoom
              </button>
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center justify-center rounded-full bg-white/95 p-1.5 text-red-600 shadow-md ring-1 ring-red-200 backdrop-blur-xs transition active:scale-[0.96]"
                title="Hapus foto"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {scanStatus === 'done' && scanNote && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="truncate">{scanNote}</span>
            </div>
          )}

          {scanStatus === 'error' && scanNote && (
            <div className="space-y-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
              <p className="break-words leading-relaxed">{scanNote}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onFallbackLocal || onRetry}
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#CC2331] ring-1 ring-red-200 hover:bg-red-100"
                >
                  Coba Lagi OCR
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-5 text-center">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F5F5F7]">
            {icon}
          </div>
          <p className="text-xs font-bold text-[#141416]">{label}</p>
          <p className="mb-3.5 mt-0.5 text-[11px] text-zinc-400">{hint}</p>

          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={onOpenCamera}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#CC2331] px-3 text-xs font-bold text-white shadow-[0_4px_12px_rgba(204,35,49,0.2)] transition hover:bg-[#B01B27] active:scale-[0.97]"
            >
              <Camera className="h-4 w-4" />
              Kamera (Auto)
            </button>
            <label className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-[#F8F8FA] px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-100 active:scale-[0.97]">
              <FolderOpen className="h-4 w-4 text-zinc-500" />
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
