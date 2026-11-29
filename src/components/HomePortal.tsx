'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { HealthStatus, SessionUser } from '@/lib/types';

interface HomePortalProps {
  initialVillages: HealthStatus[];
  initialSession: SessionUser | null;
}

type PortalTab = 'all' | 'ready' | 'setup';

export function HomePortal({ initialVillages, initialSession }: HomePortalProps) {
  const [villages, setVillages] = useState<HealthStatus[]>(initialVillages);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(initialSession);
  const [tab, setTab] = useState<PortalTab>('all');
  const [query, setQuery] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [newDesa, setNewDesa] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newKopdesName, setNewKopdesName] = useState('');
  const [newKecamatan, setNewKecamatan] = useState('Sukolilo');
  const [newKabupaten, setNewKabupaten] = useState('Pati');
  const [newProvinsi, setNewProvinsi] = useState('Jawa Tengah');
  const [newGeminiKey, setNewGeminiKey] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');

  const counts = useMemo(() => {
    let ready = 0;
    let setup = 0;
    for (const v of villages) {
      if (v.gemini_configured && v.sheet_configured && !v.locked) ready++;
      else setup++;
    }
    return { all: villages.length, ready, setup };
  }, [villages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return villages.filter((v) => {
      const isReady = v.gemini_configured && v.sheet_configured && !v.locked;
      if (tab === 'ready' && !isReady) return false;
      if (tab === 'setup' && isReady) return false;
      if (!q) return true;
      return (
        v.kopdes_name.toLowerCase().includes(q) ||
        v.slug.toLowerCase().includes(q) ||
        v.defaults.desa.toLowerCase().includes(q) ||
        v.defaults.kecamatan.toLowerCase().includes(q) ||
        v.defaults.kabupaten.toLowerCase().includes(q)
      );
    });
  }, [villages, tab, query]);

  const handleLogout = async () => {
    await fetch('/api/auth/session', { method: 'POST' });
    setSessionUser(null);
  };

  const handleDesaInput = (val: string) => {
    const upper = val.toUpperCase();
    setNewDesa(upper);
    const autoSlug = val
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]+/g, '')
      .replace(/\s+/g, '-');
    setNewSlug(autoSlug);
    if (!newKopdesName || newKopdesName.startsWith('Kopdes Merah Putih Desa ')) {
      setNewKopdesName(val.trim() ? `Kopdes Merah Putih Desa ${val.trim()}` : '');
    }
  };

  const handleCreateVillage = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    setAdding(true);
    try {
      const res = await fetch('/api/villages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: newSlug,
          desa: newDesa,
          kopdes_name: newKopdesName,
          kecamatan: newKecamatan,
          kabupaten: newKabupaten,
          provinsi: newProvinsi,
          gemini_api_key: newGeminiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.village) {
        throw new Error(data?.error || 'Gagal menambahkan koperasi desa.');
      }
      setVillages((prev) => [...prev, data.village]);
      setShowAddModal(false);
      setNewDesa('');
      setNewSlug('');
      setNewKopdesName('');
      setNewGeminiKey('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Gagal menambah desa.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7]">
      <div className="h-[3px] w-full bg-[#CC2331]" />

      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/88 backdrop-blur-xl">
        <div className="mx-auto max-w-4xl px-3.5 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <img
                src="/images/logo-kdkmp.png"
                alt="Logo KDKMP Merah Putih"
                className="h-9 w-auto shrink-0 object-contain sm:h-11"
              />
              <div className="h-6 w-px bg-zinc-200 sm:h-7" />
              <div className="min-w-0">
                <h1 className="truncate text-[13px] font-extrabold tracking-tight text-[#141416] sm:text-base">
                  Kopdes Merah Putih
                </h1>
                <p className="truncate text-[11px] font-medium text-zinc-500">
                  Portal Waiting List Gas LPG
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-full border border-zinc-200/90 bg-[#F5F5F7] px-3.5 py-2 transition focus-within:border-[#CC2331] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#CC2331]/10 sm:flex sm:w-56">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari desa atau koperasi..."
                  className="w-full bg-transparent text-xs font-medium text-[#141416] placeholder:text-zinc-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {sessionUser ? (
                <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white py-1 pl-2.5 pr-1.5 text-[11px]">
                  <span className="max-w-[110px] truncate font-bold text-[#141416] sm:max-w-[150px]">
                    {sessionUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Keluar akun Google"
                    className="rounded-full bg-[#F5F5F7] p-1 text-zinc-500 hover:bg-red-50 hover:text-[#CC2331]"
                  >
                    <LogOut className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <a
                  href="/api/auth/google/start?returnTo=/"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#141416] px-3 py-2 text-[11px] font-bold text-white transition hover:bg-black active:scale-[0.98]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Login Google</span>
                </a>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-zinc-200/80 bg-[#F5F5F7] px-3.5 py-2.5 transition focus-within:border-[#CC2331] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#CC2331]/10 sm:hidden">
            <Search className="h-4 w-4 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari desa atau koperasi..."
              className="w-full bg-transparent text-sm font-medium text-[#141416] placeholder:text-zinc-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="rounded-full bg-zinc-200/80 p-1 text-zinc-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <nav className="mt-2.5 grid grid-cols-3 gap-1 rounded-2xl bg-[#EFEFF2] p-1">
            <PortalTabButton
              active={tab === 'all'}
              onClick={() => setTab('all')}
              label={`Semua (${counts.all})`}
            />
            <PortalTabButton
              active={tab === 'ready'}
              onClick={() => setTab('ready')}
              label={`Siap (${counts.ready})`}
            />
            <PortalTabButton
              active={tab === 'setup'}
              onClick={() => setTab('setup')}
              label={`Setup (${counts.setup})`}
            />
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-3.5 pt-5 pb-12 sm:px-6 sm:pt-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#141416] sm:text-lg">
              Daftar Koperasi Desa
            </h2>
            <p className="text-xs text-zinc-500 sm:text-sm">
              Pilih koperasi desa untuk antrean, scan KTP/KK, dan setup otomatis Spreadsheet &amp; Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#CC2331] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#B01B27] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Tambah Koperasi
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="kdkmp-card p-10 text-center">
            <p className="text-sm font-bold text-[#141416]">Tidak ada koperasi yang cocok.</p>
            <p className="mt-1 text-xs text-zinc-500">
              Ubah kata kunci pencarian atau pilih tab Semua.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {filtered.map((v) => {
              const ready = v.gemini_configured && v.sheet_configured && !v.locked;
              return (
                <Link
                  key={v.slug}
                  href={`/${v.slug}`}
                  className="kdkmp-card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md active:scale-[0.99] sm:p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331] ring-1 ring-[#CC2331]/10">
                          <Building2 className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <span className="inline-block rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-600">
                            /{v.slug}
                          </span>
                          <h3 className="mt-1 text-sm font-extrabold leading-snug text-[#141416] group-hover:text-[#CC2331] sm:text-base">
                            {v.kopdes_name}
                          </h3>
                        </div>
                      </div>

                      {v.locked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-extrabold text-[#CC2331] ring-1 ring-red-200">
                          <Lock className="h-3 w-3" />
                          Dikunci
                        </span>
                      ) : ready ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Siap
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-200">
                          <Wrench className="h-3 w-3" />
                          Setup
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-1.5 text-xs text-zinc-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      <span className="truncate">
                        Desa {v.defaults.desa}
                        {v.defaults.kecamatan ? ` • Kec. ${v.defaults.kecamatan}` : ''}
                        {v.defaults.kabupaten ? ` • Kab. ${v.defaults.kabupaten}` : ''}
                      </span>
                    </div>

                    {v.owner_email && (
                      <p className="mt-1.5 truncate text-[11px] text-zinc-400">
                        Akun Google: <span className="font-semibold text-zinc-600">{v.owner_email}</span>
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          v.gemini_configured
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        Gemini AI: {v.gemini_configured ? 'Aktif' : 'Belum Diset'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          v.sheet_configured
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        <Database className="h-3 w-3" />
                        Sheet &amp; Drive: {v.sheet_configured ? 'Aktif' : 'Belum Diset'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-extrabold text-[#CC2331]">
                    <span>
                      {ready ? 'Buka Antrean & Input Warga' : 'Buka & Atur Koneksi Google'}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}

            {tab === 'all' && !query.trim() && (
              <>
                {[
                  {slug: 'sumbersoko', name: 'Desa Sumbersoko', kopdes: 'Kopdes Merah Putih Desa Sumbersoko'},
                  {slug: 'porang-paring', name: 'Desa Porang Paring', kopdes: 'Kopdes Merah Putih Desa Porang Paring'},
                  {slug: 'wegil', name: 'Desa Wegil', kopdes: 'Kopdes Merah Putih Desa Wegil'},
                  {slug: 'kedungwinong', name: 'Desa Kedungwinong', kopdes: 'Kopdes Merah Putih Desa Kedungwinong'},
                  {slug: 'baleadi', name: 'Desa Baleadi', kopdes: 'Kopdes Merah Putih Desa Baleadi'},
                  {slug: 'cengkalsewu', name: 'Desa Cengkalsewu', kopdes: 'Kopdes Merah Putih Desa Cengkalsewu'},
                  {slug: 'kedumulyo', name: 'Desa Kedumulyo', kopdes: 'Kopdes Merah Putih Desa Kedumulyo'},
                  {slug: 'kasiyan', name: 'Desa Kasiyan', kopdes: 'Kopdes Merah Putih Desa Kasiyan'},
                  {slug: 'gadudero', name: 'Desa Gadudero', kopdes: 'Kopdes Merah Putih Desa Gadudero'},
                ].map(v => (
                  <div
                    key={v.slug}
                    className="kdkmp-card relative flex flex-col justify-between overflow-hidden p-4 select-none sm:p-5"
                  >
                    {/* Card content — mirroring active card, blurred behind overlay */}
                    <div className="pointer-events-none blur-[2px] opacity-60">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331] ring-1 ring-[#CC2331]/10">
                              <Building2 className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <span className="inline-block rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-600">
                                /{v.slug}
                              </span>
                              <h3 className="mt-1 text-sm font-extrabold leading-snug text-[#141416] sm:text-base">
                                {v.kopdes}
                              </h3>
                            </div>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-200">
                            <Wrench className="h-3 w-3" />
                            Maintenance
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 text-xs text-zinc-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <span className="truncate">
                            {v.name} • Kec. Sukolilo • Kab. Pati
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-500">
                            <Sparkles className="h-3 w-3" />
                            Gemini AI: Belum Diset
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-500">
                            <Database className="h-3 w-3" />
                            Sheet &amp; Drive: Belum Diset
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pointer-events-none mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-extrabold text-[#CC2331] blur-[2px] opacity-60">
                      <span>Segera Tersedia</span>
                      <ArrowRight className="h-4 w-4" />
                    </div>

                    {/* Overlay */}
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-white/60 p-4 text-center backdrop-blur-[1px]">
                      <span className="mb-1 inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 ring-1 ring-amber-200/80 shadow-xs">
                        <Wrench className="h-4 w-4" />
                      </span>
                      <span className="rounded-full bg-[#141416] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs">
                        Under Maintenance
                      </span>
                      <p className="mt-1 text-sm font-extrabold text-[#141416]">{v.kopdes}</p>
                      <p className="font-mono text-[11px] font-bold text-zinc-500">/{v.slug}</p>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </main>

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleCreateVillage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#141416]">
                Tambah Koperasi Desa Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {addError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
                {addError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Nama Desa *
                </label>
                <input
                  type="text"
                  required
                  value={newDesa}
                  onChange={(e) => handleDesaInput(e.target.value)}
                  placeholder="PORANG PARING"
                  className="kdkmp-field text-sm uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  URL Slug *
                </label>
                <input
                  type="text"
                  required
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))}
                  placeholder="porang-paring"
                  className="kdkmp-field font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Nama Koperasi
              </label>
              <input
                type="text"
                value={newKopdesName}
                onChange={(e) => setNewKopdesName(e.target.value)}
                placeholder="Kopdes Merah Putih Desa Porang Paring"
                className="kdkmp-field text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Kecamatan
                </label>
                <input
                  type="text"
                  value={newKecamatan}
                  onChange={(e) => setNewKecamatan(e.target.value)}
                  className="kdkmp-field text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Kabupaten
                </label>
                <input
                  type="text"
                  value={newKabupaten}
                  onChange={(e) => setNewKabupaten(e.target.value)}
                  className="kdkmp-field text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Provinsi
                </label>
                <input
                  type="text"
                  value={newProvinsi}
                  onChange={(e) => setNewProvinsi(e.target.value)}
                  className="kdkmp-field text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Gemini API Key (Opsional, bisa diisi nanti)
              </label>
              <input
                type="password"
                value={newGeminiKey}
                onChange={(e) => setNewGeminiKey(e.target.value)}
                placeholder="Tempel API Key AI Studio..."
                className="kdkmp-field font-mono text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={adding}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#CC2331] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#B01B27] disabled:opacity-50"
              >
                {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simpan &amp; Buat Workspace
              </button>
            </div>
          </form>
        </div>
      )}

      <footer className="border-t border-black/[0.05] bg-white/60 py-4 text-center text-[11px] text-zinc-400">
        <span className="font-semibold text-zinc-600">Koperasi Desa Merah Putih</span> • Multi-Desa Waiting List Gas LPG
      </footer>
    </div>
  );
}

function PortalTabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-2.5 py-2 text-xs font-bold transition active:scale-[0.98] sm:text-sm ${
        active
          ? 'bg-white text-[#CC2331] shadow-[0_1px_3px_rgba(16,24,40,0.08)]'
          : 'text-zinc-500 hover:text-[#141416]'
      }`}
    >
      {label}
    </button>
  );
}
