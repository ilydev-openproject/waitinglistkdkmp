'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { getDesilMeta } from '@/lib/desil';
import { digitsOnly } from '@/lib/validators';

interface CekDesilWidgetProps {
  nik: string;
  currentDesil?: string;
  autoLoad?: boolean;
  onDesilDetected: (desil: string) => void;
}

export function CekDesilWidget({
  nik,
  currentDesil,
  autoLoad = false,
  onDesilDetected,
}: CekDesilWidgetProps) {
  const cleanNik = digitsOnly(nik);
  const [captchaUrl, setCaptchaUrl] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    setCaptchaInput('');
    try {
      const res = await fetch('/api/cekbansos', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.captchaDataUrl || !data?.challengeToken) {
        throw new Error(data?.error || 'Gagal memuat CAPTCHA Cek Bansos.');
      }
      setCaptchaUrl(data.captchaDataUrl);
      setChallengeToken(data.challengeToken);
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memuat CAPTCHA.',
      });
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    if (autoLoad && cleanNik.length === 16 && !captchaUrl && !loadingCaptcha) {
      loadCaptcha();
    }
  }, [autoLoad, cleanNik, captchaUrl, loadingCaptcha, loadCaptcha]);

  const handleCheck = async () => {
    if (cleanNik.length !== 16) {
      setStatusMsg({ ok: false, text: 'NIK harus 16 digit terlebih dahulu.' });
      return;
    }
    if (!captchaInput.trim() || !challengeToken) {
      setStatusMsg({ ok: false, text: 'Masukkan huruf kode CAPTCHA terlebih dahulu.' });
      return;
    }

    setChecking(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/cekbansos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken,
          nik: cleanNik,
          captcha: captchaInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setStatusMsg({
          ok: false,
          text: data?.message || 'CAPTCHA salah atau sesi kedaluwarsa.',
        });
        loadCaptcha();
        return;
      }

      if (data.desil) {
        onDesilDetected(data.desil);
        setStatusMsg({
          ok: true,
          text: data.message || `Desil ${data.desil} berhasil diambil & disimpan.`,
        });
      } else {
        setStatusMsg({
          ok: false,
          text: data.message || 'Desil tidak ditemukan untuk NIK tersebut.',
        });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal mengecek Desil.',
      });
    } finally {
      setChecking(false);
    }
  };

  const meta = currentDesil ? getDesilMeta(currentDesil) : null;

  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-extrabold text-[#141416]">
          Cek Desil Otomatis via Kemensos
        </div>
        {meta && meta.value && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ring-1 ${meta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
            {meta.label}
          </span>
        )}
      </div>

      {cleanNik.length !== 16 ? (
        <p className="mt-1.5 text-[11px] text-zinc-500">
          Isi atau scan NIK 16 digit terlebih dahulu untuk memunculkan CAPTCHA Cek Bansos.
        </p>
      ) : (
        <div className="mt-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {captchaUrl ? (
              <img
                src={captchaUrl}
                alt="CAPTCHA Cek Bansos"
                className="h-11 rounded-xl border border-zinc-200 bg-zinc-50 object-contain px-1.5"
              />
            ) : (
              <div className="flex h-11 w-32 items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-[11px] text-zinc-400">
                {loadingCaptcha ? 'Memuat...' : 'Belum dimuat'}
              </div>
            )}

            <button
              type="button"
              disabled={loadingCaptcha}
              onClick={loadCaptcha}
              title="Muat / Ganti Huruf Kode CAPTCHA"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#F8F8FA] px-3 text-xs font-bold text-[#141416] transition hover:bg-zinc-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingCaptcha ? 'animate-spin' : ''}`} />
              <span>{captchaUrl ? 'Ganti Kode' : 'Muat CAPTCHA'}</span>
            </button>
          </div>

          {captchaUrl && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCheck();
                  }
                }}
                placeholder="Ketik huruf kode di atas..."
                className="kdkmp-field flex-1 text-base sm:text-sm"
                autoComplete="off"
              />
              <button
                type="button"
                disabled={checking || !captchaInput.trim()}
                onClick={handleCheck}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#CC2331] px-4 text-xs font-extrabold text-white transition hover:bg-[#B01B27] active:scale-[0.98] disabled:opacity-50"
              >
                {checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                <span>{checking ? 'Mengecek...' : 'Cek Desil'}</span>
              </button>
            </div>
          )}

          {statusMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                statusMsg.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {statusMsg.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#CC2331]" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
