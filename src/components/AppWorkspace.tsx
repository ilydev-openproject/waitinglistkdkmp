'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  ClipboardList,
  Flame,
  Lock,
  Settings,
  UserCheck,
} from 'lucide-react';
import type { ApplicantRecord, HealthStatus } from '@/lib/types';
import { ScanAndInputForm } from './ScanAndInputForm';
import { SetupGuidePanel } from './SetupGuidePanel';
import { WaitingListPanel } from './WaitingListPanel';

interface AppWorkspaceProps {
  health: HealthStatus;
  codeGsContent: string;
}

type ActiveTab = 'input' | 'list' | 'setup';
const MANAGER_NAME_KEY = 'kopdes_pakem_manager_name';

export function AppWorkspace({ health, codeGsContent }: AppWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('input');
  const [managerName, setManagerName] = useState<string>('');
  const [editingRecord, setEditingRecord] = useState<ApplicantRecord | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(MANAGER_NAME_KEY);
      if (saved) setManagerName(saved);
    } catch {
      // ignore
    }
  }, []);

  const handleManagerNameChange = (name: string) => {
    setManagerName(name);
    try {
      localStorage.setItem(MANAGER_NAME_KEY, name);
    } catch {
      // ignore
    }
  };

  if (health.locked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-slate-900">
            Pendataan Telah Ditutup
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Input data KTP & KK Waiting List Gas LPG untuk{' '}
            <strong>{health.kopdes_name}</strong> sudah selesai dan akses aplikasi ini telah dikunci oleh Admin.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-3 py-3 sm:px-6">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-700 to-red-600 text-white shadow-xs">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-sm font-extrabold leading-tight text-slate-900 sm:text-base">
                  {health.kopdes_name}
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  Input Waiting List Gas LPG • Scan KTP & KK ke Google Spreadsheet
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Nama Manager Quick Input */}
              <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 sm:flex-none">
                <UserCheck className="h-4 w-4 shrink-0 text-red-700" />
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => handleManagerNameChange(e.target.value)}
                  placeholder="Nama Manager Anda..."
                  className="w-full min-w-[140px] bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none sm:w-40"
                />
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  health.gemini_configured && health.sheet_configured
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    health.gemini_configured && health.sheet_configured
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                />
                {health.gemini_configured && health.sheet_configured
                  ? 'AI & Sheet Siap'
                  : 'Cek Setup'}
              </button>
            </div>
          </div>

          {/* TABS */}
          <nav className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            <TabButton
              active={activeTab === 'input'}
              onClick={() => setActiveTab('input')}
              icon={<Camera className="h-4 w-4" />}
              label="Input & Scan"
            />
            <TabButton
              active={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              icon={<ClipboardList className="h-4 w-4" />}
              label="Pantauan Data"
            />
            <TabButton
              active={activeTab === 'setup'}
              onClick={() => setActiveTab('setup')}
              icon={<Settings className="h-4 w-4" />}
              label="Panduan & Sheet"
            />
          </nav>
        </div>
      </header>

      {/* BODY */}
      <main className="mx-auto max-w-5xl px-3 pt-4 sm:px-6 sm:pt-6">
        {!managerName.trim() && activeTab === 'input' && (
          <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 sm:text-sm">
            Tip tim KDKMP: Isi dulu <strong>Nama Manager Anda</strong> di kotak pojok kanan atas agar setiap data yang Anda masukkan tercatat otomatis atas nama Anda.
          </div>
        )}

        {activeTab === 'input' && (
          <ScanAndInputForm
            health={health}
            managerName={managerName}
            editingRecord={editingRecord}
            onCancelEdit={() => setEditingRecord(null)}
            onSavedSuccess={() => {
              setEditingRecord(null);
              setRefreshSignal((n) => n + 1);
            }}
          />
        )}

        {activeTab === 'list' && (
          <WaitingListPanel
            health={health}
            refreshSignal={refreshSignal}
            onEditRecord={(record) => {
              setEditingRecord(record);
              setActiveTab('input');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoSetup={() => setActiveTab('setup')}
          />
        )}

        {activeTab === 'setup' && (
          <SetupGuidePanel health={health} codeGsContent={codeGsContent} />
        )}
      </main>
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
        active
          ? 'bg-white text-red-700 shadow-xs'
          : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
