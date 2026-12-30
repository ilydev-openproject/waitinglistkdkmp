'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FolderOpen,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Save,
  Sparkles,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type { HealthStatus, SessionUser } from '@/lib/types';

interface SetupGuidePanelProps {
  health: HealthStatus;
  codeGsContent: string;
  sessionUser?: SessionUser | null;
  oauthNotice?: { ok: boolean; text: string } | null;
  onClearNotice?: () => void;
  onSessionCleared?: () => void;
  onHealthUpdated?: (next: HealthStatus) => void;
}

export function SetupGuidePanel({
  health,
  codeGsContent,
  sessionUser = null,
  oauthNotice = null,
  onClearNotice,
  onSessionCleared,
  onHealthUpdated,
}: SetupGuidePanelProps) {
  const desaSlug = health.slug || 'pakem';
  const envKeys = health.env_keys || {
    gemini: 'GEMINI_API_KEY',
    gas_url: 'GAS_WEBAPP_URL',
    gas_token: 'GAS_SECRET_TOKEN',
    lock: 'APP_LOCKED',
  };

  const [copied, setCopied] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [testing, setTesting] = useState<'gemini' | 'sheet' | null>(null);
  const [testResult, setTestResult] = useState<{
    target: 'gemini' | 'sheet';
    ok: boolean;
    message: string;
    sheetUrl?: string;
    folderUrl?: string;
  } | null>(null);

  const [provisioning, setProvisioning] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Editable Village Configuration State
  const [kopdesName, setKopdesName] = useState(health.kopdes_name);
  const [desaName, setDesaName] = useState(health.defaults.desa);
  const [kecamatan, setKecamatan] = useState(health.defaults.kecamatan);
  const [kabupaten, setKabupaten] = useState(health.defaults.kabupaten);
  const [provinsi, setProvinsi] = useState(health.defaults.provinsi);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(
    health.gemini_model || 'gemini-3.5-flash-lite'
  );
  const [authRequired, setAuthRequired] = useState(Boolean(health.auth_required));
  const [allowedEmails, setAllowedEmails] = useState(health.allowed_emails || '');
  const [loginUsername, setLoginUsername] = useState(health.login_username || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [locked, setLocked] = useState(Boolean(health.locked));

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(codeGsContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/session', { method: 'POST' });
    onSessionCleared?.();
  };

  const handleProvisionAuto = async () => {
    setProvisioning(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/villages/${encodeURIComponent(desaSlug)}/provision`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal membuat Spreadsheet & Folder Drive.');
      }
      setActionMsg({
        ok: true,
        text: data.message || 'Spreadsheet & Folder Drive berhasil dibuat!',
      });
      if (data.health) onHealthUpdated?.(data.health);
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal auto-setup Google.',
      });
    } finally {
      setProvisioning(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/villages/${encodeURIComponent(desaSlug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kopdes_name: kopdesName,
          desa: desaName,
          kecamatan,
          kabupaten,
          provinsi,
          gemini_api_key: geminiApiKey.trim() || undefined,
          gemini_model: geminiModel,
          auth_required: authRequired,
          allowed_emails: allowedEmails,
          login_username: loginUsername,
          login_password: loginPassword.trim() || undefined,
          locked,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal menyimpan konfigurasi desa.');
      }
      setGeminiApiKey('');
      setLoginPassword('');
      setActionMsg({ ok: true, text: 'Konfigurasi desa berhasil disimpan.' });
      if (data.health) onHealthUpdated?.(data.health);
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTest = async (target: 'gemini' | 'sheet') => {
    setTesting(target);
    setTestResult(null);
    try {
      const res = await fetch('/api/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, desa: desaSlug }),
      });
      const data = await res.json();
      setTestResult({
        target,
        ok: Boolean(res.ok && data?.ok),
        message: data?.message || data?.error || 'Selesai dites.',
        sheetUrl: data?.spreadsheet_url,
        folderUrl: data?.drive_folder_url,
      });
    } catch (err) {
      setTestResult({
        target,
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal mengetes koneksi.',
      });
    } finally {
      setTesting(null);
    }
  };

  const banner = actionMsg || oauthNotice;

  return (
    <div className="space-y-4 pb-12">
      {banner && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            banner.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {banner.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#CC2331]" />
          )}
          <span className="flex-1">{banner.text}</span>
          <button
            type="button"
            onClick={() => {
              setActionMsg(null);
              onClearNotice?.();
            }}
            className="opacity-60 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 0. LINK PENDAFTARAN MANDIRI WARGA */}
      <section className="kdkmp-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
              Link Pendaftaran Mandiri Warga
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Bagikan ke warga: Cek Desil (1–4 prioritas, 6–10 waiting list) → No. WA → KTP &amp; KK → Cetak kartu bukti berlogo Kopdes.
            </p>
            <code className="mt-2 inline-block rounded-lg bg-[#F8F8FA] px-2.5 py-1 font-mono text-xs font-bold text-[#CC2331] ring-1 ring-black/[0.06]">
              /{desaSlug}/daftar
            </code>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <a
              href={`/${encodeURIComponent(desaSlug)}/daftar`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
            >
              Buka Halaman
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={async () => {
                try {
                  const fullUrl = `${window.location.origin}/${desaSlug}/daftar`;
                  await navigator.clipboard.writeText(fullUrl);
                  setCopiedPublicLink(true);
                  setTimeout(() => setCopiedPublicLink(false), 2200);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#CC2331] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#B01B27]"
            >
              {copiedPublicLink ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Link Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Salin Link Warga
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 1. AUTO SETUP GOOGLE SPREADSHEET & DRIVE */}
      <section className="kdkmp-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
              Otomatis Spreadsheet &amp; Google Drive (Dari Email Login)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Login dengan akun Google desa, lalu klik 1 tombol untuk membuat Spreadsheet &amp; Folder arsip foto secara otomatis.
            </p>
          </div>
          {sessionUser ? (
            <div className="flex items-center gap-2 rounded-full border border-zinc-200 bg-[#F8F8FA] py-1 pl-3 pr-1.5 text-xs">
              <span className="font-bold text-[#141416]">{sessionUser.email}</span>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar Google"
                className="rounded-full bg-white p-1 text-zinc-500 shadow-2xs hover:text-[#CC2331]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <a
              href={`/api/auth/google/start?returnTo=/${encodeURIComponent(desaSlug)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141416] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-black active:scale-[0.98]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Login dengan Google
            </a>
          )}
        </div>

        {/* Readiness status of server infra for Auto-OAuth */}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
              health.oauth_configured
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
            }`}
          >
            Google OAuth: {health.oauth_configured ? 'Siap' : 'GOOGLE_CLIENT_ID belum diset'}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
              health.database_configured
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            Neon Postgres:{' '}
            {health.database_configured ? 'Terhubung' : 'Mode File Lokal (Isi DATABASE_URL di Vercel)'}
          </span>
        </div>

        <div className="mt-4 rounded-2xl border border-black/[0.06] bg-[#F8F8FA] p-4">
          {health.storage_mode === 'google_oauth' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Terhubung Otomatis via Google Account
                  </span>
                  <p className="mt-1 text-xs text-zinc-600">
                    Pemilik Drive &amp; Sheet:{' '}
                    <strong className="text-[#141416]">{health.owner_email}</strong>
                  </p>
                </div>

                {sessionUser && health.can_manage && (
                  <button
                    type="button"
                    disabled={provisioning}
                    onClick={handleProvisionAuto}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {provisioning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5 text-[#CC2331]" />
                    )}
                    Buat Spreadsheet &amp; Drive Baru
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {health.spreadsheet_url && (
                  <a
                    href={health.spreadsheet_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-50"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Buka Google Spreadsheet
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {health.drive_folder_url && (
                  <a
                    href={health.drive_folder_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-zinc-800 ring-1 ring-zinc-200 transition hover:bg-zinc-50"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#CC2331]" />
                    Buka Folder Drive Foto
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-[#141416]">
                  {sessionUser
                    ? `Akun ${sessionUser.email} siap membuat Spreadsheet & Drive`
                    : 'Hubungkan akun Google desa untuk membuat Sheet & Folder Drive'}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Otomatis membuat file Spreadsheet (Waiting_List + Anggota_KK) dan folder arsip foto KTP/KK di Google Drive akun yang login.
                </p>
              </div>

              {sessionUser ? (
                <button
                  type="button"
                  disabled={provisioning || !health.oauth_configured}
                  onClick={handleProvisionAuto}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#B01B27] active:scale-[0.98] disabled:opacity-50"
                >
                  {provisioning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  Buat Otomatis Sheet &amp; Drive
                </button>
              ) : (
                <a
                  href={`/api/auth/google/start?returnTo=/${encodeURIComponent(desaSlug)}`}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#B01B27] active:scale-[0.98]"
                >
                  <LogIn className="h-4 w-4" />
                  Login &amp; Setup Otomatis
                </a>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. PENGATURAN PROFIL DESA, GEMINI AI & AKSES */}
      <form onSubmit={handleSaveConfig} className="kdkmp-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
              Konfigurasi Koperasi, Gemini AI &amp; Akses
            </h2>
            <p className="text-xs text-zinc-500">
              Ubah profil desa, tempel Gemini API Key khusus desa ini, atau batasi akses login.
            </p>
          </div>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-[#F8F8FA] px-3 py-1.5 text-[11px] font-bold text-[#CC2331] hover:bg-white"
          >
            Buat Gemini Key di AI Studio <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Nama Koperasi
            </label>
            <input
              type="text"
              value={kopdesName}
              onChange={(e) => setKopdesName(e.target.value)}
              className="kdkmp-field text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Desa / Kelurahan (Validasi KTP)
            </label>
            <input
              type="text"
              value={desaName}
              onChange={(e) => setDesaName(e.target.value.toUpperCase())}
              className="kdkmp-field text-sm uppercase"
            />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Kecamatan
              </label>
              <input
                type="text"
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                className="kdkmp-field text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Kabupaten
              </label>
              <input
                type="text"
                value={kabupaten}
                onChange={(e) => setKabupaten(e.target.value)}
                className="kdkmp-field text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Provinsi
              </label>
              <input
                type="text"
                value={provinsi}
                onChange={(e) => setProvinsi(e.target.value)}
                className="kdkmp-field text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Gemini API Key ({desaSlug})
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder={
                health.gemini_configured
                  ? '•••••••• (Kosongkan jika tetap pakai key aktif)'
                  : 'Tempel API Key AI Studio...'
              }
              className="kdkmp-field font-mono text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Model Gemini AI
            </label>
            <select
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="kdkmp-field text-sm"
            >
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Stabil Free Tier)</option>
              <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-[#F8F8FA] p-3.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#141416]">
            <input
              type="checkbox"
              checked={authRequired}
              onChange={(e) => setAuthRequired(e.target.checked)}
              className="h-4 w-4 rounded accent-[#CC2331]"
            />
            Wajibkan Login Google untuk membuka halaman /{desaSlug}
          </label>
          {authRequired && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-500">
                Daftar Email Petugas Diizinkan (pisahkan dengan koma; pemilik otomatis diizinkan)
              </label>
              <input
                type="text"
                value={allowedEmails}
                onChange={(e) => setAllowedEmails(e.target.value)}
                placeholder="petugas1@gmail.com, petugas2@gmail.com"
                className="kdkmp-field text-xs"
              />
            </div>
          )}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#141416]">
                Akun Login Aplikasi Mobile (Multi-Device)
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  health.login_configured
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-zinc-200 text-zinc-600'
                }`}
              >
                {health.login_configured ? 'Aktif' : 'Belum Diatur'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-500">
                  Username Login Desa
                </label>
                <input
                  type="text"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder={`contoh: ${desaSlug}`}
                  className="kdkmp-field text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-500">
                  Password Baru {health.login_configured ? '(kosongkan jika tetap)' : ''}
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="kdkmp-field text-xs"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#CC2331]">
            <input
              type="checkbox"
              checked={locked}
              onChange={(e) => setLocked(e.target.checked)}
              className="h-4 w-4 rounded accent-[#CC2331]"
            />
            Kunci Pendataan Desa Ini (tutup semua input &amp; antrean sementara)
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingConfig || !health.can_manage}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#141416] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-black active:scale-[0.98] disabled:opacity-50"
          >
            {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {health.can_manage ? 'Simpan Konfigurasi' : 'Login akun pemilik untuk mengubah'}
          </button>
        </div>
      </form>

      {/* 3. STATUS KONEKSI SERVER & TES */}
      <section className="kdkmp-card p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
          Status &amp; Tes Koneksi Aktif
        </h2>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-[#141416]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF2F3] text-[#CC2331]">
                  <Sparkles className="h-4 w-4" />
                </span>
                Gemini Vision AI
              </span>
              {health.gemini_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  <XCircle className="h-3 w-3" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Model: <code className="font-mono font-semibold text-zinc-700">{health.gemini_model}</code>
            </p>
            <button
              type="button"
              disabled={!health.can_manage || !health.gemini_configured || testing !== null}
              onClick={() => handleTest('gemini')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            >
              {testing === 'gemini' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Gemini AI
            </button>
          </div>

          <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-[#141416]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Database className="h-4 w-4" />
                </span>
                Spreadsheet &amp; Drive
              </span>
              {health.sheet_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  <XCircle className="h-3 w-3" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Mode:{' '}
              <code className="font-mono font-semibold text-zinc-700">
                {health.storage_mode === 'google_oauth'
                  ? 'Google OAuth API'
                  : health.storage_mode === 'apps_script'
                    ? 'Apps Script WebApp'
                    : 'Belum Terhubung'}
              </code>
            </p>
            <button
              type="button"
              disabled={!health.can_manage || !health.sheet_configured || testing !== null}
              onClick={() => handleTest('sheet')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            >
              {testing === 'sheet' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Spreadsheet &amp; Drive
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-3 rounded-2xl border px-4 py-3 text-sm ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="font-semibold">{testResult.message}</div>
            <div className="mt-1 flex flex-wrap gap-3">
              {testResult.sheetUrl && (
                <a
                  href={testResult.sheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold underline"
                >
                  Buka Google Spreadsheet <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {testResult.folderUrl && (
                <a
                  href={testResult.folderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold underline"
                >
                  Buka Folder Drive Foto <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4. FALLBACK APPS SCRIPT (OPTIONAL) */}
      <details className="kdkmp-card p-4 sm:p-5">
        <summary className="flex cursor-pointer items-center justify-between text-xs font-extrabold text-[#141416] sm:text-sm">
          <span>Mode Manual / Alternatif: Google Apps Script ({desaSlug}/Code.gs)</span>
          <Lock className="h-4 w-4 text-zinc-400" />
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-500">
              Pakai cara ini hanya jika belum memakai Google OAuth. Env fallback:{' '}
              <code className="font-mono font-bold text-zinc-700">{envKeys.gas_url}</code>
            </p>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141416] px-3 py-1.5 text-xs font-bold text-white hover:bg-black"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Script Tersalin!' : 'Salin Code.gs'}
            </button>
          </div>
          <pre className="max-h-64 overflow-auto rounded-xl bg-[#141416] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-100">
            {codeGsContent}
          </pre>
        </div>
      </details>
    </div>
  );
}
