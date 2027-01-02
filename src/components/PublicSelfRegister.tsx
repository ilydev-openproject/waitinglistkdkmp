'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileImage,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CekDesilWidget } from './CekDesilWidget';
import { DocumentScanCamera } from './DocumentScanCamera';
import { LoadingProgressPopup } from './LoadingProgressPopup';
import { processImageInBrowser } from '@/lib/imageUtils';
import {
  scanKkImage,
  scanKtpImage,
  type KkScanResult,
  type KtpScanResult,
} from '@/lib/paddleOcr';
import { normalizeDesil } from '@/lib/desil';
import {
  checkKtpKkDiscrepancies,
  checkVillageResidency,
  digitsOnly,
  isValid16Digit,
  normalizePhone,
  upperText,
  validateNikInfo,
} from '@/lib/validators';
import type { KkFields, KkMember, KtpFields } from '@/lib/types';

export interface PublicVillageInfo {
  slug: string;
  kopdes_name: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  locked: boolean;
  sheet_configured: boolean;
  gemini_configured: boolean;
}

interface RegistrationReceipt {
  queue_code: string;
  registered_at: string;
  nik: string;
  nama_lengkap: string;
  no_kk: string;
  no_hp: string;
  alamat: string;
  rt: string;
  rw: string;
  desa_kelurahan: string;
  desil: string;
}

type Step = 1 | 2 | 3 | 4;

interface SavedDraft {
  step: Step;
  nik: string;
  desil: string;
  desilChecked: boolean;
  noWa: string;
  ktpDataUrl: string;
  kkDataUrl: string;
  namaLengkap: string;
  noKk: string;
  alamat: string;
  rt: string;
  rw: string;
  ktpFields: KtpFields | null;
  kkFields: KkFields | null;
  members: KkMember[];
  ocrSource: string;
}

interface PublicDesilBanner {
  isPriority: boolean;
  badgeText: string;
  title: string;
  description: string;
  cardClass: string;
  badgeClass: string;
  iconClass: string;
}

function getPublicDesilBanner(rawDesil: string): PublicDesilBanner {
  const clean = normalizeDesil(rawDesil);
  const num = clean ? parseInt(clean, 10) : 0;

  if (num >= 1 && num <= 4) {
    return {
      isPriority: true,
      badgeText: `DESIL ${num} • PRIORITAS ANTREAN`,
      title: 'Anda masuk prioritas antrean',
      description:
        'Selamat! Berdasarkan hasil cek desil Kemensos, Anda termasuk kategori prioritas antrean Koperasi.',
      cardClass: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white text-emerald-950',
      badgeClass: 'bg-emerald-600 text-white',
      iconClass: 'bg-emerald-100 text-emerald-700',
    };
  }

  if (num >= 6 && num <= 10) {
    return {
      isPriority: false,
      badgeText: `DESIL ${num} • WAITING LIST`,
      title: 'Anda masuk ke waiting list',
      description:
        'Berdasarkan hasil cek desil Kemensos, pendaftaran Anda tetap diterima dan masuk ke daftar waiting list Koperasi.',
      cardClass: 'border-amber-200 bg-gradient-to-br from-amber-50 to-white text-amber-950',
      badgeClass: 'bg-amber-600 text-white',
      iconClass: 'bg-amber-100 text-amber-700',
    };
  }

  if (num === 5) {
    return {
      isPriority: false,
      badgeText: 'DESIL 5 • WAITING LIST',
      title: 'Anda masuk ke waiting list',
      description:
        'Pendaftaran Anda tetap diterima dan masuk ke daftar waiting list untuk verifikasi pengurus Koperasi.',
      cardClass: 'border-amber-200 bg-gradient-to-br from-amber-50 to-white text-amber-950',
      badgeClass: 'bg-amber-600 text-white',
      iconClass: 'bg-amber-100 text-amber-700',
    };
  }

  return {
    isPriority: false,
    badgeText: 'MENUNGGU VERIFIKASI • WAITING LIST',
    title: 'Anda masuk ke waiting list',
    description:
      'Data desil belum ditemukan / dilewati. Anda tetap dapat mendaftar dan akan masuk ke waiting list untuk diverifikasi pengurus Koperasi.',
    cardClass: 'border-zinc-200 bg-gradient-to-br from-zinc-50 to-white text-zinc-900',
    badgeClass: 'bg-zinc-700 text-white',
    iconClass: 'bg-zinc-200 text-zinc-700',
  };
}

function formatTanggalIndo(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toLocaleDateString('id-ID');
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatJamIndo(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PublicSelfRegister({ village }: { village: PublicVillageInfo }) {
  const [showWelcome, setShowWelcome] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [step, setStep] = useState<Step>(1);

  // Step 1: Cek Desil
  const [nik, setNik] = useState('');
  const [desil, setDesil] = useState('');
  const [desilChecked, setDesilChecked] = useState(false);

  // Step 2: WhatsApp
  const [noWa, setNoWa] = useState('');

  // Step 3: KTP & KK + Data Diri
  const [ktpDataUrl, setKtpDataUrl] = useState('');
  const [kkDataUrl, setKkDataUrl] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [noKk, setNoKk] = useState('');
  const [alamat, setAlamat] = useState('');
  const [rt, setRt] = useState('');
  const [rw, setRw] = useState('');
  const [ktpFields, setKtpFields] = useState<KtpFields | null>(null);
  const [kkFields, setKkFields] = useState<KkFields | null>(null);
  const [members, setMembers] = useState<KkMember[]>([]);
  const [ocrSource, setOcrSource] = useState('mandiri');
  const [scanningOcr, setScanningOcr] = useState(false);
  const [scanTarget, setScanTarget] = useState<'ktp' | 'kk' | null>(null);
  const [ocrMsg, setOcrMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Submission / UI
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const ktpGalleryRef = useRef<HTMLInputElement>(null);
  const kkGalleryRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Simpan draf pendaftaran (termasuk foto KTP/KK) agar tidak hilang saat reload
  const draftKey = `kdkmp_selfregister_draft_${village.slug}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw) as Partial<SavedDraft>;
        if (d && typeof d === 'object') {
          if (d.step && d.step >= 1 && d.step <= 3) setStep(d.step);
          if (typeof d.nik === 'string') setNik(d.nik);
          if (typeof d.desil === 'string') setDesil(d.desil);
          if (typeof d.desilChecked === 'boolean') setDesilChecked(d.desilChecked);
          if (typeof d.noWa === 'string') setNoWa(d.noWa);
          if (typeof d.ktpDataUrl === 'string') setKtpDataUrl(d.ktpDataUrl);
          if (typeof d.kkDataUrl === 'string') setKkDataUrl(d.kkDataUrl);
          if (typeof d.namaLengkap === 'string') setNamaLengkap(d.namaLengkap);
          if (typeof d.noKk === 'string') setNoKk(d.noKk);
          if (typeof d.alamat === 'string') setAlamat(d.alamat);
          if (typeof d.rt === 'string') setRt(d.rt);
          if (typeof d.rw === 'string') setRw(d.rw);
          if (d.ktpFields) setKtpFields(d.ktpFields);
          if (d.kkFields) setKkFields(d.kkFields);
          if (Array.isArray(d.members)) setMembers(d.members);
          if (typeof d.ocrSource === 'string') setOcrSource(d.ocrSource);
          setShowWelcome(false);
        }
      }
    } catch {
      // abaikan draf rusak
    }
    setHydrated(true);
  }, [draftKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (receipt || step === 4) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      const draft: SavedDraft = {
        step,
        nik,
        desil,
        desilChecked,
        noWa,
        ktpDataUrl,
        kkDataUrl,
        namaLengkap,
        noKk,
        alamat,
        rt,
        rw,
        ktpFields,
        kkFields,
        members,
        ocrSource,
      };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // Kuota penuh: simpan tanpa foto agar data teks tetap aman
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({ ...draft, ktpDataUrl: '', kkDataUrl: '' }),
        );
      }
    } catch {
      // abaikan bila storage tidak tersedia
    }
  }, [
    hydrated,
    draftKey,
    receipt,
    step,
    nik,
    desil,
    desilChecked,
    noWa,
    ktpDataUrl,
    kkDataUrl,
    namaLengkap,
    noKk,
    alamat,
    rt,
    rw,
    ktpFields,
    kkFields,
    members,
    ocrSource,
  ]);

  const cleanNik = digitsOnly(nik);
  const cleanWa = normalizePhone(noWa);
  const isWaValid = /^08\d{8,12}$/.test(cleanWa);
  const nikInfo = useMemo(() => validateNikInfo(cleanNik), [cleanNik]);
  const desilBanner = useMemo(() => getPublicDesilBanner(desil), [desil]);

  // Validasi domisili desa dari hasil scan KTP/KK
  const detectedDesa = upperText(ktpFields?.desa_kelurahan || kkFields?.desa_kelurahan || '');
  const residencyCheck = useMemo(
    () => checkVillageResidency(detectedDesa, village.desa),
    [detectedDesa, village.desa]
  );

  // Cek apakah NIK di KTP berbeda dengan NIK yang dicek Desil
  const scannedKtpNik = digitsOnly(ktpFields?.nik || '');
  const nikMismatch =
    isValid16Digit(cleanNik) && isValid16Digit(scannedKtpNik) && scannedKtpNik !== cleanNik;

  // Blokir tombol bila ada pelanggaran validasi keras (desa tidak cocok / NIK beda)
  const hasHardValidationBlock = residencyCheck.status === 'non_resident' || nikMismatch;
  const isStep3Valid = Boolean(
    ktpDataUrl &&
      kkDataUrl &&
      !hasHardValidationBlock &&
      namaLengkap.trim().length >= 3 &&
      isValid16Digit(digitsOnly(noKk)) &&
      digitsOnly(rt) &&
      digitsOnly(rw)
  );

  // Cek kecocokan silang KTP & KK
  const ktpKkCheck = useMemo(
    () =>
      checkKtpKkDiscrepancies({
        ktp: {
          nik: scannedKtpNik || cleanNik,
          nama_lengkap: namaLengkap,
          jenis_kelamin: ktpFields?.jenis_kelamin || '',
          tanggal_lahir: ktpFields?.tanggal_lahir || '',
          alamat,
          rt,
          rw,
          desa_kelurahan: detectedDesa || village.desa,
        },
        kkMeta: kkFields
          ? {
              alamat: kkFields.alamat,
              rt: kkFields.rt,
              rw: kkFields.rw,
              desa_kelurahan: kkFields.desa_kelurahan,
            }
          : null,
        members,
      }),
    [scannedKtpNik, cleanNik, namaLengkap, ktpFields, alamat, rt, rw, detectedDesa, village.desa, kkFields, members]
  );
  const extraOcrData = useMemo<Record<string, unknown>>(() => {
    const ktp = ktpFields;
    const kk = kkFields;
    return {
      tempat_lahir: ktp?.tempat_lahir || '',
      tanggal_lahir: ktp?.tanggal_lahir || '',
      jenis_kelamin: ktp?.jenis_kelamin || '',
      golongan_darah: ktp?.golongan_darah || '',
      dusun: ktp?.dusun || kk?.dusun || '',
      desa_kelurahan: ktp?.desa_kelurahan || kk?.desa_kelurahan || village.desa,
      kecamatan: ktp?.kecamatan || kk?.kecamatan || village.kecamatan,
      kabupaten_kota: ktp?.kabupaten_kota || kk?.kabupaten_kota || village.kabupaten,
      provinsi: ktp?.provinsi || kk?.provinsi || village.provinsi,
      agama: ktp?.agama || '',
      status_perkawinan: ktp?.status_perkawinan || '',
      pekerjaan: ktp?.pekerjaan || '',
      kewarganegaraan: ktp?.kewarganegaraan || 'WNI',
      berlaku_hingga: ktp?.berlaku_hingga || 'SEUMUR HIDUP',
      nama_kepala_keluarga: kk?.nama_kepala_keluarga || '',
    };
  }, [ktpFields, kkFields, village]);

  const scrollTopSmooth = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const applyKtp = (dataUrl: string, ktp: KtpFields, source = 'ppocrv6-local') => {
    setKtpDataUrl(dataUrl);
    setKtpFields(ktp);
    setOcrSource(source);
    if (ktp.nama_lengkap) setNamaLengkap(upperText(ktp.nama_lengkap));
    if (ktp.alamat) setAlamat(upperText(ktp.alamat));
    if (ktp.rt) setRt(digitsOnly(ktp.rt).slice(0, 3));
    if (ktp.rw) setRw(digitsOnly(ktp.rw).slice(0, 3));
    setErrorMsg('');
    setOcrMsg({
      ok: true,
      text: 'KTP terbaca otomatis. Periksa kembali data sebelum mengirim.',
    });
  };

  const applyKk = (
    dataUrl: string,
    kk: KkFields,
    anggota: KkMember[],
    source = 'ppocrv6-local'
  ) => {
    setKkDataUrl(dataUrl);
    setKkFields(kk);
    setOcrSource(source);
    if (kk.no_kk) setNoKk(digitsOnly(kk.no_kk));
    if (kk.alamat && !ktpFields?.alamat) setAlamat((prev) => prev || upperText(kk.alamat));
    if (kk.rt && !ktpFields?.rt) setRt((prev) => prev || digitsOnly(kk.rt).slice(0, 3));
    if (kk.rw && !ktpFields?.rw) setRw((prev) => prev || digitsOnly(kk.rw).slice(0, 3));
    if (anggota.length > 0) setMembers(anggota);
    setErrorMsg('');
    setOcrMsg({
      ok: true,
      text: 'KK terbaca otomatis. Periksa kembali data sebelum mengirim.',
    });
  };

  const scanDocumentFast = async (kind: 'ktp' | 'kk', dataUrl: string) => {
    setScanningOcr(true);
    setErrorMsg('');
    setOcrMsg(null);
    if (kind === 'ktp') setKtpDataUrl(dataUrl);
    else setKkDataUrl(dataUrl);

    try {
      // Jalur cepat: Gemini OCR server (0 MB download, ~1-2 detik)
      if (village.gemini_configured) {
        try {
          const res = await fetch('/api/public/ocr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              desa: village.slug,
              ktp_image: kind === 'ktp' ? dataUrl : undefined,
              kk_image: kind === 'kk' ? dataUrl : undefined,
            }),
          });
          const data = await res.json();
          if (res.ok && data?.ok) {
            if (kind === 'ktp') {
              const ktp = (data.ktp || {}) as KtpFields;
              applyKtp(dataUrl, ktp, String(data.source || 'gemini'));
              if (!ktp.nama_lengkap) {
                setOcrMsg({
                  ok: false,
                  text: 'Foto KTP terambil, tetapi nama belum terbaca jelas. Silakan lengkapi manual.',
                });
              }
            } else {
              const kk = (data.kk || {}) as KkFields;
              const anggota = Array.isArray(data.anggota_keluarga)
                ? (data.anggota_keluarga as KkMember[])
                : [];
              applyKk(dataUrl, kk, anggota, String(data.source || 'gemini'));
              if (!kk.no_kk) {
                setOcrMsg({
                  ok: false,
                  text: 'Foto KK terambil, tetapi No. KK belum terbaca jelas. Silakan lengkapi manual.',
                });
              }
            }
            return;
          }
        } catch {
          // Lanjut ke fallback PP-OCRv6 lokal
        }
      }

      // Fallback: PP-OCRv6 lokal di browser
      if (kind === 'ktp') {
        const result = await scanKtpImage(dataUrl);
        applyKtp(dataUrl, result.ktp, 'ppocrv6-local');
        if (!result.ready) {
          setOcrMsg({
            ok: false,
            text: result.ktp.nama_lengkap
              ? 'Sebagian data KTP terbaca. Mohon lengkapi sisanya secara manual.'
              : 'Foto KTP terambil, tapi teks belum terbaca lengkap. Periksa dan lengkapi data manual.',
          });
        }
      } else {
        const result = await scanKkImage(dataUrl);
        applyKk(dataUrl, result.kk, result.anggota, 'ppocrv6-local');
        if (!result.ready) {
          setOcrMsg({
            ok: false,
            text: result.kk.no_kk
              ? 'Sebagian data KK terbaca. Mohon lengkapi sisanya secara manual.'
              : 'Foto KK terambil, tapi teks belum terbaca lengkap. Periksa dan lengkapi data manual.',
          });
        }
      }
    } catch (err) {
      setOcrMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal membaca foto. Silakan isi manual.',
      });
    } finally {
      setScanningOcr(false);
    }
  };

  const handleKtpCaptured = (dataUrl: string, result: KtpScanResult) => {
    setScanTarget(null);
    applyKtp(dataUrl, result.ktp, 'ppocrv6-local');
    if (!result.ready) {
      setOcrMsg({
        ok: false,
        text: 'Foto KTP terambil, tapi teks belum terbaca lengkap. Periksa dan lengkapi data manual.',
      });
    }
  };

  const handleKkCaptured = (dataUrl: string, result: KkScanResult) => {
    setScanTarget(null);
    applyKk(dataUrl, result.kk, result.anggota, 'ppocrv6-local');
    if (!result.ready) {
      setOcrMsg({
        ok: false,
        text: 'Foto KK terambil, tapi teks belum terbaca lengkap. Periksa dan lengkapi data manual.',
      });
    }
  };

  const handleManualCapture = (kind: 'ktp' | 'kk', dataUrl: string) => {
    setScanTarget(null);
    void scanDocumentFast(kind, dataUrl);
  };

  const hapusFotoKtp = () => {
    setKtpDataUrl('');
    setKtpFields(null);
    setErrorMsg('');
    setOcrMsg(null);
    if (ktpGalleryRef.current) ktpGalleryRef.current.value = '';
  };

  const hapusFotoKk = () => {
    setKkDataUrl('');
    setKkFields(null);
    setErrorMsg('');
    setOcrMsg(null);
    if (kkGalleryRef.current) kkGalleryRef.current.value = '';
  };

  const handleSelectPhoto = async (kind: 'ktp' | 'kk', file?: File | null) => {
    if (!file) return;
    setErrorMsg('');
    setOcrMsg(null);
    try {
      const prepared = await processImageInBrowser(file, 0, 1200, 0.78);
      await scanDocumentFast(kind, prepared.dataUrl);
    } catch (err) {
      setOcrMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memproses foto. Silakan isi manual.',
      });
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg('');

    if (!isValid16Digit(cleanNik)) {
      setErrorMsg('NIK wajib tepat 16 digit angka.');
      setStep(1);
      scrollTopSmooth();
      return;
    }
    if (!/^08\d{8,12}$/.test(cleanWa)) {
      setErrorMsg('Nomor WhatsApp aktif tidak valid (diawali 08, panjang 10–14 digit).');
      setStep(2);
      scrollTopSmooth();
      return;
    }
    if (!ktpDataUrl) {
      setErrorMsg('Foto KTP wajib diunggah.');
      scrollTopSmooth();
      return;
    }
    if (!kkDataUrl) {
      setErrorMsg('Foto Kartu Keluarga (KK) wajib diunggah.');
      scrollTopSmooth();
      return;
    }
    if (residencyCheck.status === 'non_resident') {
      setErrorMsg(
        `Pendaftaran ini khusus warga Desa ${village.desa}. KTP/KK terbaca Desa/Kelurahan "${residencyCheck.actualDesa}".`
      );
      scrollTopSmooth();
      return;
    }
    if (nikMismatch) {
      setErrorMsg(
        `NIK pada foto KTP (${scannedKtpNik}) berbeda dengan NIK cek desil (${cleanNik}). Pastikan menggunakan KTP milik sendiri.`
      );
      scrollTopSmooth();
      return;
    }
    if (!namaLengkap.trim() || namaLengkap.trim().length < 3) {
      setErrorMsg('Nama lengkap sesuai KTP wajib diisi (minimal 3 huruf).');
      scrollTopSmooth();
      return;
    }
    if (!isValid16Digit(digitsOnly(noKk))) {
      setErrorMsg('Nomor Kartu Keluarga (KK) wajib tepat 16 digit angka.');
      scrollTopSmooth();
      return;
    }
    if (!digitsOnly(rt) || !digitsOnly(rw)) {
      setErrorMsg('RT dan RW wajib diisi sesuai KTP/KK.');
      scrollTopSmooth();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desa: village.slug,
          ktp_base64: ktpDataUrl,
          kk_base64: kkDataUrl,
          applicant: {
            ...extraOcrData,
            nik: cleanNik,
            no_hp: cleanWa,
            nama_lengkap: upperText(namaLengkap),
            no_kk: digitsOnly(noKk),
            alamat: upperText(alamat),
            rt: digitsOnly(rt),
            rw: digitsOnly(rw),
            desil,
            ocr_source: ocrSource,
            anggota_keluarga: members,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal menyimpan pendaftaran.');
      }

      setReceipt({
        queue_code: data.queue_code || data.applicant?.queue_code || '-',
        registered_at: data.registered_at || new Date().toISOString(),
        nik: cleanNik,
        nama_lengkap: upperText(namaLengkap),
        no_kk: digitsOnly(noKk),
        no_hp: cleanWa,
        alamat: upperText(alamat),
        rt: digitsOnly(rt),
        rw: digitsOnly(rw),
        desa_kelurahan: String(extraOcrData.desa_kelurahan || village.desa),
        desil,
      });
      setStep(4);
      scrollTopSmooth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAll = () => {
    setStep(1);
    setNik('');
    setDesil('');
    setDesilChecked(false);
    setNoWa('');
    setKtpDataUrl('');
    setKkDataUrl('');
    setNamaLengkap('');
    setNoKk('');
    setAlamat('');
    setRt('');
    setRw('');
    setKtpFields(null);
    setKkFields(null);
    setMembers([]);
    setOcrSource('mandiri');
    setScanTarget(null);
    setOcrMsg(null);
    setErrorMsg('');
    setReceipt(null);
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    scrollTopSmooth();
  };

  const handleCopyCode = async () => {
    if (!receipt?.queue_code) return;
    try {
      await navigator.clipboard.writeText(receipt.queue_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  if (village.locked) {
    return (
      <main className="min-h-dvh bg-[#F5F5F7]">
        <div className="h-1.5 w-full bg-[#CC2331]" />
        <div className="mx-auto flex min-h-[calc(100dvh-6px)] max-w-md items-center justify-center p-5">
          <div className="kdkmp-card w-full p-8 text-center">
            <img
              src="/images/logo-kdkmp.png"
              alt="Logo Kopdes Merah Putih"
              className="mx-auto mb-5 h-20 w-auto object-contain"
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-[#141416]">Pendaftaran Ditutup</h1>
            <p className="mt-2 text-sm text-zinc-500">
              Pendaftaran mandiri di{' '}
              <strong className="text-[#141416]">{village.kopdes_name}</strong> sedang ditutup
              sementara oleh pengurus koperasi.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const stepsMeta = [
    { id: 1 as Step, label: 'Desil' },
    { id: 2 as Step, label: 'No. WA' },
    { id: 3 as Step, label: 'KTP & KK' },
    { id: 4 as Step, label: 'Kartu' },
  ];
  const progressPct = step === 1 ? 25 : step === 2 ? 50 : step === 3 ? 80 : 100;
  const receiptBanner = getPublicDesilBanner(receipt?.desil ?? desil);

  return (
    <main className="min-h-dvh bg-[#F2F3F7] pb-28 sm:pb-14">
      {/* WELCOME POPUP (Mobile Bottom Sheet / Desktop Centered Modal) */}
      {showWelcome && (
        <div
          className="print-hide fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[3px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-title"
        >
          <div className="relative w-full max-w-md overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
            {/* Hero red banner */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#B91C28] via-[#CC2331] to-[#8F1520] px-6 pb-6 pt-7 text-center text-white">
              <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -left-8 bottom-0 h-24 w-24 rounded-full bg-white/5" />
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setShowWelcome(false)}
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-white p-2 shadow-lg">
                <img
                  src="/images/logo-kdkmp.png"
                  alt="Logo Kopdes Merah Putih"
                  className="h-full w-full object-contain"
                />
              </div>

              <span className="mt-4 inline-block rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em]">
                Pendaftaran Mandiri
              </span>
              <h2
                id="welcome-title"
                className="mt-2 text-2xl font-black tracking-tight"
              >
                Selamat Datang!
              </h2>
              <p className="mt-1 text-xs font-medium text-white/90 sm:text-sm">
                {village.kopdes_name}
              </p>
            </div>

            {/* Body */}
            <div className="space-y-4 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
              <p className="text-center text-sm leading-relaxed text-zinc-600">
                Silakan ikuti 4 langkah mudah berikut untuk mendaftar antrean resmi warga Desa{' '}
                <strong className="text-[#141416]">{village.desa}</strong>:
              </p>

              <div className="grid grid-cols-1 gap-2">
                {[
                  { num: '1', title: 'Cek Desil Otomatis', sub: 'Masukkan NIK untuk cek kategori antrean' },
                  { num: '2', title: 'Nomor WhatsApp Aktif', sub: 'Agar mudah dihubungi pengurus koperasi' },
                  { num: '3', title: 'Foto KTP & KK', sub: 'Unggah langsung lewat kamera HP atau galeri' },
                  { num: '4', title: 'Cetak Kartu Bukti', sub: 'Simpan PDF / cetak kartu berlogo resmi' },
                ].map((item) => (
                  <div
                    key={item.num}
                    className="flex items-center gap-3 rounded-2xl border border-black/[0.05] bg-[#F8F8FA] px-3.5 py-2.5"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F3] text-xs font-black text-[#CC2331]">
                      {item.num}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#141416] sm:text-[13px]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-zinc-500">{item.sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowWelcome(false)}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-5 text-sm font-extrabold text-white shadow-md shadow-[#CC2331]/25 transition hover:bg-[#B01B27] active:scale-[0.99]"
              >
                Mulai Pendaftaran Sekarang
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top accent bar */}
      <div className="print-hide h-1 w-full bg-gradient-to-r from-[#CC2331] via-[#E11D48] to-[#991B1B]" />

      {/* Sticky Mobile-First Header */}
      <header className="print-hide sticky top-0 z-30 border-b border-black/[0.06] bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-lg px-4 pb-3 pt-2.5">
          <div className="flex items-center gap-3">
            <img
              src="/images/logo-kdkmp.png"
              alt="Logo Kopdes Merah Putih"
              className="h-11 w-11 shrink-0 rounded-xl border border-black/[0.06] bg-white object-contain p-1 shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="inline-block rounded-full bg-[#FDF2F3] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#CC2331]">
                  Pendaftaran Mandiri
                </span>
                <span className="text-[10px] font-bold text-zinc-400">
                  Langkah {step}/4
                </span>
              </div>
              <h1 className="truncate text-sm font-extrabold tracking-tight text-[#141416] sm:text-base">
                {village.kopdes_name}
              </h1>
            </div>
          </div>

          {/* Slim Progress Bar + Compact Labels */}
          <div className="mt-2.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#CC2331] to-[#E11D48] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {stepsMeta.map((s) => {
                const active = step === s.id;
                const done = step > s.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-center gap-1 text-[10px] font-bold ${
                      active
                        ? 'text-[#CC2331]'
                        : done
                          ? 'text-emerald-700'
                          : 'text-zinc-400'
                    }`}
                  >
                    {done && <Check className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{s.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg px-4 pt-4">
        {/* Global Error */}
        {errorMsg && (
          <div className="print-hide mb-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900 sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#CC2331]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: CEK DESIL */}
        {step === 1 && (
          <section className="space-y-4">
            <div className="kdkmp-card space-y-4 p-4 sm:p-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#CC2331]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Cek Desil Kemensos
                </span>
                <h2 className="mt-2 text-lg font-extrabold tracking-tight text-[#141416] sm:text-xl">
                  Cek Desil Terlebih Dahulu
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 sm:text-sm">
                  Masukkan NIK 16 digit Anda lalu cek status Desil untuk mengetahui kategori
                  antrean.
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                    NIK Sesuai KTP
                  </label>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      cleanNik.length === 16
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {cleanNik.length}/16 digit
                  </span>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={16}
                  value={cleanNik}
                  onChange={(e) => {
                    const val = digitsOnly(e.target.value).slice(0, 16);
                    setNik(val);
                    if (val !== cleanNik && desilChecked) {
                      setDesil('');
                      setDesilChecked(false);
                    }
                  }}
                  placeholder="331801xxxxxxxxxx"
                  className="kdkmp-field min-h-[52px] font-mono text-lg font-bold tracking-wider"
                />
                {cleanNik.length > 0 && (
                  <p
                    className={`mt-1.5 text-[11px] font-semibold ${
                      nikInfo.valid ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    {nikInfo.hint}
                  </p>
                )}
              </div>

              <CekDesilWidget
                nik={cleanNik}
                currentDesil={desil}
                autoLoad={true}
                onDesilDetected={(found) => {
                  setDesil(found);
                  setDesilChecked(true);
                }}
              />

              {/* Keterangan hasil Desil khusus untuk warga */}
              {desilChecked && (
                <div className={`rounded-2xl border p-4 ${desilBanner.cardClass}`}>
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${desilBanner.iconClass}`}
                    >
                      {desilBanner.isPriority ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <Clock className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${desilBanner.badgeClass}`}
                      >
                        {desilBanner.badgeText}
                      </span>
                      <h3 className="mt-1.5 text-base font-extrabold">{desilBanner.title}</h3>
                      <p className="mt-0.5 text-xs leading-relaxed opacity-85">
                        {desilBanner.description}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Subtle legend / skip fallback */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F8FA] px-3.5 py-2.5 text-[11px]">
                <span className="font-semibold text-zinc-500">
                  Desil 1–4: <strong className="text-emerald-700">Prioritas</strong> • 6–10:{' '}
                  <strong className="text-amber-700">Waiting List</strong>
                </span>
                {!desilChecked && isValid16Digit(cleanNik) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDesilChecked(true);
                      setErrorMsg('');
                      setStep(2);
                      scrollTopSmooth();
                    }}
                    className="font-extrabold text-[#CC2331] underline underline-offset-2"
                  >
                    Lanjut waiting list →
                  </button>
                )}
              </div>
            </div>

            {/* Sticky Mobile Bottom CTA */}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-black/[0.06] bg-white/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto max-w-lg">
                <button
                  type="button"
                  disabled={!isValid16Digit(cleanNik) || !desilChecked}
                  onClick={() => {
                    setErrorMsg('');
                    setStep(2);
                    scrollTopSmooth();
                  }}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-5 text-sm font-extrabold text-white shadow-md shadow-[#CC2331]/20 transition hover:bg-[#B01B27] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                >
                  Lanjut ke Nomor WA
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* STEP 2: NOMOR WHATSAPP AKTIF */}
        {step === 2 && (
          <section className="space-y-4">
            <div className="kdkmp-card space-y-4 p-4 sm:p-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                  <MessageCircle className="h-3.5 w-3.5" />
                  Kontak Aktif
                </span>
                <h2 className="mt-2 text-lg font-extrabold tracking-tight text-[#141416] sm:text-xl">
                  Masukkan Nomor WhatsApp Aktif
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 sm:text-sm">
                  Pengurus <strong className="text-[#141416]">{village.kopdes_name}</strong> akan
                  menghubungi nomor ini saat verifikasi &amp; jadwal pengambilan.
                </p>
              </div>

              {/* Compact summary of Step 1 */}
              <div
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 ${desilBanner.cardClass}`}
              >
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-bold opacity-75">NIK: {cleanNik}</p>
                  <p className="truncate text-sm font-extrabold">{desilBanner.title}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${desilBanner.badgeClass}`}
                >
                  {desil ? `Desil ${desil}` : 'Waiting List'}
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                  Nomor WhatsApp Aktif
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={noWa}
                  onChange={(e) => setNoWa(e.target.value.replace(/[^\d+]/g, '').slice(0, 16))}
                  placeholder="081234567890"
                  className="kdkmp-field min-h-[54px] font-mono text-xl font-bold tracking-wide"
                />
                <p
                  className={`mt-1.5 text-xs font-semibold ${
                    !noWa
                      ? 'text-zinc-500'
                      : isWaValid
                        ? 'text-emerald-700'
                        : 'text-[#CC2331]'
                  }`}
                >
                  {!noWa
                    ? 'Contoh: 081234567890. Pastikan WA aktif menerima pesan.'
                    : isWaValid
                      ? `Format nomor valid (${cleanWa}).`
                      : 'Harus diawali 08 / 628 dengan panjang 10–14 digit.'}
                </p>
              </div>
            </div>

            {/* Sticky Mobile Bottom CTA */}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-black/[0.06] bg-white/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto flex max-w-lg gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep(1);
                    scrollTopSmooth();
                  }}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-bold text-[#141416] transition hover:bg-zinc-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={!isWaValid}
                  onClick={() => {
                    setErrorMsg('');
                    setStep(3);
                    scrollTopSmooth();
                  }}
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-5 text-sm font-extrabold text-white shadow-md shadow-[#CC2331]/20 transition hover:bg-[#B01B27] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                >
                  Lanjut Upload KTP &amp; KK
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* STEP 3: UPLOAD KTP & KK */}
        {step === 3 && (
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
            <div className="kdkmp-card space-y-4 p-4 sm:p-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#CC2331]">
                  <Camera className="h-3.5 w-3.5" />
                  Dokumen Warga
                </span>
                <h2 className="mt-2 text-lg font-extrabold tracking-tight text-[#141416] sm:text-xl">
                  Foto KTP &amp; Kartu Keluarga
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 sm:text-sm">
                  Pastikan tulisan terlihat jelas, terang, dan tidak terpotong.
                </p>
              </div>

              {/* Hidden File Input (Gallery) */}
              <input
                ref={ktpGalleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleSelectPhoto('ktp', e.target.files?.[0])}
              />
              <input
                ref={kkGalleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleSelectPhoto('kk', e.target.files?.[0])}
              />

              {/* KTP Card */}
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141416]">
                    1. Foto KTP <span className="text-[#CC2331]">*</span>
                  </span>
                  {ktpDataUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> Terunggah
                    </span>
                  )}
                </div>
                {ktpDataUrl ? (
                  <button
                    type="button"
                    onClick={hapusFotoKtp}
                    title="Ketuk untuk hapus foto KTP"
                    aria-label="Hapus foto KTP"
                    className="group relative block w-full overflow-hidden rounded-xl border border-zinc-200 bg-white"
                  >
                    <img
                      src={ktpDataUrl}
                      alt="Preview KTP"
                      className="h-44 w-full object-cover"
                    />
                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Trash2 className="h-3 w-3" />
                      Ketuk untuk hapus
                    </span>
                  </button>
                ) : (
                  <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-400">
                    <FileImage className="h-7 w-7" />
                    <span className="mt-1 text-[11px] font-semibold">Belum ada foto KTP</span>
                  </div>
                )}
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScanTarget('ktp')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#141416] px-3 text-xs font-bold text-white transition hover:bg-black"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Scan Kamera
                  </button>
                  <button
                    type="button"
                    onClick={() => ktpGalleryRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Galeri
                  </button>
                </div>
              </div>

              {/* KK Card */}
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141416]">
                    2. Foto Kartu Keluarga (KK) <span className="text-[#CC2331]">*</span>
                  </span>
                  {kkDataUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> Terunggah
                    </span>
                  )}
                </div>
                {kkDataUrl ? (
                  <button
                    type="button"
                    onClick={hapusFotoKk}
                    title="Ketuk untuk hapus foto KK"
                    aria-label="Hapus foto KK"
                    className="group relative block w-full overflow-hidden rounded-xl border border-zinc-200 bg-white"
                  >
                    <img
                      src={kkDataUrl}
                      alt="Preview KK"
                      className="h-44 w-full object-cover"
                    />
                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Trash2 className="h-3 w-3" />
                      Ketuk untuk hapus
                    </span>
                  </button>
                ) : (
                  <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-400">
                    <FileImage className="h-7 w-7" />
                    <span className="mt-1 text-[11px] font-semibold">Belum ada foto KK</span>
                  </div>
                )}
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScanTarget('kk')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#141416] px-3 text-xs font-bold text-white transition hover:bg-black"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Scan Kamera
                  </button>
                  <button
                    type="button"
                    onClick={() => kkGalleryRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Galeri
                  </button>
                </div>
              </div>

              {/* OCR status */}
              {(scanningOcr || ocrMsg) && (
                <div className="rounded-2xl border border-[#CC2331]/15 bg-[#FDF2F3]/80 p-3.5">
                  <div className="flex items-center gap-2">
                    {scanningOcr && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#CC2331]" />}
                    <p
                      className={`text-xs font-semibold ${
                        scanningOcr
                          ? 'text-zinc-700'
                          : ocrMsg?.ok
                            ? 'text-emerald-700'
                            : 'text-[#CC2331]'
                      }`}
                    >
                      {scanningOcr
                        ? village.gemini_configured
                          ? 'Membaca foto otomatis di server...'
                          : 'Membaca foto otomatis (PP-OCRv6)...'
                        : ocrMsg?.text}
                    </p>
                  </div>
                </div>
              )}

              {/* Validasi Domisili Desa */}
              {residencyCheck.status === 'resident' && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{residencyCheck.message}</span>
                </div>
              )}
              {residencyCheck.status === 'non_resident' && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-bold text-red-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#CC2331]" />
                  <span>
                    {residencyCheck.message} Pendaftaran ini khusus untuk warga Desa{' '}
                    {village.desa}.
                  </span>
                </div>
              )}

              {/* Peringatan NIK KTP beda dengan NIK Cek Desil */}
              {nikMismatch && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-bold text-red-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#CC2331]" />
                  <span>
                    NIK pada foto KTP (<span className="font-mono">{scannedKtpNik}</span>) berbeda
                    dengan NIK yang dicek Desil (<span className="font-mono">{cleanNik}</span>).
                    Pastikan mengunggah KTP milik sendiri.
                  </span>
                </div>
              )}

              {/* Peringatan ketidaksesuaian KTP vs KK */}
              {ktpKkCheck.status === 'mismatch' && ktpKkCheck.issues.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-950">
                  <p className="font-extrabold">Periksa ulang data KTP &amp; KK:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 font-medium">
                    {ktpKkCheck.issues.slice(0, 3).map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Data Diri Ringkas */}
              <div className="space-y-3 border-t border-zinc-100 pt-3">
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                    Nama Lengkap Sesuai KTP <span className="text-[#CC2331]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value.toUpperCase())}
                    placeholder="CONTOH: BUDI SANTOSO"
                    className="kdkmp-field min-h-[50px] text-sm font-bold uppercase"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                      Nomor KK (16 Digit) <span className="text-[#CC2331]">*</span>
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        digitsOnly(noKk).length === 16
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {digitsOnly(noKk).length}/16
                    </span>
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={16}
                    required
                    value={digitsOnly(noKk)}
                    onChange={(e) => setNoKk(digitsOnly(e.target.value).slice(0, 16))}
                    placeholder="331801xxxxxxxxxx"
                    className="kdkmp-field min-h-[50px] font-mono text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                      RT <span className="text-[#CC2331]">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={3}
                      required
                      value={digitsOnly(rt)}
                      onChange={(e) => setRt(digitsOnly(e.target.value).slice(0, 3))}
                      placeholder="001"
                      className="kdkmp-field min-h-[48px] text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                      RW <span className="text-[#CC2331]">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={3}
                      required
                      value={digitsOnly(rw)}
                      onChange={(e) => setRw(digitsOnly(e.target.value).slice(0, 3))}
                      placeholder="002"
                      className="kdkmp-field min-h-[48px] text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                      Desa
                    </label>
                    <input
                      type="text"
                      disabled
                      value={village.desa}
                      className="kdkmp-field min-h-[48px] bg-zinc-100 text-xs font-bold text-zinc-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                    Alamat / Dukuh (Opsional)
                  </label>
                  <input
                    type="text"
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value.toUpperCase())}
                    placeholder="CONTOH: DUKUH KRAJAN"
                    className="kdkmp-field min-h-[48px] text-sm uppercase"
                  />
                </div>
              </div>
            </div>

            {/* Sticky Mobile Bottom CTA */}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-black/[0.06] bg-white/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto flex max-w-lg gap-2.5">
                <button
                  type="button"
                  disabled={submitting || scanningOcr || hasHardValidationBlock}
                  onClick={() => {
                    setErrorMsg('');
                    setStep(2);
                    scrollTopSmooth();
                  }}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-bold text-[#141416] transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  disabled={submitting || scanningOcr || !isStep3Valid}
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-5 text-sm font-extrabold text-white shadow-md shadow-[#CC2331]/20 transition hover:bg-[#B01B27] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : hasHardValidationBlock ? (
                    <>
                      <Lock className="h-4 w-4" />
                      Perbaiki Dokumen Dulu
                    </>
                  ) : (
                    <>
                      Daftar &amp; Buat Kartu Bukti
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {scanTarget && (
          <DocumentScanCamera
            key={scanTarget}
            kind={scanTarget}
            autoScan={!village.gemini_configured}
            onClose={() => setScanTarget(null)}
            onKtpCaptured={handleKtpCaptured}
            onKkCaptured={handleKkCaptured}
            onManualCapture={handleManualCapture}
          />
        )}

        {/* Loading Popups — tampil langsung agar warga tahu proses sedang berjalan */}
        <LoadingProgressPopup
          active={scanningOcr}
          kind="scan"
          delayMs={0}
          title="Membaca Dokumen..."
          subtitle={
            village.gemini_configured
              ? 'Sedang mengekstrak data dari foto KTP/KK secara otomatis...'
              : 'Sedang membaca teks dokumen dengan PP-OCRv6 di HP...'
          }
        />
        <LoadingProgressPopup
          active={submitting}
          kind="upload"
          delayMs={0}
          title="Menyimpan Pendaftaran..."
          subtitle="Mengunggah foto KTP & KK, memvalidasi data, dan membuat Kartu Bukti Antrean..."
        />

        {/* STEP 4: KARTU BUKTI PENDAFTARAN */}
        {step === 4 && receipt && (
          <div className="space-y-4">
            {/* Success banner */}
            <div className="print-hide flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div className="text-xs sm:text-sm">
                <span className="font-extrabold">Pendaftaran Berhasil!</span> Simpan atau cetak
                kartu bukti resmi di bawah ini.
              </div>
            </div>

            {/* PRINTABLE OFFICIAL CARD */}
            <article className="print-card overflow-hidden rounded-[26px] border border-black/[0.08] bg-white shadow-xl shadow-black/[0.07]">
              {/* Card Header with Official Logo */}
              <div className="relative overflow-hidden bg-gradient-to-br from-[#B91C28] via-[#CC2331] to-[#8F1520] px-5 py-5 text-white">
                <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
                <div className="pointer-events-none absolute -bottom-16 right-16 h-32 w-32 rounded-full bg-white/5" />

                <div className="relative flex items-center gap-3.5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md">
                    <img
                      src="/images/logo-kdkmp.png"
                      alt="Logo Resmi Kopdes Merah Putih"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/85">
                      Kartu Bukti Pendaftaran
                    </p>
                    <h2 className="mt-0.5 text-lg font-extrabold leading-tight tracking-tight">
                      {village.kopdes_name}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-white/85">
                      Desa {village.desa}
                      {village.kecamatan ? `, Kec. ${village.kecamatan}` : ''}
                      {village.kabupaten ? `, Kab. ${village.kabupaten}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Dual-tone divider */}
              <div className="flex h-1.5">
                <div className="w-1/2 bg-[#CC2331]" />
                <div className="w-1/2 bg-[#141416]" />
              </div>

              {/* Card Body */}
              <div className="space-y-4 p-5">
                {/* Queue Code + Status Badge */}
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-4 text-center sm:flex sm:items-center sm:justify-between sm:text-left">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">
                      Kode Antrean Resmi
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-black tracking-wider text-[#141416] sm:text-3xl">
                      {receipt.queue_code}
                    </p>
                  </div>
                  <div className="mt-2.5 sm:mt-0 sm:text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold ${receiptBanner.badgeClass}`}
                    >
                      {receiptBanner.isPriority ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {receiptBanner.isPriority ? 'PRIORITAS ANTREAN' : 'WAITING LIST'}
                    </span>
                    <p className="mt-1 text-[11px] font-bold text-zinc-500">
                      {receipt.desil ? `Hasil Cek: Desil ${receipt.desil}` : 'Menunggu Cek Petugas'}
                    </p>
                  </div>
                </div>

                {/* Citizen-facing status note */}
                <div
                  className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${receiptBanner.cardClass}`}
                >
                  <strong className="font-extrabold">{receiptBanner.title}.</strong>{' '}
                  <span className="opacity-85">{receiptBanner.description}</span>
                </div>

                {/* Detail Grid */}
                <div className="grid grid-cols-1 gap-2.5 border-t border-zinc-100 pt-3.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F8FA] px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Nama Lengkap
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#141416]">
                      {receipt.nama_lengkap}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F8F8FA] px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      NIK
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-extrabold text-[#141416]">
                      {receipt.nik}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F8F8FA] px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      No. Kartu Keluarga (KK)
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-[#141416]">
                      {receipt.no_kk || '-'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F8F8FA] px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      WhatsApp Aktif
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-extrabold text-emerald-700">
                      {receipt.no_hp}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F8F8FA] px-3.5 py-2.5 sm:col-span-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Alamat
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#141416]">
                      {[
                        receipt.alamat,
                        receipt.rt || receipt.rw
                          ? `RT ${receipt.rt || '-'} / RW ${receipt.rw || '-'}`
                          : '',
                        `Desa ${receipt.desa_kelurahan}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                </div>

                {/* Footer timestamp */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 text-[11px] text-zinc-500">
                  <div>
                    <span className="font-semibold">Tgl Daftar:</span>{' '}
                    <strong className="text-[#141416]">
                      {formatTanggalIndo(receipt.registered_at)}
                    </strong>
                    {formatJamIndo(receipt.registered_at)
                      ? ` • ${formatJamIndo(receipt.registered_at)} WIB`
                      : ''}
                  </div>
                  <div className="font-bold text-[#CC2331]">Bukti Pendaftaran Resmi</div>
                </div>
              </div>
            </article>

            {/* Sticky Mobile Action Buttons */}
            <div className="print-hide fixed inset-x-0 bottom-0 z-20 border-t border-black/[0.06] bg-white/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto flex max-w-lg gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-4 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
                >
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copiedCode ? 'Tersalin' : 'Kode'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-4 text-sm font-extrabold text-white shadow-md shadow-[#CC2331]/20 transition hover:bg-[#B01B27] active:scale-[0.99]"
                >
                  <Printer className="h-4 w-4" />
                  Cetak / Simpan PDF
                </button>
              </div>
            </div>

            <div className="print-hide pb-4 text-center">
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 transition hover:text-[#141416]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Daftarkan warga lain
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
