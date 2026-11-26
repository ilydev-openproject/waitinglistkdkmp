'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface BoxSelectOption<T extends string = string> {
  value: T;
  label: string;
  dotClass?: string;
}

interface BoxSelectProps<T extends string = string> {
  value: T;
  options: BoxSelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  align?: 'left' | 'right';
}

export function BoxSelect<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Pilih opsi',
  disabled = false,
  compact = false,
  align = 'left',
}: BoxSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border text-left transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[46px] px-3.5 py-2.5 text-sm'
        } ${
          open
            ? 'border-[#CC2331] bg-white ring-3 ring-[#CC2331]/10'
            : 'border-[#E4E4E8] bg-[#F8F8FA] hover:border-zinc-300 hover:bg-white'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.dotClass && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} />
          )}
          <span
            className={`truncate font-semibold ${
              selected ? 'text-[#141416]' : 'text-zinc-400'
            }`}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#CC2331]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-40 mt-1.5 min-w-[196px] w-full overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-1.5 shadow-[0_12px_32px_rgba(16,24,40,0.14)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="max-h-60 space-y-0.5 overflow-y-auto">
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? 'bg-[#FDF2F3] text-[#CC2331]'
                      : 'text-[#141416] hover:bg-zinc-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {opt.dotClass && (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`} />
                    )}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#CC2331]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
