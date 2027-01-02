'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, ScanLine, X } from 'lucide-react';
import {
  scanKkImage,
  scanKtpImage,
  type KkScanResult,
  type KtpScanResult,
} from '@/lib/paddleOcr';

interface DocumentScanCameraProps {
  kind: 'ktp' | 'kk';
  /** When false, skip loading the heavy 56MB on-device OCR model (use fast server OCR after capture). */
  autoScan?: boolean;
  onClose: () => void;
  onKtpCaptured: (dataUrl: string, result: KtpScanResult) => void;
  onKkCaptured: (dataUrl: string, result: KkScanResult) => void;
  onManualCapture: (kind: 'ktp' | 'kk', dataUrl: string) => void;
}

interface FrameGeometry {
  /** Frame rect in CSS px relative to the video box. */
  rect: { left: number; top: number; width: number; height: number };
  /** Crop rect in source video pixels. */
  crop: { sx: number; sy: number; sw: number; sh: number };
}

const SCAN_FRAME_SIDE = 800;
const PHOTO_FRAME_SIDE = 1024;
const SCAN_INTERVAL_MS = 800;

/**
 * Live camera scanner with a guide frame. Frames are read with PP-OCRv6 on the
 * device; when the document is readable the photo is captured and the fields
 * are filled automatically.
 */
export function DocumentScanCamera({
  kind,
  autoScan = true,
  onClose,
  onKtpCaptured,
  onKkCaptured,
  onManualCapture,
}: DocumentScanCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const geomRef = useRef<FrameGeometry | null>(null);
  const busyRef = useRef(false);
  const doneRef = useRef(false);
  const attemptsRef = useRef(0);
  const bestRef = useRef<{ frameUrl: string; result: KtpScanResult | KkScanResult } | null>(null);
  const callbacksRef = useRef({ onKtpCaptured, onKkCaptured, onClose, onManualCapture });
  const historyPushedRef = useRef(false);

  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Arahkan dokumen ke dalam frame. Foto otomatis saat terbaca.');
  const [frame, setFrame] = useState<FrameGeometry['rect'] | null>(null);
  const [hint, setHint] = useState('');

  callbacksRef.current = { onKtpCaptured, onKkCaptured, onClose, onManualCapture };

  const aspect = kind === 'ktp' ? 1.586 : 1.414;
  const label = kind === 'ktp' ? 'KTP' : 'Kartu Keluarga (KK)';

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setLive(false);
  }, []);

  const updateFrame = useCallback(() => {
    const box = boxRef.current;
    const video = videoRef.current;
    if (!box || !video) return;
    const cw = box.clientWidth;
    const ch = box.clientHeight;
    const vw = video.videoWidth || 16;
    const vh = video.videoHeight || 9;
    if (cw <= 0 || ch <= 0 || !vw || !vh) return;

    // Video uses object-contain, so compute the displayed image box.
    const scale = Math.min(cw / vw, ch / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const offX = (cw - dw) / 2;
    const offY = (ch - dh) / 2;

    let fw = dw * 0.86;
    let fh = fw / aspect;
    const maxH = dh * 0.78;
    if (fh > maxH) {
      fh = maxH;
      fw = fh * aspect;
    }
    const rect = {
      left: offX + (dw - fw) / 2,
      top: offY + (dh - fh) / 2,
      width: fw,
      height: fh,
    };
    const crop = {
      sx: ((rect.left - offX) / dw) * vw,
      sy: ((rect.top - offY) / dh) * vh,
      sw: (fw / dw) * vw,
      sh: (fh / dh) * vh,
    };
    geomRef.current = { rect, crop };
    setFrame(rect);
  }, [aspect]);

  const startCamera = useCallback(async () => {
    setError('');
    setStarting(true);
    setStatus('Menyiapkan kamera...');
    doneRef.current = false;
    attemptsRef.current = 0;
    bestRef.current = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('unsupported');
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => {});
      setStarting(false);
      setLive(true);
      setStatus(
        autoScan
          ? 'Arahkan dokumen ke dalam frame. Foto otomatis saat terbaca.'
          : `Posisikan ${label} di dalam kotak, lalu tekan Ambil Foto.`
      );
    } catch {
      setStarting(false);
      setLive(false);
      setError(
        'Kamera tidak bisa dibuka. Izinkan akses kamera di browser, lalu coba lagi. Anda juga bisa memakai tombol Galeri.'
      );
    }
  }, [autoScan, label]);

  useEffect(() => {
    void startCamera();
    return () => {
      doneRef.current = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [startCamera]);

  // Tombol Back HP menutup jendela kamera, bukan halaman.
  useEffect(() => {
    const onPop = () => {
      if (!historyPushedRef.current) return;
      historyPushedRef.current = false;
      doneRef.current = true;
      stopCamera();
      callbacksRef.current.onClose();
    };
    window.addEventListener('popstate', onPop);
    try {
      window.history.pushState({ scanCamera: true }, '');
      historyPushedRef.current = true;
    } catch {
      historyPushedRef.current = false;
    }
    return () => {
      window.removeEventListener('popstate', onPop);
      if (historyPushedRef.current) {
        historyPushedRef.current = false;
        try {
          if (window.history.state?.scanCamera) {
            window.history.back();
          }
        } catch {
          // ignore
        }
      }
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!live) return;
    const onResize = () => updateFrame();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [live, updateFrame]);

  const captureFrame = useCallback((maxSide: number): string | null => {
    const video = videoRef.current;
    const geom = geomRef.current;
    if (!video || !geom) return null;
    if (video.readyState < 2 || !video.videoWidth) return null;

    const { sx, sy, sw, sh } = geom.crop;
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  }, []);

  const finishAndClose = (
    frameUrl: string,
    result: KtpScanResult | KkScanResult
  ) => {
    if (doneRef.current) return;
    doneRef.current = true;
    // Tutup dulu jendela kamera, baru proses data.
    stopCamera();
    callbacksRef.current.onClose();
    if (kind === 'ktp') {
      callbacksRef.current.onKtpCaptured(frameUrl, result as KtpScanResult);
    } else {
      callbacksRef.current.onKkCaptured(frameUrl, result as KkScanResult);
    }
  };

  const handleManual = () => {
    if (doneRef.current) return;
    const photo = captureFrame(PHOTO_FRAME_SIDE);
    if (!photo) return;
    doneRef.current = true;
    // Tutup dulu jendela kamera, baru proses data.
    stopCamera();
    callbacksRef.current.onClose();
    callbacksRef.current.onManualCapture(kind, photo);
  };

  const ktpScore = (r: KtpScanResult) =>
    (isValidNik(r.ktp.nik) ? 2 : 0) +
    (r.ktp.nama_lengkap.trim().length >= 3 ? 2 : 0) +
    (r.ktp.tanggal_lahir ? 1 : 0) +
    (r.ktp.alamat ? 1 : 0) +
    (r.ktp.desa_kelurahan ? 1 : 0);

  const kkScore = (r: KkScanResult) =>
    (isValidNik(r.kk.no_kk) ? 3 : 0) +
    (r.kk.nama_kepala_keluarga.trim().length >= 3 ? 1 : 0) +
    (r.anggota.length > 0 ? 1 : 0) +
    (r.kk.alamat ? 1 : 0);

  const isValidNik = (value?: string) => {
    const d = String(value || '').replace(/\D/g, '');
    return d.length === 16;
  };

  useEffect(() => {
    if (!live || !autoScan) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = async () => {
      if (cancelled || doneRef.current) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        if (!geomRef.current) updateFrame();
        if (!busyRef.current && geomRef.current) {
          busyRef.current = true;
          try {
            const frameUrl = captureFrame(SCAN_FRAME_SIDE);
            if (frameUrl) {
              setStatus('Membaca dokumen...');
              if (kind === 'ktp') {
                const result = await scanKtpImage(frameUrl);
                if (cancelled || doneRef.current) return;
                if (result.ready) {
                  finishAndClose(frameUrl, result);
                  return;
                }
                attemptsRef.current += 1;
                const score = ktpScore(result);
                if (score > 0 && (!bestRef.current || score > ktpScore(bestRef.current.result as KtpScanResult))) {
                  bestRef.current = { frameUrl, result };
                }
                setHint(
                  result.ktp.nama_lengkap
                    ? 'Sebagian terbaca. Pastikan NIK dan nama terlihat jelas.'
                    : 'Belum terbaca. Dekatkan kamera dan hindari pantulan cahaya.'
                );
              } else {
                const result = await scanKkImage(frameUrl);
                if (cancelled || doneRef.current) return;
                if (result.ready) {
                  finishAndClose(frameUrl, result);
                  return;
                }
                attemptsRef.current += 1;
                const score = kkScore(result);
                if (score > 0 && (!bestRef.current || score > kkScore(bestRef.current.result as KkScanResult))) {
                  bestRef.current = { frameUrl, result };
                }
                setHint('Belum terbaca. Pastikan nomor KK dan daftar keluarga terlihat jelas.');
              }

              // Fallback: bila setelah beberapa kali baca belum lengkap, pakai hasil terbaik
              // agar kamera tetap menutup dan data sebagian langsung terisi.
              const best = bestRef.current;
              if (best && attemptsRef.current >= 6) {
                const bestScore =
                  kind === 'ktp'
                    ? ktpScore(best.result as KtpScanResult)
                    : kkScore(best.result as KkScanResult);
                const threshold = kind === 'ktp' ? 3 : 2;
                if (bestScore >= threshold) {
                  finishAndClose(best.frameUrl, best.result);
                  return;
                }
              }
            }
          } catch (err) {
            if (!cancelled && !doneRef.current) {
              setHint(
                err instanceof Error
                  ? `Gagal membaca: ${err.message}`
                  : 'Gagal membaca foto. Coba lagi.'
              );
            }
          } finally {
            busyRef.current = false;
          }
        }
      }
      if (!cancelled && !doneRef.current) {
        timer = setTimeout(run, SCAN_INTERVAL_MS);
      }
    };

    timer = setTimeout(run, 400);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [live, autoScan, kind, captureFrame, stopCamera, updateFrame]);

  const popHistorySafely = () => {
    if (!historyPushedRef.current) return;
    historyPushedRef.current = false;
    try {
      if (window.history.state?.scanCamera) {
        window.history.back();
      }
    } catch {
      // ignore
    }
  };

  const handleClose = () => {
    doneRef.current = true;
    stopCamera();
    popHistorySafely();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`Scan ${label}`}
    >
      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <ScanLine className="h-5 w-5 text-white" />
          <div>
            <p className="text-sm font-extrabold leading-tight">Scan {label}</p>
            <p className="text-[11px] text-white/70">Otomatis terbaca &amp; terisi</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Tutup kamera"
          className="relative z-10 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30 active:scale-95"
        >
          <X className="h-6 w-6" />
        </button>
      </div>

      {/* Camera + frame */}
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="absolute inset-0 h-full w-full object-contain"
          onLoadedMetadata={updateFrame}
          onPlaying={updateFrame}
        />

        {/* Guide frame overlay */}
        {frame && live && (
          <div
            className="pointer-events-none absolute rounded-2xl border-2 border-white/90"
            style={{
              left: frame.left,
              top: frame.top,
              width: frame.width,
              height: frame.height,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)',
            }}
          >
            {/* Corner marks */}
            <span className="absolute -left-1 -top-1 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-emerald-400" />
            <span className="absolute -right-1 -top-1 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-emerald-400" />
            <span className="absolute -bottom-1 -left-1 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
            <span className="absolute -bottom-1 -right-1 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-emerald-400" />
          </div>
        )}

        {starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-sm font-semibold">
            <Loader2 className="h-6 w-6 animate-spin" />
            Menyiapkan kamera...
          </div>
        )}

        {error && !starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
            <Camera className="h-8 w-8 text-white/70" />
            <p className="text-sm font-semibold text-white/90">{error}</p>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="touch-manipulation rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-black"
            >
              Coba Lagi
            </button>
          </div>
        )}
      </div>

      {/* Footer status */}
      <div className="space-y-2 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-bold text-white">
          {live && autoScan && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />}
          {status}
        </p>
        {hint && live && autoScan && <p className="text-[11px] text-white/65">{hint}</p>}
        <button
          type="button"
          onClick={handleManual}
          disabled={!live}
          className="mx-auto flex min-h-[52px] w-full max-w-xs touch-manipulation items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-extrabold text-white shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] disabled:opacity-50"
        >
          <Camera className="h-5 w-5" />
          Ambil Foto {kind === 'ktp' ? 'KTP' : 'KK'}
        </button>
        <p className="text-[10px] text-white/50">
          {autoScan
            ? 'Pemindaian memakai PP-OCRv6 di HP (tanpa AI). Pemindaian pertama memuat mesin OCR.'
            : 'Kamera cepat aktif — data dibaca otomatis setelah foto diambil.'}
        </p>
      </div>
    </div>
  );
}
