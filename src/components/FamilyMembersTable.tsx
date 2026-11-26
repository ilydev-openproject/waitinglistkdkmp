'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, Users } from 'lucide-react';
import type { KkMember } from '@/lib/types';

interface FamilyMembersTableProps {
  members: KkMember[];
  applicantNik: string;
  onChange: (members: KkMember[]) => void;
}

export function FamilyMembersTable({
  members,
  applicantNik,
  onChange,
}: FamilyMembersTableProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  const handleFieldChange = (index: number, field: keyof KkMember, value: string | number) => {
    const next = members.map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item
    );
    onChange(next);
  };

  const handleAddMember = () => {
    const next: KkMember = {
      no_urut: members.length + 1,
      nik: '',
      nama_lengkap: '',
      jenis_kelamin: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      agama: '',
      pendidikan: '',
      jenis_pekerjaan: '',
      status_perkawinan: '',
      hubungan_keluarga: '',
      kewarganegaraan: 'WNI',
      nama_ayah: '',
      nama_ibu: '',
    };
    onChange([...members, next]);
    setExpandedIndex(members.length);
  };

  const handleRemoveMember = (index: number) => {
    const next = members
      .filter((_, idx) => idx !== index)
      .map((item, i) => ({ ...item, no_urut: i + 1 }));
    onChange(next);
    if (expandedIndex === index) setExpandedIndex(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-red-700" />
          <h4 className="text-sm font-bold text-slate-800">
            Daftar Anggota Keluarga di KK ({members.length} orang)
          </h4>
        </div>
        <button
          type="button"
          onClick={handleAddMember}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 shadow-xs transition hover:bg-red-50 active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Anggota
        </button>
      </div>

      {members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
          Belum ada data anggota KK. Saat foto KK dibaca AI, seluruh anggota keluarga akan otomatis muncul di sini (atau klik Tambah Anggota).
        </div>
      ) : (
        <div className="space-y-2.5">
          {members.map((member, idx) => {
            const isApplicant =
              Boolean(applicantNik) &&
              member.nik.replace(/\D+/g, '') === applicantNik.replace(/\D+/g, '');
            const isExpanded = expandedIndex === idx;

            return (
              <div
                key={idx}
                className={`rounded-xl border bg-white p-3 transition ${
                  isApplicant ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                      {idx + 1}
                    </span>
                    {isApplicant && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        Pendaftar (Cocok KTP)
                      </span>
                    )}
                    {member.hubungan_keluarga && (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                        {member.hubungan_keluarga}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      {isExpanded ? (
                        <>
                          Ringkas <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Detail <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(idx)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Hapus anggota ini"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      value={member.nama_lengkap}
                      onChange={(e) => handleFieldChange(idx, 'nama_lengkap', e.target.value.toUpperCase())}
                      placeholder="NAMA ANGGOTA"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      NIK (16 Digit)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={member.nik}
                      onChange={(e) =>
                        handleFieldChange(idx, 'nik', e.target.value.replace(/\D+/g, '').slice(0, 16))
                      }
                      placeholder="16 digit NIK"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-base sm:text-sm focus:border-red-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Hubungan Keluarga
                    </label>
                    <input
                      type="text"
                      value={member.hubungan_keluarga}
                      onChange={(e) =>
                        handleFieldChange(idx, 'hubungan_keluarga', e.target.value.toUpperCase())
                      }
                      placeholder="KEPALA KELUARGA / ISTRI / ANAK"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                    />
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Jenis Kelamin
                      </label>
                      <select
                        value={member.jenis_kelamin}
                        onChange={(e) => handleFieldChange(idx, 'jenis_kelamin', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm focus:border-red-600 focus:outline-none"
                      >
                        <option value="">-- Pilih --</option>
                        <option value="LAKI-LAKI">LAKI-LAKI</option>
                        <option value="PEREMPUAN">PEREMPUAN</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Tempat Lahir
                      </label>
                      <input
                        type="text"
                        value={member.tempat_lahir}
                        onChange={(e) => handleFieldChange(idx, 'tempat_lahir', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Tanggal Lahir
                      </label>
                      <input
                        type="date"
                        value={member.tanggal_lahir}
                        onChange={(e) => handleFieldChange(idx, 'tanggal_lahir', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Agama
                      </label>
                      <input
                        type="text"
                        value={member.agama}
                        onChange={(e) => handleFieldChange(idx, 'agama', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Pendidikan
                      </label>
                      <input
                        type="text"
                        value={member.pendidikan}
                        onChange={(e) => handleFieldChange(idx, 'pendidikan', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Jenis Pekerjaan
                      </label>
                      <input
                        type="text"
                        value={member.jenis_pekerjaan}
                        onChange={(e) => handleFieldChange(idx, 'jenis_pekerjaan', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Status Perkawinan
                      </label>
                      <input
                        type="text"
                        value={member.status_perkawinan}
                        onChange={(e) => handleFieldChange(idx, 'status_perkawinan', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Nama Ayah
                      </label>
                      <input
                        type="text"
                        value={member.nama_ayah}
                        onChange={(e) => handleFieldChange(idx, 'nama_ayah', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                        Nama Ibu
                      </label>
                      <input
                        type="text"
                        value={member.nama_ibu}
                        onChange={(e) => handleFieldChange(idx, 'nama_ibu', e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base sm:text-sm uppercase focus:border-red-600 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
