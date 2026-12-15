'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  IdCard,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
  PackageCheck,
} from 'lucide-react';
import { DESIL_VALUES, getDesilMeta } from '@/lib/desil';
import {
  buildMonthlyKkPickupsMap,
  countPickupsInMonth,
  formatPickupDates,
  getCurrentJakartaMonth,
  getEffectivePickupDates,
  getHouseholdPickupSummary,
} from '@/lib/pickupHistory';
import {
  DEFAULT_RECOMMENDATION_SETTINGS,
  getCitizenAgeYears,
  loadRecommendationSettings,
  RECOMMENDATION_CRITERIA_META,
  saveRecommendationSettings,
  sortByRecommendation,
  type RecommendationSettings,
} from '@/lib/recommendation';
import type { ApplicantRecord, HealthStatus, QueueStatus } from '@/lib/types';
import { QUEUE_STATUSES } from '@/lib/validators';
import { BoxSelect, type BoxSelectOption } from './BoxSelect';
import { CekDesilWidget } from './CekDesilWidget';
import { LoadingProgressPopup } from './LoadingProgressPopup';
import { PriorityRecommendationModal } from './PriorityRecommendationModal';

const STATUS_SELECT_OPTIONS: BoxSelectOption<QueueStatus>[] = [
  { value: 'MENUNGGU', label: 'MENUNGGU', dotClass: 'bg-amber-500' },
  { value: 'TERVERIFIKASI', label: 'TERVERIFIKASI', dotClass: 'bg-blue-500' },
  { value: 'DIHUBUNGI', label: 'DIHUBUNGI', dotClass: 'bg-purple-500' },
  { value: 'SUDAH AMBIL', label: 'SUDAH AMBIL', dotClass: 'bg-emerald-500' },
  { value: 'DITOLAK', label: 'DITOLAK', dotClass: 'bg-[#CC2331]' },
];

const DESIL_SELECT_OPTIONS: BoxSelectOption<string>[] = [
  { value: '', label: 'Desil: Belum Dicek', dotClass: 'bg-zinc-400' },
  ...DESIL_VALUES.map((d) => {
    const meta = getDesilMeta(d);
    return {
      value: d,
      label:
        meta.tier === 'green'
          ? `Desil ${d} • Hijau`
          : meta.tier === 'yellow'
            ? `Desil ${d} • Kuning`
            : `Desil ${d} • Merah`,
      dotClass: meta.dotClass,
    };
  }),
];

interface WaitingListPanelProps {
  health: HealthStatus;
  refreshSignal: number;
  globalSearch: string;
  onClearSearch: () => void;
  onGoInput: () => void;
  onEditRecord: (record: ApplicantRecord) => void;
  onGoSetup: () => void;
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'TERVERIFIKASI':
      return 'bg-blue-50 text-blue-700 ring-blue-200';
    case 'DIHUBUNGI':
      return 'bg-purple-50 text-purple-700 ring-purple-200';
    case 'SUDAH AMBIL':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'DITOLAK':
      return 'bg-red-50 text-[#CC2331] ring-red-200';
    default:
      return 'bg-amber-50 text-amber-800 ring-amber-200';
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getDriveThumbnailUrl(driveUrl: string): string {
  const match =
    driveUrl.match(/\/d\/([a-zA-Z0-9_-]+)/) || driveUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (!match?.[1]) return '';
  return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
}

export function WaitingListPanel({
  health,
  refreshSignal,
  globalSearch,
  onClearSearch,
  onGoInput,
  onEditRecord,
  onGoSetup,
}: WaitingListPanelProps) {
  const desaSlug = health.slug || 'pakem';
  const cacheKey = `kopdes_${desaSlug}_waiting_cache_v1`;

  const [items, setItems] = useState<ApplicantRecord[]>([]);
  const [sheetUrl, setSheetUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentJakartaMonth());
  const [recommendActive, setRecommendActive] = useState(false);
  const [recSettings, setRecSettings] = useState<RecommendationSettings>(
    DEFAULT_RECOMMENDATION_SETTINGS
  );
  const [showRecModal, setShowRecModal] = useState(false);

  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<ApplicantRecord | null>(null);

  useEffect(() => {
    setRecSettings(loadRecommendationSettings());
  }, []);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems((prev) => (prev.length === 0 ? parsed : prev));
        }
      }
    } catch {
      // ignore
    }
  }, [cacheKey]);

  const loadData = useCallback(async () => {
    if (!health.sheet_configured) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/applicants?desa=${encodeURIComponent(desaSlug)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal memuat data dari Google Spreadsheet.');
      }
      const nextItems = Array.isArray(data.items) ? data.items : [];
      setItems(nextItems);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(nextItems));
      } catch {
        // ignore
      }
      if (data.spreadsheet_url) setSheetUrl(data.spreadsheet_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil data.');
    } finally {
      setLoading(false);
    }
  }, [health.sheet_configured, desaSlug, cacheKey]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  const stats = useMemo(() => {
    const counts: Record<string, number> = {
      MENUNGGU: 0,
      TERVERIFIKASI: 0,
      DIHUBUNGI: 0,
      'SUDAH AMBIL': 0,
      DITOLAK: 0,
    };
    let monthlyPickupsTotal = 0;
    let monthlyPickupCitizens = 0;
    for (const item of items) {
      if (counts[item.status_antrean] !== undefined) {
        counts[item.status_antrean]++;
      }
      const c = countPickupsInMonth(item, selectedMonth);
      if (c > 0) {
        monthlyPickupsTotal += c;
        monthlyPickupCitizens++;
      }
    }
    return {
      total: items.length,
      counts,
      monthlyPickupsTotal,
      monthlyPickupCitizens,
    };
  }, [items, selectedMonth]);

  const kkPickupsMap = useMemo(
    () => buildMonthlyKkPickupsMap(items, selectedMonth),
    [items, selectedMonth]
  );

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const base = items.filter((item) => {
      if (statusFilter && item.status_antrean !== statusFilter) return false;
      if (!q) return true;
      const inMember = Array.isArray(item.anggota_keluarga)
        ? item.anggota_keluarga.some(
            (m) =>
              String(m.nama_lengkap || '').toLowerCase().includes(q) ||
              String(m.nik || '').includes(q)
          )
        : false;
      return (
        String(item.nama_lengkap || '').toLowerCase().includes(q) ||
        String(item.nik || '').includes(q) ||
        String(item.no_kk || '').includes(q) ||
        String(item.queue_code || '').toLowerCase().includes(q) ||
        String(item.dusun || '').toLowerCase().includes(q) ||
        String(item.alamat || '').toLowerCase().includes(q) ||
        String(item.no_hp || '').includes(q) ||
        inMember
      );
    });
    if (!recommendActive) return base;
    return sortByRecommendation(base, recSettings, selectedMonth, items);
  }, [items, globalSearch, statusFilter, recommendActive, recSettings, selectedMonth]);

  const patchApplicantRow = async (
    queueCode: string,
    payload: Record<string, unknown>,
    fallbackError: string
  ) => {
    setBusyCode(queueCode);
    setError('');
    try {
      const res = await fetch(
        `/api/applicants/${encodeURIComponent(queueCode)}?desa=${encodeURIComponent(desaSlug)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, desa: desaSlug }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || fallbackError);
      }
      const applyPatch = (row: ApplicantRecord): ApplicantRecord => ({
        ...row,
        status_antrean: (data.status_antrean as QueueStatus) || row.status_antrean,
        ...(data.desil !== undefined ? { desil: data.desil } : {}),
        ...(data.riwayat_ambil !== undefined ? { riwayat_ambil: data.riwayat_ambil } : {}),
        updated_at: data.updated_at || row.updated_at,
      });
      setItems((prev) => {
        const next = prev.map((row) => (row.queue_code === queueCode ? applyPatch(row) : row));
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setDetailRecord((prev) => (prev?.queue_code === queueCode ? applyPatch(prev) : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setBusyCode(null);
    }
  };

  const handleStatusChange = (queueCode: string, nextStatus: QueueStatus) =>
    patchApplicantRow(queueCode, { status_antrean: nextStatus }, 'Gagal memperbarui status.');

  const handleDesilChange = (queueCode: string, nextDesil: string) =>
    patchApplicantRow(queueCode, { desil: nextDesil }, 'Gagal memperbarui Desil.');

  const handleAddPickupToday = (queueCode: string) =>
    patchApplicantRow(
      queueCode,
      { add_pickup_today: true, status_antrean: 'SUDAH AMBIL' },
      'Gagal mencatat pengambilan gas.'
    );

  const handleRequeue = (record: ApplicantRecord) => {
    if (!record.queue_code) return;
    const preservedDates = formatPickupDates(getEffectivePickupDates(record));
    return patchApplicantRow(
      record.queue_code,
      { status_antrean: 'MENUNGGU', riwayat_ambil: preservedDates },
      'Gagal memasukkan kembali ke antrean.'
    );
  };

  const handleRemovePickupDate = (record: ApplicantRecord, indexToRemove: number) => {
    if (!record.queue_code) return;
    const dates = getEffectivePickupDates(record);
    const remaining = dates.filter((_, i) => i !== indexToRemove);
    return patchApplicantRow(
      record.queue_code,
      { riwayat_ambil: formatPickupDates(remaining) },
      'Gagal menghapus riwayat pengambilan.'
    );
  };

  const handleDelete = async (record: ApplicantRecord) => {
    const code = record.queue_code;
    if (!code) return;
    if (!window.confirm(`Hapus data warga "${record.nama_lengkap}" (${code}) dari Google Spreadsheet?`)) {
      return;
    }

    setBusyCode(code);
    setError('');
    try {
      const res = await fetch(
        `/api/applicants/${encodeURIComponent(code)}?desa=${encodeURIComponent(desaSlug)}`,
        {
          method: 'DELETE',
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal menghapus data.');
      }
      setItems((prev) => {
        const next = prev.filter((r) => r.queue_code !== code);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setBusyCode(null);
    }
  };

  if (!health.sheet_configured) {
    return (
      <div className="kdkmp-card p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-base font-extrabold text-[#141416]">
          Google Spreadsheet Belum Terhubung
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
          Buka tab Koneksi untuk menempel script Code.gs dan mengatur GAS_WEBAPP_URL.
        </p>
        <button
          type="button"
          onClick={onGoSetup}
          className="mt-4 rounded-xl bg-[#CC2331] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#B01B27] active:scale-[0.98]"
        >
          Buka Tab Koneksi
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 sm:pb-10">
      {/* INTERACTIVE 2x2 MOBILE / 4-COL DESKTOP KPI CARDS (HIDDEN DURING SEARCH SO RESULTS SHOW IMMEDIATELY) */}
      {!globalSearch.trim() && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            label="Total Antrean"
            value={stats.total}
            active={statusFilter === ''}
            onClick={() => setStatusFilter('')}
            icon={<Layers className="h-4 w-4 text-[#CC2331]" />}
            iconBg="bg-[#FDF2F3]"
          />
          <StatCard
            label="Menunggu"
            value={stats.counts['MENUNGGU']}
            active={statusFilter === 'MENUNGGU'}
            onClick={() => setStatusFilter(statusFilter === 'MENUNGGU' ? '' : 'MENUNGGU')}
            icon={<Clock className="h-4 w-4 text-amber-600" />}
            iconBg="bg-amber-50"
          />
          <StatCard
            label="Terverifikasi"
            value={stats.counts['TERVERIFIKASI']}
            active={statusFilter === 'TERVERIFIKASI'}
            onClick={() =>
              setStatusFilter(statusFilter === 'TERVERIFIKASI' ? '' : 'TERVERIFIKASI')
            }
            icon={<ShieldCheck className="h-4 w-4 text-blue-600" />}
            iconBg="bg-blue-50"
          />
          <StatCard
            label="Sudah Ambil"
            value={stats.counts['SUDAH AMBIL']}
            active={statusFilter === 'SUDAH AMBIL'}
            onClick={() => setStatusFilter(statusFilter === 'SUDAH AMBIL' ? '' : 'SUDAH AMBIL')}
            icon={<PackageCheck className="h-4 w-4 text-emerald-600" />}
            iconBg="bg-emerald-50"
          />
        </div>
      )}

      {/* FILTER & ACTIONS CARD */}
      <div className="kdkmp-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-medium text-zinc-600">
            {globalSearch.trim() ? (
              <span>
                Hasil pencarian <strong className="text-[#141416]">"{globalSearch}"</strong> (
                {filtered.length} warga){' '}
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="ml-1 font-bold text-[#CC2331] hover:underline"
                >
                  Reset
                </button>
              </span>
            ) : (
              <span>
                Menampilkan{' '}
                <strong className="tabular-nums text-[#141416]">{filtered.length}</strong> warga
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#F8F8FA] px-2.5 py-1.5 text-[11px] font-bold text-zinc-700">
              <span>Bulan:</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || getCurrentJakartaMonth())}
                className="bg-transparent font-mono text-[11px] font-bold text-[#141416] focus:outline-none"
              />
            </label>
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-800 ring-1 ring-emerald-200">
              Diambil: <span className="tabular-nums">{stats.monthlyPickupsTotal}x</span> (
              {stats.monthlyPickupCitizens} warga)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoInput}
              className="hidden items-center gap-1.5 rounded-xl bg-[#CC2331] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#B01B27] active:scale-[0.98] sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Input Warga
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Buka Sheet</span>
              </a>
            )}
          </div>
        </div>

        {/* SWIPEABLE STATUS FILTER CHIPS + PINNED REKOMENDASI BUTTON */}
        <div className="flex items-center gap-2 pt-0.5">
          <div className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] ${
                statusFilter === ''
                  ? 'bg-[#141416] text-white'
                  : 'bg-[#F5F5F7] text-zinc-600 hover:bg-zinc-200/70'
              }`}
            >
              <span>Semua</span>
              <span className="tabular-nums opacity-75">{stats.total}</span>
            </button>
            {QUEUE_STATUSES.map((s) => {
              const active = statusFilter === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(active ? '' : s)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] ${
                    active
                      ? 'bg-[#CC2331] text-white'
                      : 'bg-[#F5F5F7] text-zinc-600 hover:bg-zinc-200/70'
                  }`}
                >
                  <span>{s}</span>
                  <span className="tabular-nums opacity-75">{stats.counts[s] ?? 0}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowRecModal(true)}
            title="Filter & urutkan prioritas warga secara otomatis"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition active:scale-[0.97] ${
              recommendActive
                ? 'bg-[#CC2331] text-white shadow-xs ring-2 ring-[#CC2331]/20'
                : 'border border-[#CC2331]/25 bg-[#FDF2F3] text-[#CC2331] hover:bg-red-100'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Rekomendasi</span>
          </button>
        </div>

        {recommendActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#CC2331]/20 bg-[#FDF2F3] px-3 py-2 text-[11px] text-[#141416]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-extrabold text-[#CC2331]">Urutan Prioritas:</span>
              {recSettings.criteria
                .filter((c) => c.enabled)
                .map((c, i) => (
                  <span
                    key={c.id}
                    className="rounded-lg bg-white px-2 py-0.5 font-bold text-[#141416] ring-1 ring-black/[0.06]"
                  >
                    {i + 1}. {RECOMMENDATION_CRITERIA_META[c.id].title.split(' (')[0]}
                  </span>
                ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRecModal(true)}
                className="font-extrabold text-[#CC2331] hover:underline"
              >
                Ubah Urutan
              </button>
              <button
                type="button"
                onClick={() => setRecommendActive(false)}
                className="font-bold text-zinc-600 hover:underline"
              >
                Matikan
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* CITIZEN LIST */}
      {loading && items.length === 0 ? (
        <div className="kdkmp-card flex items-center justify-center p-12 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#CC2331]" />
          Memuat data antrean...
        </div>
      ) : filtered.length === 0 ? (
        <div className="kdkmp-card p-10 text-center">
          <p className="text-sm font-semibold text-zinc-500">Belum ada data warga yang cocok.</p>
          <button
            type="button"
            onClick={onGoInput}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#CC2331] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B01B27]"
          >
            <Plus className="h-4 w-4" />
            Tambah Warga Pertama
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const isBusy = busyCode === item.queue_code;
            const hhSummary = getHouseholdPickupSummary(item, selectedMonth, kkPickupsMap);
            const monthPickups = hhSummary.ownCount;
            const ageYears = recommendActive ? getCitizenAgeYears(item) : null;
            return (
              <article
                key={`${item.queue_code || 'row'}-${item.nik}-${idx}`}
                className="kdkmp-card overflow-visible p-4 transition hover:border-zinc-300/80"
              >
                {/* TOP HEADER: AVATAR + FULL NAME + CODE + STATUS */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setDetailRecord(item)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F3] text-xs font-extrabold text-[#CC2331] ring-1 ring-[#CC2331]/15 transition active:scale-[0.95]"
                    title="Lihat detail warga"
                  >
                    {getInitials(item.nama_lengkap)}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {recommendActive && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#CC2331] px-2 py-0.5 text-[11px] font-extrabold text-white">
                          <Sparkles className="h-3 w-3" />
                          #{idx + 1}
                        </span>
                      )}
                      <span className="rounded-lg bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#141416]">
                        {item.queue_code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${statusBadgeStyle(
                          item.status_antrean
                        )}`}
                      >
                        {item.status_antrean}
                      </span>
                      {item.desil && (() => {
                        const desilMeta = getDesilMeta(item.desil);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ring-1 ${desilMeta.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${desilMeta.dotClass}`} />
                            {desilMeta.shortLabel}
                          </span>
                        );
                      })()}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ring-1 ${
                          monthPickups > 0
                            ? 'bg-sky-50 text-sky-800 ring-sky-200'
                            : 'bg-zinc-100 text-zinc-500 ring-zinc-200'
                        }`}
                      >
                        {monthPickups > 0
                          ? `Sudah ambil ${monthPickups}x bln ini`
                          : 'Belum ambil bln ini'}
                      </span>
                      {hhSummary.hasOtherKkPickups && (
                        <span
                          title={`Anggota 1 KK yang sudah ambil bulan ini: ${hhSummary.otherPickers
                            .map((p) => `${p.nama_lengkap} (${p.count}x)`)
                            .join(', ')}`}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-300"
                        >
                          1 KK sudah ambil {hhSummary.kkTotal}x bln ini
                        </span>
                      )}
                      {ageYears !== null && (
                        <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-purple-800 ring-1 ring-purple-200">
                          {ageYears} thn
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1.5 break-words text-base font-extrabold leading-snug text-[#141416]">
                      {item.nama_lengkap}
                    </h3>
                  </div>
                </div>

                {/* SPACIOUS INTERACTIVE METADATA GRID (WITH LUCIDE ICONS, FULL TEXT) */}
                <div className="mt-3 grid grid-cols-1 gap-2 rounded-2xl bg-[#F8F8FA] p-3 text-xs text-zinc-600 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <IdCard className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="font-mono font-semibold tabular-nums text-[#141416]">
                      NIK: {item.nik}
                    </span>
                  </div>

                  {item.no_kk && (
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 shrink-0 text-zinc-400" />
                      <span className="font-mono font-medium tabular-nums">
                        KK: {item.no_kk}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="break-words">
                      {item.dusun ? `Dusun ${item.dusun}, ` : ''}
                      RT {item.rt || '-'} / RW {item.rw || '-'}
                      {item.alamat && !item.dusun ? ` • ${item.alamat}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 shrink-0 text-[#CC2331]" />
                    <span className="font-semibold text-[#141416]">
                      {item.jenis_tabung} ({item.jumlah_tabung} tabung)
                    </span>
                  </div>

                  {item.no_hp && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0 text-emerald-600" />
                      <a
                        href={`tel:${item.no_hp}`}
                        className="font-mono font-semibold text-emerald-700 underline-offset-2 hover:underline"
                      >
                        {item.no_hp}
                      </a>
                    </div>
                  )}
                </div>

                {/* INTERACTIVE ACTION FOOTER (SPACIOUS ON MOBILE, ZERO HIDDEN TEXT) */}
                <div className="mt-3 flex flex-col gap-2 border-t border-zinc-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                    <div className="sm:w-44">
                      <BoxSelect
                        compact
                        align="left"
                        disabled={isBusy}
                        value={item.status_antrean}
                        options={STATUS_SELECT_OPTIONS}
                        onChange={(val) =>
                          item.queue_code && handleStatusChange(item.queue_code, val)
                        }
                      />
                    </div>
                    <div className="sm:w-40">
                      <BoxSelect
                        compact
                        align="left"
                        disabled={isBusy}
                        value={item.desil || ''}
                        options={DESIL_SELECT_OPTIONS}
                        onChange={(val) =>
                          item.queue_code && handleDesilChange(item.queue_code, val)
                        }
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.status_antrean === 'SUDAH AMBIL' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRequeue(item)}
                        title="Reset status ke MENUNGGU tanpa menghapus hitungan pengambilan bulan ini"
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100 active:scale-[0.97] disabled:opacity-40 sm:flex-none"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Masukkan ke Antrean</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => item.queue_code && handleAddPickupToday(item.queue_code)}
                        title="Catat +1 pengambilan hari ini"
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.97] disabled:opacity-40 sm:flex-none"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>1 Ambil</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailRecord(item)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.97]"
                    >
                      <Eye className="h-4 w-4 text-zinc-500" />
                      <span>Detail</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditRecord(item)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.97]"
                    >
                      <Pencil className="h-4 w-4 text-[#CC2331]" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(item)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/50 px-3 text-xs font-bold text-red-700 transition hover:bg-red-100 active:scale-[0.97] disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MOBILE FLOATING ACTION BUTTON (+ INPUT) */}
      <button
        type="button"
        onClick={onGoInput}
        className="fixed bottom-5 right-4 z-30 inline-flex items-center gap-2 rounded-2xl bg-[#CC2331] px-4 py-3.5 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(204,35,49,0.35)] transition active:scale-[0.96] sm:hidden"
      >
        <Plus className="h-5 w-5" />
        <span>Input Warga</span>
      </button>

      {/* IOS-STYLE BOTTOM SHEET DETAIL MODAL */}
      {detailRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setDetailRecord(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-[#F5F5F7] p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />

            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#CC2331] shadow-2xs">
                  {detailRecord.queue_code}
                </span>
                <h3 className="mt-1.5 break-words text-lg font-extrabold tracking-tight text-[#141416]">
                  {detailRecord.nama_lengkap}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="rounded-full bg-white p-2 text-zinc-500 shadow-2xs hover:text-[#141416]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* GROUPED INSET DETAIL LIST */}
            <div className="mb-3">
              <CekDesilWidget
                nik={detailRecord.nik}
                currentDesil={detailRecord.desil}
                onDesilDetected={(desil) => {
                  setDetailRecord((prev) => (prev ? { ...prev, desil } : null));
                  if (detailRecord.queue_code) {
                    handleDesilChange(detailRecord.queue_code, desil);
                  }
                }}
              />
            </div>

            <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-black/[0.05] bg-white">
              <DetailLine label="NIK" value={detailRecord.nik} mono />
              <DetailLine label="No. KK" value={detailRecord.no_kk} mono />
              <DetailLine label="Kepala Keluarga" value={detailRecord.nama_kepala_keluarga} />
              <DetailLine label="Hubungan dlm KK" value={detailRecord.hubungan_pendaftar_kk} />
              <DetailLine
                label="Tempat / Tgl Lahir"
                value={`${detailRecord.tempat_lahir || '-'}, ${detailRecord.tanggal_lahir || '-'}`}
              />
              <DetailLine label="Jenis Kelamin" value={detailRecord.jenis_kelamin} />
              <DetailLine label="Alamat" value={detailRecord.alamat} />
              <DetailLine
                label="RT / RW / Dusun"
                value={`RT ${detailRecord.rt || '-'} / RW ${detailRecord.rw || '-'} / ${detailRecord.dusun || '-'}`}
              />
              <DetailLine
                label="Desa / Kecamatan"
                value={`${detailRecord.desa_kelurahan || '-'} / ${detailRecord.kecamatan || '-'}`}
              />
              <DetailLine label="No. HP / WA" value={detailRecord.no_hp} />
              <DetailLine
                label="Kebutuhan LPG"
                value={`${detailRecord.jenis_tabung} (${detailRecord.jumlah_tabung}x) • ${detailRecord.kategori_pengguna}`}
              />
              <DetailLine label="Catatan" value={detailRecord.catatan} />
            </div>

            {(() => {
              const allDates = getEffectivePickupDates(detailRecord);
              const hhSummary = getHouseholdPickupSummary(detailRecord, selectedMonth, kkPickupsMap);
              const monthCount = hhSummary.ownCount;
              return (
                <div className="mt-4 rounded-2xl border border-black/[0.05] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-[#141416]">
                        Riwayat Pengambilan ({selectedMonth})
                      </h4>
                      <p className="text-[11px] text-zinc-500">
                        Bulan dipilih: <strong className="text-[#141416]">{monthCount}x</strong> •
                        Total 1 KK bulan ini:{' '}
                        <strong className="text-[#141416]">{hhSummary.kkTotal}x</strong> •
                        Total tercatat: <strong className="text-[#141416]">{allDates.length}x</strong>
                      </p>
                      {hhSummary.hasOtherKkPickups && (
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          KTP lain dalam 1 KK yang sudah ambil bulan ini:{' '}
                          {hhSummary.otherPickers
                            .map((p) => `${p.nama_lengkap} (${p.count}x)`)
                            .join(', ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyCode === detailRecord.queue_code}
                      onClick={() =>
                        detailRecord.queue_code && handleAddPickupToday(detailRecord.queue_code)
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>+1 Ambil Hari Ini</span>
                    </button>
                  </div>

                  {allDates.length === 0 ? (
                    <p className="mt-2.5 text-xs text-zinc-400">
                      Belum ada riwayat pengambilan tercatat.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {allDates.map((d, i) => (
                        <span
                          key={`${d}-${i}`}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold ring-1 ${
                            d.startsWith(selectedMonth)
                              ? 'bg-sky-50 text-sky-800 ring-sky-200'
                              : 'bg-zinc-100 text-zinc-600 ring-zinc-200'
                          }`}
                        >
                          <span>{d}</span>
                          <button
                            type="button"
                            disabled={busyCode === detailRecord.queue_code}
                            onClick={() => handleRemovePickupDate(detailRecord, i)}
                            title="Hapus tanggal ini"
                            className="rounded-full p-0.5 hover:bg-black/10"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {(detailRecord.link_foto_ktp || detailRecord.link_foto_kk) && (
              <div className="mt-4">
                <h4 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Arsip Foto Dokumen
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {detailRecord.link_foto_ktp && (
                    <DrivePhotoPreviewCard
                      label="Foto e-KTP"
                      url={detailRecord.link_foto_ktp}
                    />
                  )}
                  {detailRecord.link_foto_kk && (
                    <DrivePhotoPreviewCard
                      label="Foto Kartu Keluarga"
                      url={detailRecord.link_foto_kk}
                    />
                  )}
                </div>
              </div>
            )}

            <div className="mt-5">
              <h4 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Anggota Keluarga di KK ({detailRecord.anggota_keluarga?.length || 0})
              </h4>
              {(!detailRecord.anggota_keluarga || detailRecord.anggota_keluarga.length === 0) ? (
                <div className="rounded-2xl bg-white p-4 text-center text-xs text-zinc-400">
                  Tidak ada rincian anggota KK.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-black/[0.05] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8F8FA] text-zinc-500">
                      <tr>
                        <th className="px-3 py-2.5">No</th>
                        <th className="px-3 py-2.5">Nama</th>
                        <th className="px-3 py-2.5">NIK</th>
                        <th className="px-3 py-2.5">Hubungan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {detailRecord.anggota_keluarga.map((m, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2.5 text-zinc-500">{m.no_urut || i + 1}</td>
                          <td className="px-3 py-2.5 font-semibold text-[#141416]">
                            {m.nama_lengkap}
                          </td>
                          <td className="px-3 py-2.5 font-mono">{m.nik || '-'}</td>
                          <td className="px-3 py-2.5 text-zinc-600">{m.hubungan_keluarga || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <PriorityRecommendationModal
        open={showRecModal}
        active={recommendActive}
        initialSettings={recSettings}
        onClose={() => setShowRecModal(false)}
        onApply={(next) => {
          setRecSettings(next);
          saveRecommendationSettings(next);
          setRecommendActive(true);
        }}
        onDisable={() => setRecommendActive(false)}
      />

      <LoadingProgressPopup
        active={(loading && items.length === 0) || Boolean(busyCode)}
        kind="sync"
        title={busyCode ? 'Memperbarui Google Spreadsheet' : 'Memuat Daftar Antrean'}
        subtitle={
          busyCode
            ? `Sedang menyimpan perubahan untuk antrean ${busyCode} ke Google Spreadsheet...`
            : 'Mengambil data terbaru dari Google Spreadsheet...'
        }
        delayMs={3000}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  active,
  onClick,
  icon,
  iconBg,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`kdkmp-card flex items-center justify-between gap-2 p-3.5 text-left transition active:scale-[0.97] ${
        active ? 'ring-2 ring-[#CC2331] ring-offset-1' : 'hover:border-zinc-300'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-bold text-zinc-500">{label}</div>
        <div className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-[#141416]">
          {value}
        </div>
      </div>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
        {icon}
      </div>
    </button>
  );
}

function DetailLine({ label, value, mono }: { label: string; value?: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-2.5">
      <span className="shrink-0 text-xs font-medium text-zinc-500">{label}</span>
      <span
        className={`break-words text-right text-xs font-semibold text-[#141416] sm:text-sm ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value || '-'}
      </span>
    </div>
  );
}

function DrivePhotoPreviewCard({ label, url }: { label: string; url: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const thumb = getDriveThumbnailUrl(url);

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="group overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-2xs transition hover:border-zinc-300"
    >
      {thumb && !imgFailed ? (
        <img
          src={thumb}
          alt={label}
          onError={() => setImgFailed(true)}
          className="h-36 w-full bg-zinc-50 object-contain p-1.5"
        />
      ) : null}
      <div className="flex items-center justify-between border-t border-zinc-100 px-3 py-2 text-xs font-bold text-[#141416]">
        <span>{label}</span>
        <span className="inline-flex items-center gap-1 text-[#CC2331] group-hover:underline">
          Buka Drive <ExternalLink className="h-3 w-3" />
        </span>
      </div>
    </a>
  );
}
