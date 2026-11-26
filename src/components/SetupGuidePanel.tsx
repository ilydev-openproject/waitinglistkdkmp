'use client';

import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Loader2,
  Lock,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { HealthStatus } from '@/lib/types';

interface SetupGuidePanelProps {
  health: HealthStatus;
  codeGsContent: string;
}

export function SetupGuidePanel({ health, codeGsContent }: SetupGuidePanelProps) {
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState<'gemini' | 'sheet' | null>(null);
  const [testResult, setTestResult] = useState<{
    target: 'gemini' | 'sheet';
    ok: boolean;
    message: string;
    sheetUrl?: string;
  } | null>(null);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(codeGsContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleTest = async (target: 'gemini' | 'sheet') => {
    setTesting(target);
    setTestResult(null);
    try {
      const res = await fetch('/api/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      setTestResult({
        target,
        ok: Boolean(res.ok && data?.ok),
        message: data?.message || data?.error || 'Selesai dites.',
        sheetUrl: data?.spreadsheet_url,
      });
    } catch (err) {
      setTestResult({
        target,
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal mengetes koneksi.',
      });
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* STATUS KONEKSI */}
      <section className="kdkmp-card p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
          Status Koneksi Server
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Kunci API disimpan aman di server Vercel (atau .env.local di komputer).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-[#141416]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF2F3] text-[#CC2331]">
                  <Sparkles className="h-4 w-4" />
                </span>
                Gemini Vision AI
              </span>
              {health.gemini_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  <XCircle className="h-3 w-3" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Model: <code className="font-mono font-semibold text-zinc-700">{health.gemini_model}</code>
            </p>
            <button
              type="button"
              disabled={!health.gemini_configured || testing !== null}
              onClick={() => handleTest('gemini')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            >
              {testing === 'gemini' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Gemini AI
            </button>
          </div>

          <div className="rounded-2xl border border-black/[0.05] bg-[#F8F8FA] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-[#141416]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Database className="h-4 w-4" />
                </span>
                Google Spreadsheet
              </span>
              {health.sheet_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  <XCircle className="h-3 w-3" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Apps Script + <code className="font-mono">LockService</code> anti-tabrakan.
            </p>
            <button
              type="button"
              disabled={!health.sheet_configured || testing !== null}
              onClick={() => handleTest('sheet')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            >
              {testing === 'sheet' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Spreadsheet
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-3 rounded-2xl border px-4 py-3 text-sm ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="font-semibold">{testResult.message}</div>
            {testResult.sheetUrl && (
              <a
                href={testResult.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold underline"
              >
                Buka Google Spreadsheet <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </section>

      {/* PANDUAN PASANG GOOGLE SPREADSHEET */}
      <section className="kdkmp-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#141416] sm:text-base">
            Script Google Spreadsheet (Code.gs)
          </h2>
          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#141416] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-black active:scale-[0.98]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Script Tersalin!' : 'Salin Code.gs'}
          </button>
        </div>

        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-zinc-600 sm:text-sm">
          <li>
            Buka Google Spreadsheet target → menu <strong>Ekstensi → Apps Script</strong>.
          </li>
          <li>
            Tempel script <strong>Code.gs</strong> terbaru. Foto KTP & KK otomatis diarsipkan ke folder Google Drive Anda, lalu link dan preview gambarnya langsung masuk ke Spreadsheet.
          </li>
          <li>
            Klik <strong>Deploy → New deployment</strong> (atau <em>Manage deployments → Edit → New version</em> jika update) → pilih <strong>Web app</strong> (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>).
          </li>
          <li>
            Masukkan URL <code className="font-mono">/exec</code> & <code className="font-mono">GEMINI_API_KEY</code> ke Environment Variables Vercel.
          </li>
        </ol>

        <details className="mt-4 rounded-2xl border border-zinc-200/80 bg-[#F8F8FA] p-3">
          <summary className="cursor-pointer text-xs font-bold text-[#141416]">
            Lihat Isi google-apps-script/Code.gs
          </summary>
          <pre className="mt-3 max-h-72 overflow-auto rounded-xl bg-[#141416] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-100">
            {codeGsContent}
          </pre>
        </details>
      </section>

      {/* CARA KUNCI SETELAH SELESAI */}
      <section className="rounded-2xl border border-[#CC2331]/15 bg-[#FDF2F3]/80 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#141416]">
          <Lock className="h-4 w-4 text-[#CC2331]" />
          Kunci Aplikasi Setelah Input Selesai
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-zinc-700 sm:text-sm">
          Setelah Spreadsheet diserahkan, ubah <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-[#CC2331]">APP_LOCKED=true</code> di Vercel (lalu Redeploy) atau pause/hapus project Vercel Anda.
        </p>
      </section>
    </div>
  );
}
