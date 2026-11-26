'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw, ScanLine, UploadCloud } from 'lucide-react';

export type LoadingProgressKind = 'upload' | 'scan' | 'sync';

interface LoadingProgressPopupProps {
  active: boolean;
  kind: LoadingProgressKind;
  title: string;
  subtitle: string;
  delayMs?: number;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  } | null;
}

export function LoadingProgressPopup({
  active,
  kind,
  title,
  subtitle,
  delayMs = 3000,
  secondaryAction = null,
}: LoadingProgressPopupProps) {
  const [visible, setVisible] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      setElapsedSec(0);
      return;
    }

    const startedAt = Date.now();
    setElapsedSec(0);

    const showTimer = setTimeout(() => {
      setVisible(true);
    }, delayMs);

    const tickTimer = setInterval(() => {
      setElapsedSec(Math.max(1, Math.floor((Date.now() - startedAt) / 1000)));
    }, 500);

    return () => {
      clearTimeout(showTimer);
      clearInterval(tickTimer);
    };
  }, [active, delayMs]);

  if (!active || !visible) return null;

  const progressPct = Math.min(94, Math.max(28, 22 + elapsedSec * 10));

  const Icon =
    kind === 'upload' ? UploadCloud : kind === 'scan' ? ScanLine : RefreshCw;

  const badgeText =
    kind === 'upload'
      ? 'Mengunggah ke Drive & Sheet'
      : kind === 'scan'
        ? 'Pembacaan AI'
        : 'Sinkronisasi Data';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-3xl border border-black/[0.06] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F3] text-[#CC2331]">
            <Icon className="h-5 w-5" />
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-black/[0.06]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#CC2331]" />
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-bold tabular-nums text-zinc-600">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#CC2331]" />
            {elapsedSec} detik
          </span>
        </div>

        <div className="mt-3.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#CC2331]">
            {badgeText}
          </p>
          <h3 className="mt-0.5 text-base font-extrabold tracking-tight text-[#141416]">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">{subtitle}</p>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F2F5]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#CC2331] to-rose-400 transition-all duration-700 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[11px] font-medium text-zinc-400">
            Mohon tunggu sebentar, proses sedang berjalan...
          </p>
        </div>

        {secondaryAction && (
          <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="rounded-xl border border-zinc-200 bg-[#F8F8FA] px-3.5 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-100 active:scale-[0.98]"
            >
              {secondaryAction.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
