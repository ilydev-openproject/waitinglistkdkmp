'use client';

import React, { useMemo, useRef, useState } from 'react';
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
  Loader2,
  Lock,
  MessageCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { CekDesilWidget } from './CekDesilWidget';
import { processImageInBrowser } from '@/lib/imageUtils';
import { normalizeDesil } from '@/lib/desil';
import { digitsOnly, isValid16Digit, normalizePhone, upperText } from '@/lib/validators';
import type { KkMember } from '@/lib/types';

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
  const [extraOcrData, setExtraOcrData] = useState<Record<string, unknown>>({});
  const [members, setMembers] = useState<KkMember[]>([]);
  const [ocrSource, setOcrSource] = useState('mandiri');
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrMsg, setOcrMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Submission / UI
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const ktpInputRef = useRef<HTMLInputElement>(null);
  const kkInputRef = useRef<HTMLInputElement>(null);

  const cleanNik = digitsOnly(nik);
  const cleanWa = normalizePhone(noWa);
  const desilBanner = useMemo(() => getPublicDesilBanner(desil), [desil]);

  const handleSelectPhoto = async (kind: 'ktp' | 'kk', file?: File | null) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const prepared = await processImageInBrowser(file, 0, 1200, 0.78);
      if (kind === 'ktp') setKtpDataUrl(prepared.dataUrl);
      else setKkDataUrl(prepared.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleScanOcr = async () => {
    if (!ktpDataUrl && !kkDataUrl) {
      setOcrMsg({ ok: false, text: 'Unggah foto KTP atau KK terlebih dahulu.' });
      return;
    }
    setScanningOcr(true);
    setOcrMsg(null);
    setErrorMsg('');
    try {
      const res = await fetch('/api/public/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desa: village.slug,
          ktp_image: ktpDataUrl || undefined,
          kk_image: kkDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal membaca foto otomatis. Silakan isi manual.');
      }

      const ktp = data.ktp || {};
      const kk = data.kk || {};
      if (ktp.nama_lengkap) setNamaLengkap(upperText(ktp.nama_lengkap));
      if (kk.no_kk) setNoKk(digitsOnly(kk.no_kk));
      if (ktp.alamat || kk.alamat) setAlamat(upperText(ktp.alamat || kk.alamat));
      if (ktp.rt || kk.rt) setRt(digitsOnly(ktp.rt || kk.rt).slice(0, 3));
      if (ktp.rw || kk.rw) setRw(digitsOnly(ktp.rw || kk.rw).slice(0, 3));
      if (Array.isArray(kk.anggota_keluarga)) setMembers(kk.anggota_keluarga);
      setOcrSource(String(data.ocr_source || 'gemini'));
      setExtraOcrData({
        tempat_lahir: ktp.tempat_lahir || '',
        tanggal_lahir: ktp.tanggal_lahir || '',
        jenis_kelamin: ktp.jenis_kelamin || '',
        golongan_darah: ktp.golongan_darah || '',
        dusun: ktp.dusun || '',
        desa_kelurahan: ktp.desa_kelurahan || kk.desa_kelurahan || village.desa,
        kecamatan: ktp.kecamatan || kk.kecamatan || village.kecamatan,
        kabupaten_kota: ktp.kabupaten_kota || kk.kabupaten_kota || village.kabupaten,
        provinsi: ktp.provinsi || kk.provinsi || village.provinsi,
        agama: ktp.agama || '',
        status_perkawinan: ktp.status_perkawinan || '',
        pekerjaan: ktp.pekerjaan || '',
        kewarganegaraan: ktp.kewarganegaraan || 'WNI',
        berlaku_hingga: ktp.berlaku_hingga || 'SEUMUR HIDUP',
        nama_kepala_keluarga: kk.nama_kepala_keluarga || '',
      });
      setOcrMsg({
        ok: true,
        text: 'Data berhasil dibaca otomatis dari foto! Mohon periksa kembali sebelum mengirim.',
      });
    } catch (err) {
      setOcrMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal membaca foto. Silakan isi manual.',
      });
    } finally {
      setScanningOcr(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValid16Digit(cleanNik)) {
      setErrorMsg('NIK wajib tepat 16 digit angka.');
      setStep(1);
      return;
    }
    if (!cleanWa || cleanWa.length < 9) {
      setErrorMsg('Nomor WhatsApp aktif wajib diisi (minimal 9 digit).');
      setStep(2);
      return;
    }
    if (!ktpDataUrl) {
      setErrorMsg('Foto KTP wajib diunggah.');
      return;
    }
    if (!kkDataUrl) {
      setErrorMsg('Foto Kartu Keluarga (KK) wajib diunggah.');
      return;
    }
    if (!namaLengkap.trim()) {
      setErrorMsg('Nama lengkap sesuai KTP wajib diisi.');
      return;
    }
    if (noKk && !isValid16Digit(digitsOnly(noKk))) {
      setErrorMsg('No. KK harus tepat 16 digit angka (atau kosongkan jika belum terbaca).');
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
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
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
    setExtraOcrData({});
    setMembers([]);
    setOcrSource('mandiri');
    setOcrMsg(null);
    setErrorMsg('');
    setReceipt(null);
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
      <main className="min-h-screen bg-[#F5F5F7]">
        <div className="h-1.5 w-full bg-[#CC2331]" />
        <div className="mx-auto flex min-h-[calc(100vh-6px)] max-w-md items-center justify-center p-5">
          <div className="kdkmp-card w-full p-8 text-center">
            <img
              src="/images/logo-kdkmp.png"
              alt="Logo Kopdes Merah Putih"
              className="mx-auto mb-5 h-20 w-auto object-contain"
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-[#141416]">
              Pendaftaran Ditutup
            </h1>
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
    { id: 1 as Step, label: 'Cek Desil' },
    { id: 2 as Step, label: 'No. WA' },
    { id: 3 as Step, label: 'KTP & KK' },
    { id: 4 as Step, label: 'Kartu Bukti' },
  ];

  const receiptBanner = getPublicDesilBanner(receipt?.desil ?? desil);

  return (
    <main className="min-h-screen bg-[#F5F5F7] pb-14">
      {/* Top accent bar */}
      <div className="print-hide h-1.5 w-full bg-gradient-to-r from-[#CC2331] via-[#E11D48] to-[#991B1B]" />

      {/* Header */}
      <header className="print-hide border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3.5 px-4 py-3.5">
          <img
            src="/images/logo-kdkmp.png"
            alt="Logo Kopdes Merah Putih"
            className="h-12 w-12 shrink-0 rounded-xl border border-black/[0.06] bg-white object-contain p-1 shadow-xs"
          />
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#CC2331]">
              Pendaftaran Mandiri Warga
            </div>
            <h1 className="truncate text-base font-extrabold tracking-tight text-[#141416] sm:text-lg">
              {village.kopdes_name}
            </h1>
            <p className="truncate text-xs text-zinc-500">
              Desa {village.desa}
              {village.kecamatan ? `, Kec. ${village.kecamatan}` : ''}
              {village.kabupaten ? `, Kab. ${village.kabupaten}` : ''}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 pt-5">
        {/* Step Indicator */}
        <nav className="print-hide mb-5 grid grid-cols-4 gap-2">
          {stepsMeta.map((s) => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div
                key={s.id}
                className={`rounded-2xl border px-2 py-2.5 text-center transition ${
                  active
                    ? 'border-[#CC2331] bg-white shadow-xs ring-2 ring-[#CC2331]/10'
                    : done
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-black/[0.05] bg-white/60'
                }`}
              >
                <div
                  className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    active
                      ? 'bg-[#CC2331] text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-200 text-zinc-500'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                </div>
                <div
                  className={`mt-1 text-[10px] font-bold sm:text-[11px] ${
                    active ? 'text-[#CC2331]' : done ? 'text-emerald-800' : 'text-zinc-500'
                  }`}
                >
                  {s.label}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Global Error */}
        {errorMsg && (
          <div className="print-hide mb-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#CC2331]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: CEK DESIL */}
        {step === 1 && (
          <section className="kdkmp-card space-y-5 p-5 sm:p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-3 py-1 text-[11px] font-extrabold text-[#CC2331]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Langkah 1 dari 3
              </span>
              <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-[#141416]">
                Cek Desil Terlebih Dahulu
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Masukkan NIK 16 digit Anda lalu cek status Desil Kemensos untuk mengetahui kategori
                antrean Anda.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-zinc-600">
                NIK (16 Digit Angka Sesuai KTP)
              </label>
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
                placeholder="Contoh: 331801xxxxxxxxxx"
                className="kdkmp-field font-mono text-base font-bold tracking-wider"
              />
              <p className="mt-1 text-[11px] font-semibold text-zinc-500">
                {cleanNik.length}/16 digit
              </p>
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
                  <div>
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

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
              {!desilChecked && isValid16Digit(cleanNik) ? (
                <button
                  type="button"
                  onClick={() => {
                    setDesilChecked(true);
                    setErrorMsg('');
                    setStep(2);
                  }}
                  className="text-left text-xs font-bold text-zinc-500 underline decoration-zinc-300 underline-offset-4 hover:text-[#141416]"
                >
                  Desil tidak ditemukan? Lanjut ke waiting list
                </button>
              ) : (
                <div className="text-[11px] text-zinc-400">
                  Desil 1–4: Prioritas • Desil 6–10: Waiting List
                </div>
              )}

              <button
                type="button"
                disabled={!isValid16Digit(cleanNik) || !desilChecked}
                onClick={() => {
                  setErrorMsg('');
                  setStep(2);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#B01B27] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              >
                Lanjut ke Nomor WA
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 2: NOMOR WHATSAPP AKTIF */}
        {step === 2 && (
          <section className="kdkmp-card space-y-5 p-5 sm:p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
                <MessageCircle className="h-3.5 w-3.5" />
                Langkah 2 dari 3
              </span>
              <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-[#141416]">
                Masukkan Nomor WhatsApp Aktif
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Nomor ini akan digunakan oleh pengurus{' '}
                <strong className="text-[#141416]">{village.kopdes_name}</strong> untuk menghubungi
                Anda terkait verifikasi dan jadwal pengambilan.
              </p>
            </div>

            {/* Compact summary badge of Step 1 */}
            <div className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${desilBanner.cardClass}`}>
              <div>
                <p className="text-[11px] font-bold opacity-75">NIK: {cleanNik}</p>
                <p className="text-sm font-extrabold">{desilBanner.title}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${desilBanner.badgeClass}`}>
                {desil ? `Desil ${desil}` : 'Waiting List'}
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-zinc-600">
                Nomor WhatsApp Aktif
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={noWa}
                onChange={(e) => setNoWa(e.target.value.replace(/[^\d+]/g, '').slice(0, 16))}
                placeholder="Contoh: 081234567890"
                className="kdkmp-field font-mono text-lg font-bold tracking-wide"
              />
              <p className="mt-1.5 text-xs text-zinc-500">
                Pastikan WhatsApp aktif dan bisa menerima pesan dari pengurus koperasi.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep(1);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-bold text-[#141416] transition hover:bg-zinc-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!cleanWa || cleanWa.length < 9}
                onClick={() => {
                  setErrorMsg('');
                  setStep(3);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#B01B27] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Lanjut Upload KTP &amp; KK
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 3: UPLOAD KTP & KK */}
        {step === 3 && (
          <form onSubmit={handleSubmit} className="kdkmp-card space-y-5 p-5 sm:p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F3] px-3 py-1 text-[11px] font-extrabold text-[#CC2331]">
                <Camera className="h-3.5 w-3.5" />
                Langkah 3 dari 3
              </span>
              <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-[#141416]">
                Unggah Foto KTP &amp; Kartu Keluarga
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Pastikan foto KTP dan KK jelas, terang, dan tidak terpotong agar mudah diverifikasi
                petugas.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {/* Foto KTP */}
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141416]">
                    Foto KTP <span className="text-[#CC2331]">*</span>
                  </span>
                  {ktpDataUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> Siap
                    </span>
                  )}
                </div>
                {ktpDataUrl ? (
                  <img
                    src={ktpDataUrl}
                    alt="Preview KTP"
                    className="h-36 w-full rounded-xl border border-zinc-200 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-400">
                    <FileImage className="h-7 w-7" />
                    <span className="mt-1.5 text-[11px] font-semibold">Belum ada foto KTP</span>
                  </div>
                )}
                <input
                  ref={ktpInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSelectPhoto('ktp', e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => ktpInputRef.current?.click()}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#141416] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-black"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {ktpDataUrl ? 'Ganti Foto KTP' : 'Ambil / Pilih Foto KTP'}
                </button>
              </div>

              {/* Foto KK */}
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141416]">
                    Foto Kartu Keluarga (KK) <span className="text-[#CC2331]">*</span>
                  </span>
                  {kkDataUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> Siap
                    </span>
                  )}
                </div>
                {kkDataUrl ? (
                  <img
                    src={kkDataUrl}
                    alt="Preview KK"
                    className="h-36 w-full rounded-xl border border-zinc-200 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-400">
                    <FileImage className="h-7 w-7" />
                    <span className="mt-1.5 text-[11px] font-semibold">Belum ada foto KK</span>
                  </div>
                )}
                <input
                  ref={kkInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSelectPhoto('kk', e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => kkInputRef.current?.click()}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#141416] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-black"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {kkDataUrl ? 'Ganti Foto KK' : 'Ambil / Pilih Foto KK'}
                </button>
              </div>
            </div>

            {/* Optional AI auto-fill button */}
            {village.gemini_configured && (ktpDataUrl || kkDataUrl) && (
              <div className="rounded-2xl border border-[#CC2331]/15 bg-[#FDF2F3]/70 p-3.5">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-[#141416]">
                      Isi Otomatis dari Foto (Opsional)
                    </p>
                    <p className="text-[11px] text-zinc-600">
                      Sistem dapat membaca Nama, No. KK &amp; Alamat otomatis dari foto Anda.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={scanningOcr}
                    onClick={handleScanOcr}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#CC2331] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#B01B27] disabled:opacity-50"
                  >
                    {scanningOcr ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {scanningOcr ? 'Membaca...' : 'Baca Otomatis'}
                  </button>
                </div>
                {ocrMsg && (
                  <p
                    className={`mt-2 text-xs font-semibold ${
                      ocrMsg.ok ? 'text-emerald-700' : 'text-[#CC2331]'
                    }`}
                  >
                    {ocrMsg.text}
                  </p>
                )}
              </div>
            )}

            {/* Data Diri Ringkas */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                  Nama Lengkap Sesuai KTP <span className="text-[#CC2331]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value.toUpperCase())}
                  placeholder="Contoh: BUDI SANTOSO"
                  className="kdkmp-field text-sm font-bold uppercase"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                  Nomor KK (16 Digit)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={16}
                  value={digitsOnly(noKk)}
                  onChange={(e) => setNoKk(digitsOnly(e.target.value).slice(0, 16))}
                  placeholder="331801xxxxxxxxxx"
                  className="kdkmp-field font-mono text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                    RT
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={3}
                    value={digitsOnly(rt)}
                    onChange={(e) => setRt(digitsOnly(e.target.value).slice(0, 3))}
                    placeholder="001"
                    className="kdkmp-field text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                    RW
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={3}
                    value={digitsOnly(rw)}
                    onChange={(e) => setRw(digitsOnly(e.target.value).slice(0, 3))}
                    placeholder="002"
                    className="kdkmp-field text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600">
                  Alamat / Dukuh (Opsional)
                </label>
                <input
                  type="text"
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value.toUpperCase())}
                  placeholder="Contoh: DUKUH KRAJAN"
                  className="kdkmp-field text-sm uppercase"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  setStep(2);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-bold text-[#141416] transition hover:bg-zinc-50 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#B01B27] active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan Pendaftaran...
                  </>
                ) : (
                  <>
                    Daftar &amp; Buat Kartu Bukti
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 4: KARTU BUKTI PENDAFTARAN */}
        {step === 4 && receipt && (
          <div className="space-y-4">
            {/* Success banner (hidden when printing) */}
            <div className="print-hide flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div className="text-xs sm:text-sm">
                <span className="font-extrabold">Pendaftaran Berhasil!</span> Simpan atau cetak
                kartu bukti di bawah ini untuk ditunjukkan kepada petugas koperasi.
              </div>
            </div>

            {/* PRINTABLE OFFICIAL CARD */}
            <article className="print-card overflow-hidden rounded-[26px] border border-black/[0.08] bg-white shadow-xl shadow-black/[0.06]">
              {/* Card Header with Official Logo */}
              <div className="relative overflow-hidden bg-gradient-to-br from-[#B91C28] via-[#CC2331] to-[#8F1520] px-6 py-5 text-white">
                {/* Decorative geometric arcs */}
                <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
                <div className="pointer-events-none absolute -bottom-16 right-16 h-32 w-32 rounded-full bg-white/5" />

                <div className="relative flex items-center gap-4">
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
                    <h2 className="mt-0.5 text-lg font-extrabold leading-tight tracking-tight sm:text-xl">
                      {village.kopdes_name}
                    </h2>
                    <p className="mt-0.5 text-xs text-white/85">
                      Desa {village.desa}
                      {village.kecamatan ? `, Kec. ${village.kecamatan}` : ''}
                      {village.kabupaten ? `, Kab. ${village.kabupaten}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tricolor divider */}
              <div className="flex h-1.5">
                <div className="w-1/2 bg-[#CC2331]" />
                <div className="w-1/2 bg-[#141416]" />
              </div>

              {/* Card Body */}
              <div className="space-y-5 p-6">
                {/* Queue Code + Status Badge */}
                <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-zinc-300 bg-[#F8F8FA] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">
                      Kode Antrean Resmi
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-black tracking-wider text-[#141416] sm:text-3xl">
                      {receipt.queue_code}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${receiptBanner.badgeClass}`}
                    >
                      {receiptBanner.isPriority ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {receiptBanner.isPriority ? 'PRIORITAS ANTREAN' : 'WAITING LIST'}
                    </span>
                    <p className="mt-1.5 text-[11px] font-bold text-zinc-500">
                      {receipt.desil ? `Hasil Cek: Desil ${receipt.desil}` : 'Menunggu Cek Petugas'}
                    </p>
                  </div>
                </div>

                {/* Citizen-facing status note */}
                <div className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${receiptBanner.cardClass}`}>
                  <strong className="font-extrabold">{receiptBanner.title}.</strong>{' '}
                  <span className="opacity-85">{receiptBanner.description}</span>
                </div>

                {/* Detail Grid */}
                <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-2">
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

                {/* Footer signature / timestamp */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4 text-[11px] text-zinc-500">
                  <div>
                    <span className="font-semibold">Tanggal Daftar:</span>{' '}
                    <strong className="text-[#141416]">
                      {formatTanggalIndo(receipt.registered_at)}
                    </strong>
                    {formatJamIndo(receipt.registered_at)
                      ? ` • ${formatJamIndo(receipt.registered_at)} WIB`
                      : ''}
                  </div>
                  <div className="font-bold text-[#CC2331]">
                    Simpan sebagai bukti resmi
                  </div>
                </div>
              </div>
            </article>

            {/* Action Buttons */}
            <div className="print-hide grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#B01B27] active:scale-[0.99] sm:col-span-2"
              >
                <Printer className="h-4 w-4" />
                Cetak Kartu Bukti / Simpan PDF
              </button>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-bold text-[#141416] transition hover:bg-zinc-50"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    Tersalin!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Salin Kode
                  </>
                )}
              </button>
            </div>

            <div className="print-hide text-center">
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
