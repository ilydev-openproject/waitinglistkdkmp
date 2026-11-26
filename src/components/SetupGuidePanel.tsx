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
      // Fallback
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
    <div className="space-y-5 pb-10">
      {/* STATUS KONEKSI SERVER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
          Status Koneksi & Environment Vercel
        </h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Semua kunci rahasia disimpan aman di Environment Variables Vercel (atau `.env.local` saat testing di komputer).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Sparkles className="h-4 w-4 text-red-700" />
                Gemini Vision AI
              </span>
              {health.gemini_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terpasang
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <XCircle className="h-3.5 w-3.5" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Model aktif: <code className="font-mono font-semibold">{health.gemini_model}</code>
            </p>
            <button
              type="button"
              disabled={!health.gemini_configured || testing !== null}
              onClick={() => handleTest('gemini')}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {testing === 'gemini' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Gemini AI
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Database className="h-4 w-4 text-emerald-700" />
                Google Spreadsheet
              </span>
              {health.sheet_configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terpasang
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <XCircle className="h-3.5 w-3.5" />
                  Belum Diset
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Menggunakan Apps Script + <code className="font-mono">LockService</code> anti-tabrakan.
            </p>
            <button
              type="button"
              disabled={!health.sheet_configured || testing !== null}
              onClick={() => handleTest('sheet')}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {testing === 'sheet' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tes Koneksi Spreadsheet
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-3 rounded-xl border px-4 py-3 text-sm ${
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
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
            Langkah Pasang Google Spreadsheet (2 Menit)
          </h2>
          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Script Tersalin!' : 'Salin Script Code.gs'}
          </button>
        </div>

        <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs text-slate-700 sm:text-sm">
          <li>
            Buat 1 <strong>Google Spreadsheet baru</strong> yang nanti akan Anda serahkan setelah selesai.
          </li>
          <li>
            Klik menu <strong>Ekstensi (Extensions) → Apps Script</strong>.
          </li>
          <li>
            Hapus isi editor bawaan, lalu tempel seluruh kode <strong>Code.gs</strong> (klik tombol <em>Salin Script Code.gs</em> di atas).
          </li>
          <li>
            <em>(Opsional)</em> Jika ingin arsip foto KTP & KK ikut masuk ke Google Drive, buat 1 folder di Drive, ambil ID foldernya dari URL, lalu isi ke variabel{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">DRIVE_FOLDER_ID</code>. Kalau hanya butuh datanya di Spreadsheet, biarkan kosong <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">''</code>.
          </li>
          <li>
            Klik <strong>Terapkan (Deploy) → Deployment baru (New deployment) → Jenis: Aplikasi Web (Web app)</strong>.
            <ul className="mt-1 list-disc pl-5 text-slate-600">
              <li>Execute as / Jalankan sebagai: <strong>Me (Email Anda)</strong></li>
              <li>Who has access / Yang memiliki akses: <strong>Anyone (Siapa saja)</strong></li>
            </ul>
          </li>
          <li>
            Salin <strong>Web app URL</strong> (akhiran <code className="font-mono">/exec</code>), lalu masukkan ke Environment Variable Vercel:
            <div className="mt-1.5 rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
              GEMINI_API_KEY=AIzaSy...
              <br />
              GAS_WEBAPP_URL=https://script.google.com/macros/s/.../exec
              <br />
              GAS_SECRET_TOKEN=kopdes-pakem-2026
              <br />
              APP_LOCKED=false
            </div>
          </li>
        </ol>

        <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-700">
            Lihat Isi File google-apps-script/Code.gs
          </summary>
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
            {codeGsContent}
          </pre>
        </details>
      </section>

      {/* CARA KUNCI SETELAH SELESAI */}
      <section className="rounded-2xl border border-red-200 bg-red-50/70 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-red-950 sm:text-base">
          <Lock className="h-4 w-4 text-red-700" />
          Cara Mengunci Aplikasi Setelah Input Selesai Hari Itu
        </h3>
        <p className="mt-1.5 text-xs text-red-900 sm:text-sm">
          Setelah seluruh manager KDKMP selesai menginput dan Google Spreadsheet siap diserahkan:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-900 sm:text-sm">
          <li>
            <strong>Cara 1 (Instan lewat Vercel Env):</strong> Ubah <code className="rounded bg-white px-1 font-mono font-bold">APP_LOCKED=true</code> di Vercel lalu Redeploy, maka aplikasi langsung menampilkan layar tutup dan menolak semua request API.
          </li>
          <li>
            <strong>Cara 2 (Permanen):</strong> Hapus/Archive deployment Apps Script di Google Spreadsheet tersebut atau Pause/Delete project di dashboard Vercel Anda. Spreadsheet tetap utuh 100% dan aman untuk diserahkan!
          </li>
        </ul>
      </section>
    </div>
  );
}
