'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  ClipboardList,
  Download,
  LayoutGrid,
  Lock,
  LogIn,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import type { ApplicantRecord, HealthStatus, SessionUser } from '@/lib/types';
import { ScanAndInputForm } from './ScanAndInputForm';
import { SetupGuidePanel } from './SetupGuidePanel';
import { WaitingListPanel } from './WaitingListPanel';

interface AppWorkspaceProps {
  health: HealthStatus;
  codeGsContent: string;
  initialSession?: SessionUser | null;
}

type ActiveTab = 'list' | 'input' | 'setup';

export function AppWorkspace({
  health: initialHealth,
  codeGsContent,
  initialSession = null,
}: AppWorkspaceProps) {
  const [health, setHealth] = useState<HealthStatus>(initialHealth);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(initialSession);
  const [activeTab, setActiveTab] = useState<ActiveTab>('list');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [editingRecord, setEditingRecord] = useState<ApplicantRecord | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [oauthNotice, setOauthNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showApkPromo, setShowApkPromo] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const seen = window.localStorage.getItem('kopdes_apk_promo_seen_v2');
      if (!seen) {
        setShowApkPromo(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissApkPromo = () => {
    setShowApkPromo(false);
    try {
      window.localStorage.setItem('kopdes_apk_promo_seen_v2', '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const oauth = url.searchParams.get('oauth');
    const oauthErr = url.searchParams.get('oauth_error');
    if (oauth === 'connected') {
      setOauthNotice({
        ok: true,
        text: 'Akun Google berhasil terhubung! Sekarang klik "Buat Otomatis Spreadsheet & Folder Drive".',
      });
      setActiveTab('setup');
      url.searchParams.delete('oauth');
      window.history.replaceState({}, '', url.toString());
    } else if (oauthErr) {
      setOauthNotice({ ok: false, text: oauthErr });
      setActiveTab('setup');
      url.searchParams.delete('oauth_error');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const handleGlobalSearchChange = (value: string) => {
    setGlobalSearch(value);
    if (value.trim() && activeTab !== 'list') {
      setActiveTab('list');
    }
  };

  if (health.access_denied) {
    return (
      <main className="min-h-screen bg-[#F5F5F7]">
        <div className="h-1 w-full bg-[#CC2331]" />
        <div className="flex min-h-[calc(100vh-4px)] items-center justify-center p-5">
          <div className="kdkmp-card w-full max-w-md p-8 text-center">
            <img
              src="/images/logo-kdkmp.png"
              alt="Logo KDKMP Merah Putih"
              className="mx-auto mb-5 h-20 w-auto object-contain"
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold tracking-tight text-[#141416]">
              Login Diperlukan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              Akses ke <strong className="text-[#141416]">{health.kopdes_name}</strong> dibatasi
              khusus petugas terdaftar.
              {sessionUser
                ? ` Akun saat ini (${sessionUser.email}) belum terdaftar di daftar izin.`
                : ' Silakan login dengan akun Google Anda.'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <a
                href={`/api/auth/google/start?returnTo=/${encodeURIComponent(health.slug)}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#CC2331] px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#B01B27]"
              >
                <LogIn className="h-4 w-4" />
                {sessionUser ? 'Ganti Akun Google' : 'Login dengan Google'}
              </a>
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Kembali ke Portal Semua Kopdes
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (health.locked) {
    return (
      <main className="min-h-screen bg-[#F5F5F7]">
        <div className="h-1 w-full bg-[#CC2331]" />
        <div className="flex min-h-[calc(100vh-4px)] items-center justify-center p-5">
          <div className="kdkmp-card w-full max-w-md p-8 text-center">
            <img
              src="/images/logo-kdkmp.png"
              alt="Logo KDKMP Merah Putih"
              className="mx-auto mb-5 h-20 w-auto object-contain"
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold tracking-tight text-[#141416]">
              Pendataan Telah Ditutup
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              Input data KTP &amp; KK Waiting List Gas LPG untuk{' '}
              <strong className="text-[#141416]">{health.kopdes_name}</strong> sudah selesai dan
              akses aplikasi ini telah dikunci oleh Admin.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Semua Koperasi Desa
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const systemReady = health.sheet_configured;

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7]">
      <div className="h-[3px] w-full bg-[#CC2331]" />

      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-white/88 backdrop-blur-xl">
        <div className="mx-auto max-w-4xl px-3.5 pb-2.5 pt-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <Link
                href="/"
                title="Kembali ke Portal Semua Koperasi"
                className="shrink-0 transition hover:opacity-80"
              >
                <img
                  src="/images/logo-kdkmp.png"
                  alt="Logo KDKMP Merah Putih"
                  className="h-9 w-auto object-contain sm:h-11"
                />
              </Link>
              <div className="h-6 w-px bg-zinc-200 sm:h-7" />
              <div className="min-w-0">
                <h1 className="truncate text-[13px] font-extrabold tracking-tight text-[#141416] sm:text-base">
                  {health.kopdes_name}
                </h1>
                <p className="truncate text-[11px] font-medium text-zinc-500">
                  Waiting List Gas LPG • <span className="font-mono">/{health.slug}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/"
                title="Daftar Semua Koperasi"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-200/90 bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-600 transition hover:bg-zinc-50 hover:text-[#141416]"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Kopdes</span>
              </Link>

              <div className="hidden items-center gap-2 rounded-full border border-zinc-200/90 bg-[#F5F5F7] px-3.5 py-2 transition focus-within:border-[#CC2331] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#CC2331]/10 sm:flex sm:w-56">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => handleGlobalSearchChange(e.target.value)}
                  placeholder="Cari Nama, NIK, KK, Dusun..."
                  className="w-full bg-transparent text-xs font-medium text-[#141416] placeholder:text-zinc-400 focus:outline-none"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                    title="Hapus pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  systemReady
                    ? 'border-emerald-200 bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100'
                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    systemReady ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span className="sm:hidden">{systemReady ? 'Siap' : 'Setup'}</span>
                <span className="hidden sm:inline">
                  {systemReady ? 'OCR & Sheet Aktif' : 'Cek Setup'}
                </span>
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-zinc-200/80 bg-[#F5F5F7] px-3.5 py-2.5 transition focus-within:border-[#CC2331] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#CC2331]/10 sm:hidden">
            <Search className="h-4 w-4 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => handleGlobalSearchChange(e.target.value)}
              placeholder="Cari Nama, NIK, No. KK, Dusun..."
              className="w-full bg-transparent text-sm font-medium text-[#141416] placeholder:text-zinc-400 focus:outline-none"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="rounded-full bg-zinc-200/80 p-1 text-zinc-600"
                title="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <nav className="mt-2.5 grid grid-cols-3 gap-1 rounded-2xl bg-[#EFEFF2] p-1">
            <TabButton
              active={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              icon={<ClipboardList className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              label="Antrean"
            />
            <TabButton
              active={activeTab === 'input'}
              onClick={() => setActiveTab('input')}
              icon={<Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              label="Input Warga"
            />
            <TabButton
              active={activeTab === 'setup'}
              onClick={() => setActiveTab('setup')}
              icon={<Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              label="Konfigurasi"
            />
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-3.5 pt-4 sm:px-6 sm:pt-6">
        {activeTab === 'list' && (
          <WaitingListPanel
            health={health}
            refreshSignal={refreshSignal}
            globalSearch={globalSearch}
            onClearSearch={() => setGlobalSearch('')}
            onGoInput={() => {
              setEditingRecord(null);
              setActiveTab('input');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onEditRecord={(record) => {
              setEditingRecord(record);
              setActiveTab('input');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoSetup={() => setActiveTab('setup')}
          />
        )}

        {activeTab === 'input' && (
          <ScanAndInputForm
            health={health}
            editingRecord={editingRecord}
            onCancelEdit={() => setEditingRecord(null)}
            onSavedSuccess={() => {
              setEditingRecord(null);
              setRefreshSignal((n) => n + 1);
            }}
          />
        )}

        {activeTab === 'setup' && (
          <SetupGuidePanel
            health={health}
            codeGsContent={codeGsContent}
            sessionUser={sessionUser}
            oauthNotice={oauthNotice}
            onClearNotice={() => setOauthNotice(null)}
            onSessionCleared={() => setSessionUser(null)}
            onHealthUpdated={(nextHealth) => {
              setHealth(nextHealth);
              setRefreshSignal((n) => n + 1);
            }}
          />
        )}
      </main>

      <footer className="mt-8 border-t border-black/[0.05] bg-white/60 py-4 text-center text-[11px] text-zinc-400">
        <span className="font-semibold text-zinc-600">{health.kopdes_name}</span> • Waiting List Gas LPG
      </footer>

      {showApkPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/10">
            <div className="bg-gradient-to-br from-[#D92636] to-[#9C1521] p-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20">
                    <Smartphone className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-white/80">
                      Aplikasi Android Resmi
                    </p>
                    <h2 className="text-base font-extrabold">Kopdes Merah Putih LPG</h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissApkPromo}
                  className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-zinc-600">
                Gunakan aplikasi Android untuk pendataan dan pengambilan gas lebih cepat di{' '}
                <strong className="text-[#141416]">{health.kopdes_name}</strong>:
              </p>
              <ul className="space-y-1.5 text-xs text-zinc-700">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#CC2331]" />
                  <span>Kelola antrean &amp; konfirmasi ambil gas langsung dari HP</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#CC2331]" />
                  <span>Scan KTP &amp; KK otomatis dengan AI OCR langsung di HP</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#CC2331]" />
                  <span>Auto-update langsung dari aplikasi saat versi baru rilis</span>
                </li>
              </ul>

              <div className="flex flex-col gap-2 pt-1">
                <a
                  href="/downloads/kopdes-lpg.apk"
                  download="kopdes-lpg.apk"
                  onClick={dismissApkPromo}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-4 py-3 text-xs font-extrabold text-white shadow-md transition hover:bg-[#b51c29]"
                >
                  <Download className="h-4 w-4" />
                  <span>Download APK Android (v1.10.5)</span>
                </a>
                <button
                  type="button"
                  onClick={dismissApkPromo}
                  className="w-full rounded-2xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
                >
                  Lanjut di Web Saja
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all active:scale-[0.98] sm:text-sm ${
        active
          ? 'bg-white text-[#CC2331] shadow-[0_1px_3px_rgba(16,24,40,0.08)]'
          : 'text-zinc-500 hover:text-[#141416]'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
