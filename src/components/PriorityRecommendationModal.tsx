'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_RECOMMENDATION_SETTINGS,
  RECOMMENDATION_CRITERIA_META,
  type RecommendationCriterionConfig,
  type RecommendationSettings,
} from '@/lib/recommendation';

interface PriorityRecommendationModalProps {
  open: boolean;
  active: boolean;
  initialSettings: RecommendationSettings;
  onClose: () => void;
  onApply: (next: RecommendationSettings) => void;
  onDisable: () => void;
}

function reorderList(
  list: RecommendationCriterionConfig[],
  fromIdx: number,
  toIdx: number
): RecommendationCriterionConfig[] {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) {
    return list;
  }
  const copy = [...list];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function PriorityRecommendationModal({
  open,
  active,
  initialSettings,
  onClose,
  onApply,
  onDisable,
}: PriorityRecommendationModalProps) {
  const [draft, setDraft] = useState<RecommendationSettings>(initialSettings);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(initialSettings);
      setDragIdx(null);
      setHoverIdx(null);
    }
  }, [open, initialSettings]);

  if (!open) return null;

  const toggleEnabled = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      criteria: prev.criteria.map((c, i) => (i === idx ? { ...c, enabled: !c.enabled } : c)),
    }));
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      criteria: reorderList(prev.criteria, fromIdx, toIdx),
    }));
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragIdx === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const rowEl = el?.closest?.('[data-criterion-idx]') as HTMLElement | null;
    if (!rowEl) return;
    const targetIdx = Number(rowEl.dataset.criterionIdx);
    if (!Number.isNaN(targetIdx) && targetIdx !== dragIdx) {
      moveItem(dragIdx, targetIdx);
      setDragIdx(targetIdx);
      setHoverIdx(targetIdx);
    }
  };

  const handleTouchEnd = () => {
    setDragIdx(null);
    setHoverIdx(null);
  };

  const enabledCount = draft.criteria.filter((c) => c.enabled).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[#F5F5F7] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />

        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F3] px-2.5 py-0.5 text-[11px] font-extrabold text-[#CC2331] ring-1 ring-[#CC2331]/15">
              <Sparkles className="h-3 w-3" />
              Rekomendasi Otomatis
            </span>
            <h3 className="mt-1.5 text-lg font-extrabold tracking-tight text-[#141416]">
              Atur Urutan Prioritas Warga
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Seret (drag &amp; drop) atau klik panah ↑↓ untuk menentukan urutan prioritas dari #1 ke bawah.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white p-2 text-zinc-500 shadow-2xs hover:text-[#141416]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {draft.criteria.map((c, idx) => {
            const meta = RECOMMENDATION_CRITERIA_META[c.id];
            const isDragging = dragIdx === idx;
            const isHover = hoverIdx === idx && dragIdx !== idx;
            return (
              <div
                key={c.id}
                data-criterion-idx={idx}
                draggable
                onDragStart={(e) => {
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    setHoverIdx(idx);
                  }
                }}
                onDragLeave={() => {
                  if (hoverIdx === idx) setHoverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null) {
                    moveItem(dragIdx, idx);
                  }
                  setDragIdx(null);
                  setHoverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setHoverIdx(null);
                }}
                className={`flex items-center gap-2.5 rounded-2xl border bg-white p-3 transition select-none ${
                  isDragging
                    ? 'scale-[0.98] border-[#CC2331] opacity-75 shadow-md'
                    : isHover
                      ? 'border-[#CC2331] ring-2 ring-[#CC2331]/20'
                      : 'border-black/[0.06]'
                } ${!c.enabled ? 'opacity-55' : ''}`}
              >
                <div
                  onTouchStart={() => setDragIdx(idx)}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  title="Tahan & geser untuk ubah urutan"
                  className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4" />
                </div>

                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    c.enabled ? 'bg-[#CC2331] text-white' : 'bg-zinc-200 text-zinc-500'
                  }`}
                >
                  {idx + 1}
                </span>

                <label className="min-w-0 flex-1 cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={c.enabled}
                      onChange={() => toggleEnabled(idx)}
                      className="h-4 w-4 rounded accent-[#CC2331]"
                    />
                    <span className="truncate text-xs font-extrabold text-[#141416] sm:text-sm">
                      {meta.title}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-6 text-[11px] text-zinc-500">{meta.description}</p>
                </label>

                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                    title="Naikkan prioritas"
                    className="rounded-lg border border-zinc-200 bg-[#F8F8FA] p-1 text-zinc-600 hover:bg-zinc-200 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.criteria.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                    title="Turunkan prioritas"
                    className="rounded-lg border border-zinc-200 bg-[#F8F8FA] p-1 text-zinc-600 hover:bg-zinc-200 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 space-y-3 rounded-2xl border border-black/[0.05] bg-white p-3.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#141416]">
            <input
              type="checkbox"
              checked={draft.onlyActiveQueue}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, onlyActiveQueue: e.target.checked }))
              }
              className="h-4 w-4 rounded accent-[#CC2331]"
            />
            <span>Hanya antrean aktif (kecualikan SUDAH AMBIL &amp; DITOLAK)</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
            <span className="text-xs font-bold text-zinc-600">Jumlah Rekomendasi Ditampilkan:</span>
            <div className="flex gap-1.5">
              {[0, 10, 20, 50].map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, topLimit: limit }))}
                  className={`rounded-xl px-2.5 py-1 text-xs font-extrabold transition ${
                    draft.topLimit === limit
                      ? 'bg-[#141416] text-white'
                      : 'bg-[#F5F5F7] text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  {limit === 0 ? 'Semua' : `Top ${limit}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_RECOMMENDATION_SETTINGS)}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            {active && (
              <button
                type="button"
                onClick={() => {
                  onDisable();
                  onClose();
                }}
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#CC2331] hover:bg-red-100"
              >
                Matikan
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={enabledCount === 0}
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#CC2331] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#B01B27] active:scale-[0.98] disabled:opacity-45 sm:flex-none"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Terapkan Rekomendasi</span>
          </button>
        </div>
      </div>
    </div>
  );
}
