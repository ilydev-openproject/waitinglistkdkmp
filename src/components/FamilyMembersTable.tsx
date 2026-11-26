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
  const [isOpen, setIsOpen] = useState<boolean>(true);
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
    setIsOpen(true);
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
    <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-left"
        >
          <Users className="h-4 w-4 text-[#CC2331]" />
          <span className="text-xs font-bold text-[#141416] sm:text-sm">
            Anggota Keluarga di KK
          </span>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-zinc-600 ring-1 ring-black/[0.06]">
            {members.length} orang
          </span>
          {members.length > 0 &&
            (isOpen ? (
              <ChevronUp className="h-4 w-4 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            ))}
        </button>

        <button
          type="button"
          onClick={handleAddMember}
          className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#CC2331] shadow-2xs ring-1 ring-black/[0.06] transition hover:bg-[#FDF2F3] active:scale-[0.97]"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah
        </button>
      </div>

      {isOpen && (
        <div className="mt-3">
          {members.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-white px-3 py-3.5 text-center text-xs text-zinc-400">
              Otomatis terisi saat foto KK dibaca AI.
            </p>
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
                    className={`rounded-2xl border bg-white p-3.5 transition ${
                      isApplicant ? 'border-emerald-300 ring-1 ring-emerald-200/70' : 'border-black/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F5F5F7] text-[11px] font-bold text-zinc-700">
                          {idx + 1}
                        </span>
                        {isApplicant && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                            Pemilik KTP
                          </span>
                        )}
                        {member.hubungan_keluarga && (
                          <span className="rounded-full bg-[#FDF2F3] px-2 py-0.5 text-[10px] font-bold text-[#CC2331]">
                            {member.hubungan_keluarga}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-[#141416]"
                        >
                          {isExpanded ? 'Tutup' : 'Rincian'}
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(idx)}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                          title="Hapus anggota"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={member.nama_lengkap}
                        onChange={(e) =>
                          handleFieldChange(idx, 'nama_lengkap', e.target.value.toUpperCase())
                        }
                        placeholder="Nama lengkap"
                        className="kdkmp-field text-base uppercase sm:text-xs"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        value={member.nik}
                        onChange={(e) =>
                          handleFieldChange(idx, 'nik', e.target.value.replace(/\D+/g, '').slice(0, 16))
                        }
                        placeholder="NIK 16 digit"
                        className="kdkmp-field font-mono text-base tabular-nums sm:text-xs"
                      />
                      <input
                        type="text"
                        value={member.hubungan_keluarga}
                        onChange={(e) =>
                          handleFieldChange(idx, 'hubungan_keluarga', e.target.value.toUpperCase())
                        }
                        placeholder="Hubungan (Kepala / Istri / Anak)"
                        className="kdkmp-field text-base uppercase sm:text-xs"
                      />
                    </div>

                    {isExpanded && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-3">
                        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E4E4E8] bg-[#F8F8FA] p-1">
                          {(['LAKI-LAKI', 'PEREMPUAN'] as const).map((jk) => {
                            const active = member.jenis_kelamin === jk;
                            return (
                              <button
                                key={jk}
                                type="button"
                                onClick={() => handleFieldChange(idx, 'jenis_kelamin', jk)}
                                className={`rounded-lg py-2 text-[11px] font-bold transition ${
                                  active
                                    ? 'bg-[#CC2331] text-white shadow-2xs'
                                    : 'text-zinc-600 hover:bg-white'
                                }`}
                              >
                                {jk === 'LAKI-LAKI' ? 'Laki-Laki' : 'Perempuan'}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={member.tempat_lahir}
                          onChange={(e) =>
                            handleFieldChange(idx, 'tempat_lahir', e.target.value.toUpperCase())
                          }
                          placeholder="Tempat Lahir"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="date"
                          value={member.tanggal_lahir}
                          onChange={(e) => handleFieldChange(idx, 'tanggal_lahir', e.target.value)}
                          className="kdkmp-field text-base sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.agama}
                          onChange={(e) =>
                            handleFieldChange(idx, 'agama', e.target.value.toUpperCase())
                          }
                          placeholder="Agama"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.pendidikan}
                          onChange={(e) =>
                            handleFieldChange(idx, 'pendidikan', e.target.value.toUpperCase())
                          }
                          placeholder="Pendidikan"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.jenis_pekerjaan}
                          onChange={(e) =>
                            handleFieldChange(idx, 'jenis_pekerjaan', e.target.value.toUpperCase())
                          }
                          placeholder="Pekerjaan"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.status_perkawinan}
                          onChange={(e) =>
                            handleFieldChange(idx, 'status_perkawinan', e.target.value.toUpperCase())
                          }
                          placeholder="Status Perkawinan"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.nama_ayah}
                          onChange={(e) =>
                            handleFieldChange(idx, 'nama_ayah', e.target.value.toUpperCase())
                          }
                          placeholder="Nama Ayah"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                        <input
                          type="text"
                          value={member.nama_ibu}
                          onChange={(e) =>
                            handleFieldChange(idx, 'nama_ibu', e.target.value.toUpperCase())
                          }
                          placeholder="Nama Ibu"
                          className="kdkmp-field text-base uppercase sm:text-xs"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
