'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ApplicantRecord, HealthStatus, QueueStatus } from '@/lib/types';
import { QUEUE_STATUSES } from '@/lib/validators';

interface WaitingListPanelProps {
  health: HealthStatus;
  refreshSignal: number;
  onEditRecord: (record: ApplicantRecord) => void;
  onGoSetup: () => void;
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'TERVERIFIKASI':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'DIHUBUNGI':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'SUDAH AMBIL':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'DITOLAK':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}

export function WaitingListPanel({
  health,
  refreshSignal,
  onEditRecord,
  onGoSetup,
}: WaitingListPanelProps) {
  const [items, setItems] = useState<ApplicantRecord[]>([]);
  const [sheetUrl, setSheetUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [officerFilter, setOfficerFilter] = useState('');

  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<ApplicantRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!health.sheet_configured) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/applicants', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal memuat data dari Google Spreadsheet.');
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.spreadsheet_url) setSheetUrl(data.spreadsheet_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil data.');
    } finally {
      setLoading(false);
    }
  }, [health.sheet_configured]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  const stats = useMemo(() => {
    const officersMap = new Map<string, number>();
    let menunggu = 0;
    let terverifikasi = 0;
    let sudahAmbil = 0;

    for (const item of items) {
      if (item.status_antrean === 'MENUNGGU') menunggu++;
      if (item.status_antrean === 'TERVERIFIKASI') terverifikasi++;
      if (item.status_antrean === 'SUDAH AMBIL') sudahAmbil++;

      const officer = (item.input_by || '(Tanpa Nama)').trim();
      officersMap.set(officer, (officersMap.get(officer) || 0) + 1);
    }

    const officers = Array.from(officersMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total: items.length,
      menunggu,
      terverifikasi,
      sudahAmbil,
      officers,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter && item.status_antrean !== statusFilter) return false;
      if (officerFilter && (item.input_by || '(Tanpa Nama)') !== officerFilter) return false;
      if (!q) return true;
      return (
        item.nama_lengkap.toLowerCase().includes(q) ||
        item.nik.includes(q) ||
        item.no_kk.includes(q) ||
        (item.queue_code || '').toLowerCase().includes(q) ||
        item.dusun.toLowerCase().includes(q) ||
        item.alamat.toLowerCase().includes(q) ||
        item.no_hp.includes(q) ||
        item.input_by.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter, officerFilter]);

  const handleStatusChange = async (queueCode: string, nextStatus: QueueStatus) => {
    setBusyCode(queueCode);
    setError('');
    try {
      const res = await fetch(`/api/applicants/${encodeURIComponent(queueCode)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_antrean: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal memperbarui status.');
      }
      setItems((prev) =>
        prev.map((row) =>
          row.queue_code === queueCode ? { ...row, status_antrean: nextStatus } : row
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setBusyCode(null);
    }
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
      const res = await fetch(`/api/applicants/${encodeURIComponent(code)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Gagal menghapus data.');
      }
      setItems((prev) => prev.filter((r) => r.queue_code !== code));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setBusyCode(null);
    }
  };

  if (!health.sheet_configured) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
        <h3 className="mt-2 text-base font-bold text-amber-950">
          Google Spreadsheet Belum Terhubung
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-amber-800">
          Pasang script `Code.gs` di Google Spreadsheet Anda dan atur `GAS_WEBAPP_URL` terlebih dahulu agar data antrean dapat tampil di sini.
        </p>
        <button
          type="button"
          onClick={onGoSetup}
          className="mt-4 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800"
        >
          Buka Panduan & Koneksi
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* KPI CARDS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Antrean" value={stats.total} tone="slate" />
        <StatCard label="Menunggu" value={stats.menunggu} tone="amber" />
        <StatCard label="Terverifikasi" value={stats.terverifikasi} tone="blue" />
        <StatCard label="Sudah Ambil" value={stats.sudahAmbil} tone="emerald" />
      </div>

      {/* MANAGER CONTRIBUTION */}
      {stats.officers.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Users className="h-4 w-4 text-red-700" />
              Kontribusi Input Tim Manager KDKMP
            </h3>
            {officerFilter && (
              <button
                type="button"
                onClick={() => setOfficerFilter('')}
                className="text-xs font-semibold text-red-700 hover:underline"
              >
                Reset Filter Petugas
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.officers.map((o) => {
              const active = officerFilter === o.name;
              return (
                <button
                  key={o.name}
                  type="button"
                  onClick={() => setOfficerFilter(active ? '' : o.name)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-red-600 bg-red-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{o.name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-900'
                    }`}
                  >
                    {o.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TOOLBAR */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NIK, Nama, No. KK, Dusun, Kode Antrean..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-base sm:text-sm focus:border-red-600 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:border-red-600 focus:outline-none"
        >
          <option value="">Semua Status</option>
          {QUEUE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={loadData}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 sm:flex-none sm:text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 sm:flex-none sm:text-sm"
            >
              <ExternalLink className="h-4 w-4" />
              Buka Sheet
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* LIST */}
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-red-700" />
          Memuat data dari Google Spreadsheet...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Tidak ada data warga yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const isBusy = busyCode === item.queue_code;
            return (
              <div
                key={item.queue_code || item.nik}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {item.queue_code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeStyle(
                          item.status_antrean
                        )}`}
                      >
                        {item.status_antrean}
                      </span>
                      {item.input_by && (
                        <span className="text-[11px] font-medium text-slate-500">
                          oleh <strong>{item.input_by}</strong>
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900">
                      {item.nama_lengkap}
                    </h3>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="font-mono">NIK: {item.nik}</span>
                      {item.no_kk && <span className="font-mono">KK: {item.no_kk}</span>}
                      <span>
                        {item.dusun ? `Dusun ${item.dusun}, ` : ''}
                        RT {item.rt || '-'} / RW {item.rw || '-'}
                      </span>
                      <span>
                        {item.jenis_tabung} ({item.jumlah_tabung}x)
                      </span>
                      {item.no_hp && <span>HP: {item.no_hp}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      disabled={isBusy}
                      value={item.status_antrean}
                      onChange={(e) =>
                        item.queue_code &&
                        handleStatusChange(item.queue_code, e.target.value as QueueStatus)
                      }
                      className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-red-600 focus:outline-none"
                    >
                      {QUEUE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setDetailRecord(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detail
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditRecord(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      title="Hapus baris"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setDetailRecord(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-red-700">
                  {detailRecord.queue_code}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {detailRecord.nama_lengkap}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <DetailRow label="NIK" value={detailRecord.nik} mono />
              <DetailRow label="No. KK" value={detailRecord.no_kk} mono />
              <DetailRow label="Kepala Keluarga" value={detailRecord.nama_kepala_keluarga} />
              <DetailRow label="Hubungan dlm KK" value={detailRecord.hubungan_pendaftar_kk} />
              <DetailRow
                label="Tempat / Tgl Lahir"
                value={`${detailRecord.tempat_lahir || '-'}, ${detailRecord.tanggal_lahir || '-'}`}
              />
              <DetailRow label="Jenis Kelamin" value={detailRecord.jenis_kelamin} />
              <DetailRow label="Alamat" value={detailRecord.alamat} />
              <DetailRow
                label="RT / RW / Dusun"
                value={`RT ${detailRecord.rt || '-'} / RW ${detailRecord.rw || '-'} / ${detailRecord.dusun || '-'}`}
              />
              <DetailRow
                label="Desa / Kec"
                value={`${detailRecord.desa_kelurahan || '-'} / ${detailRecord.kecamatan || '-'}`}
              />
              <DetailRow label="No. HP / WA" value={detailRecord.no_hp} />
              <DetailRow
                label="Kebutuhan LPG"
                value={`${detailRecord.jenis_tabung} (${detailRecord.jumlah_tabung} tabung) — ${detailRecord.kategori_pengguna}`}
              />
              <DetailRow label="Petugas Input" value={detailRecord.input_by} />
            </div>

            {(detailRecord.link_foto_ktp || detailRecord.link_foto_kk) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {detailRecord.link_foto_ktp && (
                  <a
                    href={detailRecord.link_foto_ktp}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Lihat Foto KTP di Drive
                  </a>
                )}
                {detailRecord.link_foto_kk && (
                  <a
                    href={detailRecord.link_foto_kk}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Lihat Foto KK di Drive
                  </a>
                )}
              </div>
            )}

            <div className="mt-5">
              <h4 className="mb-2 text-sm font-bold text-slate-900">
                Anggota Keluarga di KK ({detailRecord.anggota_keluarga?.length || 0})
              </h4>
              {(!detailRecord.anggota_keluarga || detailRecord.anggota_keluarga.length === 0) ? (
                <p className="text-xs text-slate-500">Tidak ada rincian anggota KK.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">No</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">NIK</th>
                        <th className="px-3 py-2">Hubungan</th>
                        <th className="px-3 py-2">Pekerjaan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailRecord.anggota_keluarga.map((m, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2">{m.no_urut || i + 1}</td>
                          <td className="px-3 py-2 font-semibold">{m.nama_lengkap}</td>
                          <td className="px-3 py-2 font-mono">{m.nik || '-'}</td>
                          <td className="px-3 py-2">{m.hubungan_keluarga || '-'}</td>
                          <td className="px-3 py-2">{m.jenis_pekerjaan || '-'}</td>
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
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'slate' | 'amber' | 'blue' | 'emerald';
}) {
  const styles = {
    slate: 'border-slate-200 bg-white text-slate-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    blue: 'border-blue-200 bg-blue-50 text-blue-950',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  };
  return (
    <div className={`rounded-2xl border p-3.5 shadow-xs ${styles[tone]}`}>
      <div className="text-xs font-semibold opacity-75">{label}</div>
      <div className="mt-1 text-2xl font-extrabold">{value}</div>
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value?: string; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-[11px] font-semibold uppercase text-slate-500">{label}</div>
      <div className={`mt-0.5 font-semibold text-slate-900 ${mono ? 'font-mono' : ''}`}>
        {value || '-'}
      </div>
    </div>
  );
}
