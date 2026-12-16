'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Flashlight, Loader2, Sparkles, X } from 'lucide-react';
import { isValidIndonesianNik, runPureOcrOnInput } from '@/lib/localOcrFallback';
import type { OcrExtractionResponse } from '@/lib/types';

interface CameraOcrScannerModalProps {
  open: boolean;
  mode: 'ktp' | 'kk';
  onClose: () => void;
  onCaptured: (result: { dataUrl: string; ocr: OcrExtractionResponse }) => void;
  onFallbackFileSelect: (file: File | undefined) => void;
}

interface ExtendedVideoCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
}

type FrameState = 'searching' | 'aligning' | 'green' | 'processing';

function mergeOcrBest(
  prev: OcrExtractionResponse | null,
  next: OcrExtractionResponse
): OcrExtractionResponse {
  if (!prev) return next;
  const pick = (a: string, b: string) =>
    b && b.trim().length > a.trim().length ? b : a || b;

  const chooseNik = (a: string, b: string) => {
    if (isValidIndonesianNik(b)) return b;
    if (isValidIndonesianNik(a)) return a;
    if (b.length === 16) return b;
    return a.length === 16 ? a : b || a;
  };

  return {
    ...next,
    ktp: {
      nik: chooseNik(prev.ktp.nik, next.ktp.nik),
      nama_lengkap: pick(prev.ktp.nama_lengkap, next.ktp.nama_lengkap),
      tempat_lahir: pick(prev.ktp.tempat_lahir, next.ktp.tempat_lahir),
      tanggal_lahir: next.ktp.tanggal_lahir || prev.ktp.tanggal_lahir,
      jenis_kelamin: next.ktp.jenis_kelamin || prev.ktp.jenis_kelamin,
      golongan_darah: next.ktp.golongan_darah || prev.ktp.golongan_darah,
      alamat: pick(prev.ktp.alamat, next.ktp.alamat),
      rt: next.ktp.rt || prev.ktp.rt,
      rw: next.ktp.rw || prev.ktp.rw,
      dusun: pick(prev.ktp.dusun, next.ktp.dusun),
      desa_kelurahan: pick(prev.ktp.desa_kelurahan, next.ktp.desa_kelurahan),
      kecamatan: pick(prev.ktp.kecamatan, next.ktp.kecamatan),
      kabupaten_kota: pick(prev.ktp.kabupaten_kota, next.ktp.kabupaten_kota),
      provinsi: pick(prev.ktp.provinsi, next.ktp.provinsi),
      agama: next.ktp.agama || prev.ktp.agama,
      status_perkawinan: next.ktp.status_perkawinan || prev.ktp.status_perkawinan,
      pekerjaan: next.ktp.pekerjaan || prev.ktp.pekerjaan,
      kewarganegaraan: next.ktp.kewarganegaraan || prev.ktp.kewarganegaraan,
      berlaku_hingga: next.ktp.berlaku_hingga || prev.ktp.berlaku_hingga,
    },
    kk: {
      no_kk: chooseNik(prev.kk.no_kk, next.kk.no_kk),
      nama_kepala_keluarga: pick(prev.kk.nama_kepala_keluarga, next.kk.nama_kepala_keluarga),
      hubungan_pendaftar_kk: next.kk.hubungan_pendaftar_kk || prev.kk.hubungan_pendaftar_kk,
      alamat: pick(prev.kk.alamat, next.kk.alamat),
      rt: next.kk.rt || prev.kk.rt,
      rw: next.kk.rw || prev.kk.rw,
      dusun: pick(prev.kk.dusun, next.kk.dusun),
      desa_kelurahan: pick(prev.kk.desa_kelurahan, next.kk.desa_kelurahan),
      kecamatan: pick(prev.kk.kecamatan, next.kk.kecamatan),
      kabupaten_kota: pick(prev.kk.kabupaten_kota, next.kk.kabupaten_kota),
      provinsi: pick(prev.kk.provinsi, next.kk.provinsi),
      kode_pos: next.kk.kode_pos || prev.kk.kode_pos,
    },
    anggota_keluarga:
      next.anggota_keluarga.length >= prev.anggota_keluarga.length
        ? next.anggota_keluarga
        : prev.anggota_keluarga,
  };
}

interface FrameQualityMetrics {
  meanLum: number;
  stdLum: number;
  sharpness: number;
  textEdgeRatio: number;
  motionDiff: number;
  isSharpDocument: boolean;
  isSteady: boolean;
  hint: string;
}

function analyzeFrameQuality(
  canvas: HTMLCanvasElement,
  prevSample: Uint8Array | null,
  mode: 'ktp' | 'kk'
): { metrics: FrameQualityMetrics; sample: Uint8Array } {
  const sw = 220;
  const sh = Math.max(80, Math.round((sw * canvas.height) / Math.max(1, canvas.width)));
  const tmp = document.createElement('canvas');
  tmp.width = sw;
  tmp.height = sh;
  const ctx = tmp.getContext('2d');
  if (!ctx) {
    return {
      metrics: {
        meanLum: 120,
        stdLum: 30,
        sharpness: 12,
        textEdgeRatio: 0.1,
        motionDiff: 0,
        isSharpDocument: true,
        isSteady: true,
        hint: 'Memindai...',
      },
      sample: new Uint8Array(0),
    };
  }

  ctx.drawImage(canvas, 0, 0, sw, sh);
  const px = ctx.getImageData(0, 0, sw, sh).data;
  const lums = new Uint8Array(sw * sh);

  let sum = 0;
  let sumSq = 0;
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const lum = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    lums[p] = lum;
    sum += lum;
    sumSq += lum * lum;
  }

  const total = lums.length || 1;
  const meanLum = sum / total;
  const variance = Math.max(0, sumSq / total - meanLum * meanLum);
  const stdLum = Math.sqrt(variance);

  // Measure interior sharpness & crisp edge density (avoiding outer 8% margin)
  const xStart = Math.round(sw * 0.08);
  const xEnd = Math.round(sw * 0.92);
  const yStart = Math.round(sh * 0.08);
  const yEnd = Math.round(sh * 0.92);

  let gradSum = 0;
  let strongEdges = 0;
  let interiorCount = 0;

  for (let y = yStart; y < yEnd - 1; y++) {
    const row = y * sw;
    for (let x = xStart; x < xEnd - 1; x++) {
      const idx = row + x;
      const gx = Math.abs(lums[idx + 1] - lums[idx]);
      const gy = Math.abs(lums[idx + sw] - lums[idx]);
      const g = gx + gy;
      gradSum += g;
      if (g >= 24) strongEdges++;
      interiorCount++;
    }
  }

  const sharpness = gradSum / Math.max(1, interiorCount);
  const textEdgeRatio = strongEdges / Math.max(1, interiorCount);

  let motionDiff = 0;
  if (prevSample && prevSample.length === lums.length) {
    let diffSum = 0;
    for (let i = 0; i < lums.length; i++) {
      diffSum += Math.abs(lums[i] - prevSample[i]);
    }
    motionDiff = diffSum / lums.length;
  }

  const minSharpness = mode === 'ktp' ? 8.2 : 6.8;
  const goodLight = meanLum >= 42 && meanLum <= 238;
  const hasDetail = stdLum >= 18 && textEdgeRatio >= 0.055;
  const isSharp = sharpness >= minSharpness;
  const isSteady = !prevSample || prevSample.length !== lums.length || motionDiff <= 10.5;
  const isSharpDocument = goodLight && hasDetail && isSharp;

  let hint = 'Posisikan dokumen pas di dalam kotak';
  if (meanLum < 42) hint = 'Terlalu gelap — nyalakan lampu flash atau cari cahaya terang';
  else if (meanLum > 238) hint = 'Terlalu silau — miringkan sedikit agar tidak memantul';
  else if (!hasDetail) hint = 'Arahkan kamera mendekat hingga teks memenuhi kotak';
  else if (!isSharp) hint = 'Menunggu kamera fokus tajam...';
  else if (!isSteady) hint = 'Tahan tangan sebentar agar tidak goyang...';
  else hint = 'Posisi pas! Menahan fokus...';

  return {
    metrics: {
      meanLum,
      stdLum,
      sharpness,
      textEdgeRatio,
      motionDiff,
      isSharpDocument,
      isSteady,
      hint,
    },
    sample: lums,
  };
}

function emptyFallbackOcr(message: string): OcrExtractionResponse {
  return {
    ok: true,
    source: 'pure-ocr-manual',
    ktp: {
      nik: '',
      nama_lengkap: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      jenis_kelamin: '',
      golongan_darah: '',
      alamat: '',
      rt: '',
      rw: '',
      dusun: '',
      desa_kelurahan: '',
      kecamatan: '',
      kabupaten_kota: '',
      provinsi: '',
      agama: '',
      status_perkawinan: '',
      pekerjaan: '',
      kewarganegaraan: 'WNI',
      berlaku_hingga: 'SEUMUR HIDUP',
    },
    kk: {
      no_kk: '',
      nama_kepala_keluarga: '',
      hubungan_pendaftar_kk: '',
      alamat: '',
      rt: '',
      rw: '',
      dusun: '',
      desa_kelurahan: '',
      kecamatan: '',
      kabupaten_kota: '',
      provinsi: '',
      kode_pos: '',
    },
    anggota_keluarga: [],
    cross_check: {
      status: 'incomplete',
      message,
      matched_relation: '',
    },
    notes: message,
  };
}

export function CameraOcrScannerModal({
  open,
  mode,
  onClose,
  onCaptured,
  onFallbackFileSelect,
}: CameraOcrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const bestOcrRef = useRef<OcrExtractionResponse | null>(null);
  const prevSampleRef = useRef<Uint8Array | null>(null);
  const stableCountRef = useRef(0);
  const readyAtRef = useRef(0);
  const busyOcrProbeRef = useRef(false);
  const captureTriggeredRef = useRef(false);
  const mountedRef = useRef(true);

  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [frameState, setFrameState] = useState<FrameState>('searching');
  const [statusHint, setStatusHint] = useState('Menyiapkan kamera...');
  const [ocrProgressMsg, setOcrProgressMsg] = useState('');
  const [liveOcr, setLiveOcr] = useState<OcrExtractionResponse | null>(null);
  const [frozenPreviewUrl, setFrozenPreviewUrl] = useState<string | null>(null);
  const [stableProgress, setStableProgress] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const captureFrameCanvas = useCallback(
    (maxWidth?: number): HTMLCanvasElement | null => {
      const video = videoRef.current;
      const frame = frameRef.current;
      if (!video || !frame || !video.videoWidth || !video.videoHeight) return null;

      const vRect = video.getBoundingClientRect();
      const fRect = frame.getBoundingClientRect();
      if (!vRect.width || !vRect.height || !fRect.width || !fRect.height) return null;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const scale = Math.max(vRect.width / vw, vRect.height / vh);
      const offsetX = (vRect.width - vw * scale) / 2;
      const offsetY = (vRect.height - vh * scale) / 2;

      const sx = Math.max(0, (fRect.left - vRect.left - offsetX) / scale);
      const sy = Math.max(0, (fRect.top - vRect.top - offsetY) / scale);
      const sw = Math.min(vw - sx, fRect.width / scale);
      const sh = Math.min(vh - sy, fRect.height / scale);
      if (sw <= 20 || sh <= 20) return null;

      const targetMax = maxWidth ?? (mode === 'ktp' ? 1750 : 2000);
      const outScale = sw > targetMax ? targetMax / sw : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * outScale);
      canvas.height = Math.round(sh * outScale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      return canvas;
    },
    [mode]
  );

  const finalizeCaptureWithOcr = useCallback(
    async (capturedCanvas: HTMLCanvasElement, skipGreenDelay = false) => {
      if (captureTriggeredRef.current) return;
      captureTriggeredRef.current = true;

      setFrameState('green');
      setStatusHint('Frame Hijau! Mengambil foto & menjalankan Pure OCR...');

      if (!skipGreenDelay) {
        await new Promise((r) => window.setTimeout(r, 340));
      }
      if (!mountedRef.current) return;

      // Re-grab freshest canvas just in case focus became even sharper right on green lock
      const crispCanvas = (!skipGreenDelay ? captureFrameCanvas() : null) || capturedCanvas;
      const dataUrl = crispCanvas.toDataURL('image/jpeg', 0.9);

      setFrozenPreviewUrl(dataUrl);
      setFrameState('processing');
      setOcrProgressMsg('Menjalankan Pure OCR pada foto frame hijau...');
      stopCamera();

      try {
        const fullOcr = await runPureOcrOnInput(
          mode === 'ktp' ? crispCanvas : null,
          mode === 'kk' ? crispCanvas : null,
          (msg) => {
            if (mountedRef.current) setOcrProgressMsg(msg);
          },
          { fastMode: false }
        );
        if (!mountedRef.current) return;
        const merged = mergeOcrBest(bestOcrRef.current, fullOcr);
        onCaptured({ dataUrl, ocr: merged });
      } catch {
        if (!mountedRef.current) return;
        onCaptured({
          dataUrl,
          ocr:
            bestOcrRef.current ||
            emptyFallbackOcr('Foto diambil dari frame hijau — silakan periksa kembali data.'),
        });
      }
    },
    [captureFrameCanvas, mode, onCaptured, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    bestOcrRef.current = null;
    prevSampleRef.current = null;
    stableCountRef.current = 0;
    readyAtRef.current = 0;
    busyOcrProbeRef.current = false;
    captureTriggeredRef.current = false;
    setLiveOcr(null);
    setCameraError('');
    setFrozenPreviewUrl(null);
    setFrameState('searching');
    setStatusHint('Menyiapkan kamera...');
    setOcrProgressMsg('');
    setStableProgress(0);

    (async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Kamera live tidak tersedia di browser ini. Gunakan tombol Kamera Bawaan di bawah.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as ExtendedVideoCapabilities | undefined;
        setTorchSupported(Boolean(caps?.torch));

        if (caps?.focusMode?.includes('continuous')) {
          track
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet],
            })
            .catch(() => {});
        }

        readyAtRef.current = Date.now() + 850;
        setCameraReady(true);
        setStatusHint(
          mode === 'ktp'
            ? 'Posisikan e-KTP pas di dalam kotak...'
            : 'Posisikan Kartu Keluarga pas di dalam kotak...'
        );
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `Tidak dapat membuka kamera: ${err.message}`
              : 'Izin kamera ditolak atau tidak tersedia.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, mode, stopCamera]);

  // Fast visual alignment + sharpness loop (every 260ms) -> turns frame GREEN & auto-captures
  useEffect(() => {
    if (!open || !cameraReady) return;

    const timer = window.setInterval(() => {
      if (captureTriggeredRef.current) return;
      if (Date.now() < readyAtRef.current) return;

      const canvas = captureFrameCanvas();
      if (!canvas) return;

      const { metrics, sample } = analyzeFrameQuality(canvas, prevSampleRef.current, mode);
      prevSampleRef.current = sample;

      const nikConfirmed =
        mode === 'ktp'
          ? isValidIndonesianNik(bestOcrRef.current?.ktp.nik || '')
          : isValidIndonesianNik(bestOcrRef.current?.kk.no_kk || '');

      if (nikConfirmed && metrics.meanLum >= 42 && metrics.isSteady) {
        stableCountRef.current = 4;
        setStableProgress(4);
        void finalizeCaptureWithOcr(canvas, false);
        return;
      }

      if (metrics.isSharpDocument && metrics.isSteady) {
        stableCountRef.current = Math.min(4, stableCountRef.current + 1);
        setStableProgress(stableCountRef.current);

        if (stableCountRef.current >= 4) {
          void finalizeCaptureWithOcr(canvas, false);
          return;
        }
        setFrameState('aligning');
        setStatusHint(`Posisi pas! Menahan fokus (${stableCountRef.current}/4)...`);
      } else {
        // Decay gradually rather than hard reset on a tiny micro-shake
        if (!metrics.isSharpDocument) {
          stableCountRef.current = 0;
        } else {
          stableCountRef.current = Math.max(0, stableCountRef.current - 1);
        }
        setStableProgress(stableCountRef.current);
        setFrameState(stableCountRef.current > 0 ? 'aligning' : 'searching');
        setStatusHint(metrics.hint);
      }
    }, 260);

    return () => window.clearInterval(timer);
  }, [open, cameraReady, mode, captureFrameCanvas, finalizeCaptureWithOcr]);

  // Parallel lightweight Pure OCR probe while aligning (speeds up NIK/KK lock & updates live chips)
  useEffect(() => {
    if (!open || !cameraReady) return;

    const ocrTimer = window.setInterval(async () => {
      if (busyOcrProbeRef.current || captureTriggeredRef.current) return;
      if (Date.now() < readyAtRef.current) return;

      const canvas = captureFrameCanvas(1250);
      if (!canvas) return;

      busyOcrProbeRef.current = true;
      try {
        const ocr = await runPureOcrOnInput(
          mode === 'ktp' ? canvas : null,
          mode === 'kk' ? canvas : null,
          undefined,
          { fastMode: true }
        );
        if (captureTriggeredRef.current || !mountedRef.current) return;

        const merged = mergeOcrBest(bestOcrRef.current, ocr);
        bestOcrRef.current = merged;
        setLiveOcr(merged);

        const keyDetected =
          mode === 'ktp'
            ? isValidIndonesianNik(merged.ktp.nik)
            : isValidIndonesianNik(merged.kk.no_kk);

        if (keyDetected) {
          void finalizeCaptureWithOcr(canvas, false);
        }
      } catch {
        // ignore transient preview OCR errors
      } finally {
        busyOcrProbeRef.current = false;
      }
    }, 1100);

    return () => window.clearInterval(ocrTimer);
  }, [open, cameraReady, mode, captureFrameCanvas, finalizeCaptureWithOcr]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if unsupported
    }
  };

  const handleManualCapture = () => {
    if (captureTriggeredRef.current) return;
    const canvas = captureFrameCanvas();
    if (!canvas) return;
    void finalizeCaptureWithOcr(canvas, true);
  };

  if (!open) return null;

  const hasNik = (liveOcr?.ktp.nik.length || 0) === 16;
  const hasName = (liveOcr?.ktp.nama_lengkap.trim().length || 0) >= 3;
  const hasNoKk = (liveOcr?.kk.no_kk.length || 0) === 16;
  const memberCount = liveOcr?.anggota_keluarga.length || 0;

  const isGreen = frameState === 'green' || frameState === 'processing';
  const isAligning = frameState === 'aligning';
  const cornerBorderClass = isGreen
    ? 'border-emerald-400'
    : isAligning
      ? 'border-amber-300'
      : 'border-[#CC2331]';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Frame Hijau Auto-Capture + Pure OCR
          </p>
          <h3 className="text-sm font-extrabold">
            {mode === 'ktp' ? 'Arahkan Kamera ke e-KTP' : 'Arahkan Kamera ke Kartu Keluarga'}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {torchSupported && frameState !== 'processing' && (
            <button
              type="button"
              onClick={handleToggleTorch}
              className={`rounded-full p-2.5 transition ${
                torchOn ? 'bg-amber-400 text-black' : 'bg-white/15 text-white'
              }`}
              title="Lampu Flash"
            >
              <Flashlight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              captureTriggeredRef.current = true;
              stopCamera();
              onClose();
            }}
            className="rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            title="Tutup Kamera"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Video + Frame Guide */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {!cameraError ? (
          <>
            {!frozenPreviewUrl && (
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            {/* Framed Target Box */}
            <div className="pointer-events-none relative z-10 flex flex-col items-center">
              <div
                ref={frameRef}
                className={`relative overflow-hidden rounded-2xl border-4 transition-all duration-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] ${
                  isGreen
                    ? 'border-emerald-400 bg-emerald-400/10 ring-4 ring-emerald-400/50 scale-[1.01]'
                    : isAligning
                      ? 'border-amber-300 ring-2 ring-amber-300/35'
                      : 'border-white/90'
                } ${
                  mode === 'ktp'
                    ? 'aspect-[1.586/1] w-[90vw] max-w-[440px]'
                    : 'aspect-[1.414/1] w-[94vw] max-w-[540px]'
                }`}
              >
                {frozenPreviewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={frozenPreviewUrl}
                    alt="Hasil tangkapan frame"
                    className="h-full w-full object-cover"
                  />
                )}

                {frameState === 'processing' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 backdrop-blur-[1px]">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                    <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold text-white shadow">
                      {ocrProgressMsg || 'Membaca Pure OCR...'}
                    </span>
                  </div>
                )}

                {/* Corner markers */}
                <span
                  className={`absolute left-1 top-1 h-5 w-5 rounded-tl-lg border-l-4 border-t-4 transition-colors ${cornerBorderClass}`}
                />
                <span
                  className={`absolute right-1 top-1 h-5 w-5 rounded-tr-lg border-r-4 border-t-4 transition-colors ${cornerBorderClass}`}
                />
                <span
                  className={`absolute bottom-1 left-1 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 transition-colors ${cornerBorderClass}`}
                />
                <span
                  className={`absolute bottom-1 right-1 h-5 w-5 rounded-br-lg border-b-4 border-r-4 transition-colors ${cornerBorderClass}`}
                />

                {mode === 'ktp' && !frozenPreviewUrl && (
                  <div
                    className={`absolute left-[16%] top-[14%] h-[18%] w-[58%] rounded-lg border border-dashed transition-colors ${
                      isGreen
                        ? 'border-emerald-300 bg-emerald-400/10'
                        : 'border-amber-300/75 bg-amber-300/5'
                    }`}
                  >
                    <span
                      className={`absolute -top-4 left-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        isGreen
                          ? 'bg-emerald-500 text-white'
                          : 'bg-black/75 text-amber-200'
                      }`}
                    >
                      Area NIK
                    </span>
                  </div>
                )}
              </div>

              {/* Alignment Progress Bar & Live Status */}
              <div className="mt-4 flex flex-col items-center gap-2 px-4 text-center">
                {frameState === 'green' || frameState === 'processing' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-white shadow-lg">
                    <CheckCircle2 className="h-4 w-4" />
                    {frameState === 'processing'
                      ? ocrProgressMsg || 'Menjalankan Pure OCR...'
                      : 'Frame Hijau! Mengambil foto & membaca OCR...'}
                  </span>
                ) : (
                  <>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold ring-1 ${
                        isAligning
                          ? 'bg-amber-400/20 text-amber-200 ring-amber-300/60'
                          : 'bg-black/70 text-zinc-200 ring-white/20'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isAligning ? 'bg-amber-300 animate-ping' : 'bg-white/60'
                        }`}
                      />
                      {statusHint}
                    </span>

                    {/* Visual focus-lock progress meter toward Green frame */}
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1.5 w-7 rounded-full transition-colors ${
                            stableProgress >= step ? 'bg-emerald-400' : 'bg-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}

                {/* Live Detection Chips if OCR already caught something */}
                {(hasNik || hasName || hasNoKk || memberCount > 0) &&
                  frameState !== 'processing' && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {mode === 'ktp' ? (
                        <>
                          {hasNik && <LiveStatusChip label={`NIK: ${liveOcr?.ktp.nik}`} ok />}
                          {hasName && (
                            <LiveStatusChip label={`Nama: ${liveOcr?.ktp.nama_lengkap}`} ok />
                          )}
                        </>
                      ) : (
                        <>
                          {hasNoKk && (
                            <LiveStatusChip label={`No. KK: ${liveOcr?.kk.no_kk}`} ok />
                          )}
                          {memberCount > 0 && (
                            <LiveStatusChip label={`${memberCount} anggota terbaca`} ok />
                          )}
                        </>
                      )}
                    </div>
                  )}
              </div>
            </div>
          </>
        ) : (
          <div className="mx-4 max-w-sm space-y-3 rounded-3xl bg-zinc-900 p-5 text-center ring-1 ring-white/10">
            <p className="text-sm font-bold text-red-300">{cameraError}</p>
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#CC2331] px-4 py-3 text-xs font-extrabold text-white">
              <Camera className="h-4 w-4" />
              <span>Buka Kamera Bawaan HP</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  stopCamera();
                  onClose();
                  onFallbackFileSelect(file);
                }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {!cameraError && (
        <div className="relative z-20 flex flex-col items-center gap-2 bg-black/80 px-4 py-4">
          <p className="flex items-center gap-1.5 text-center text-[11px] text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            Saat posisi fokus & stabil, frame berubah hijau lalu foto diambil &amp; dibaca Pure OCR otomatis.
          </p>
          <button
            type="button"
            disabled={!cameraReady || frameState === 'green' || frameState === 'processing'}
            onClick={handleManualCapture}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-xs font-extrabold text-[#141416] shadow-md transition active:scale-[0.97] disabled:opacity-50"
          >
            {frameState === 'processing' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4 text-[#CC2331]" />
            )}
            <span>{frameState === 'processing' ? 'Memproses OCR...' : 'Ambil Foto Sekarang'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function LiveStatusChip({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex max-w-[260px] items-center gap-1.5 truncate rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
        ok
          ? 'bg-emerald-500/90 text-white ring-emerald-300'
          : 'bg-black/65 text-zinc-200 ring-white/20'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          ok ? 'bg-white' : 'bg-amber-400 animate-pulse'
        }`}
      />
      <span className="truncate">{label}</span>
    </span>
  );
}
