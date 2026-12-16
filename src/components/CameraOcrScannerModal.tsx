'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Flashlight, Loader2, Sparkles, X } from 'lucide-react';
import { runPureOcrOnInput } from '@/lib/localOcrFallback';
import type { OcrExtractionResponse } from '@/lib/types';

interface CameraOcrScannerModalProps {
  open: boolean;
  mode: 'ktp' | 'kk';
  onClose: () => void;
  onCaptured: (result: { dataUrl: string; ocr: OcrExtractionResponse }) => void;
  onFallbackFileSelect: (file: File | undefined) => void;
}

function mergeOcrBest(
  prev: OcrExtractionResponse | null,
  next: OcrExtractionResponse
): OcrExtractionResponse {
  if (!prev) return next;
  const pick = (a: string, b: string) => (b && b.trim().length >= a.trim().length ? b : a || b);
  return {
    ...next,
    ktp: {
      nik: next.ktp.nik.length === 16 ? next.ktp.nik : prev.ktp.nik || next.ktp.nik,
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
      no_kk: next.kk.no_kk.length === 16 ? next.kk.no_kk : prev.kk.no_kk || next.kk.no_kk,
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

function isOcrCompleteForMode(ocr: OcrExtractionResponse, mode: 'ktp' | 'kk'): boolean {
  if (mode === 'ktp') {
    const hasNik = ocr.ktp.nik.length === 16;
    const hasName = ocr.ktp.nama_lengkap.trim().length >= 3;
    const hasRegion = Boolean(
      ocr.ktp.desa_kelurahan || ocr.ktp.alamat || ocr.ktp.kecamatan || ocr.ktp.tempat_lahir
    );
    return hasNik && hasName && hasRegion;
  }
  return ocr.kk.no_kk.length === 16 && ocr.anggota_keluarga.length >= 1;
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
  const busyScanRef = useRef(false);
  const capturedDoneRef = useRef(false);

  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [liveOcr, setLiveOcr] = useState<OcrExtractionResponse | null>(null);
  const [autoCapturedFlash, setAutoCapturedFlash] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);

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

  const captureFrameCanvas = useCallback((): HTMLCanvasElement | null => {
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
    if (sw <= 10 || sh <= 10) return null;

    const targetMax = mode === 'ktp' ? 1280 : 1550;
    const outScale = sw > targetMax ? targetMax / sw : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * outScale);
    canvas.height = Math.round(sh * outScale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  }, [mode]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    bestOcrRef.current = null;
    busyScanRef.current = false;
    capturedDoneRef.current = false;
    setLiveOcr(null);
    setCameraError('');
    setAutoCapturedFlash(false);
    setManualBusy(false);

    (async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Kamera live tidak tersedia di browser ini. Gunakan tombol Kamera Bawaan di bawah.');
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
        const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(caps?.torch));
        setCameraReady(true);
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
  }, [open, stopCamera]);

  // Continuous Pure OCR scanning loop while camera is live
  useEffect(() => {
    if (!open || !cameraReady) return;

    const timer = window.setInterval(async () => {
      if (busyScanRef.current || capturedDoneRef.current) return;
      const canvas = captureFrameCanvas();
      if (!canvas) return;

      busyScanRef.current = true;
      try {
        const ocr = await runPureOcrOnInput(
          mode === 'ktp' ? canvas : null,
          mode === 'kk' ? canvas : null
        );
        if (capturedDoneRef.current) return;

        const merged = mergeOcrBest(bestOcrRef.current, ocr);
        bestOcrRef.current = merged;
        setLiveOcr(merged);

        if (isOcrCompleteForMode(merged, mode)) {
          capturedDoneRef.current = true;
          setAutoCapturedFlash(true);
          const freshCanvas = captureFrameCanvas() || canvas;
          const dataUrl = freshCanvas.toDataURL('image/jpeg', 0.85);
          window.setTimeout(() => {
            stopCamera();
            onCaptured({ dataUrl, ocr: merged });
          }, 350);
        }
      } catch {
        // ignore transient OCR frame errors
      } finally {
        busyScanRef.current = false;
      }
    }, 1150);

    return () => window.clearInterval(timer);
  }, [open, cameraReady, mode, captureFrameCanvas, stopCamera, onCaptured]);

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

  const handleManualCapture = async () => {
    if (capturedDoneRef.current || manualBusy) return;
    const canvas = captureFrameCanvas();
    if (!canvas) return;

    capturedDoneRef.current = true;
    setManualBusy(true);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    try {
      const ocr = await runPureOcrOnInput(
        mode === 'ktp' ? canvas : null,
        mode === 'kk' ? canvas : null
      );
      const merged = mergeOcrBest(bestOcrRef.current, ocr);
      stopCamera();
      onCaptured({ dataUrl, ocr: merged });
    } catch {
      stopCamera();
      onCaptured({
        dataUrl,
        ocr: bestOcrRef.current || {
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
            message: 'Foto diambil manual — silakan lengkapi/cek field.',
            matched_relation: '',
          },
          notes: 'Foto diambil manual dari frame kamera.',
        },
      });
    }
  };

  if (!open) return null;

  const hasNik = (liveOcr?.ktp.nik.length || 0) === 16;
  const hasName = (liveOcr?.ktp.nama_lengkap.trim().length || 0) >= 3;
  const hasRegion = Boolean(
    liveOcr?.ktp.desa_kelurahan || liveOcr?.ktp.alamat || liveOcr?.ktp.kecamatan
  );
  const hasNoKk = (liveOcr?.kk.no_kk.length || 0) === 16;
  const memberCount = liveOcr?.anggota_keluarga.length || 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Pure OCR Auto-Capture
          </p>
          <h3 className="text-sm font-extrabold">
            {mode === 'ktp' ? 'Arahkan Kamera ke e-KTP' : 'Arahkan Kamera ke Kartu Keluarga'}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {torchSupported && (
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
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted
              className="absolute inset-0 h-full w-full object-cover"
            />

            {/* Framed Target Box */}
            <div className="pointer-events-none relative z-10 flex flex-col items-center">
              <div
                ref={frameRef}
                className={`relative rounded-2xl border-2 transition-all duration-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.62)] ${
                  autoCapturedFlash
                    ? 'border-emerald-400 ring-4 ring-emerald-400/50'
                    : hasNik || hasNoKk
                      ? 'border-amber-300'
                      : 'border-white/90'
                } ${
                  mode === 'ktp'
                    ? 'aspect-[1.586/1] w-[90vw] max-w-[440px]'
                    : 'aspect-[1.414/1] w-[94vw] max-w-[540px]'
                }`}
              >
                {/* Corner markers */}
                <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-xl border-l-4 border-t-4 border-[#CC2331]" />
                <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-xl border-r-4 border-t-4 border-[#CC2331]" />
                <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-xl border-b-4 border-l-4 border-[#CC2331]" />
                <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-xl border-b-4 border-r-4 border-[#CC2331]" />

                {mode === 'ktp' && (
                  <div className="absolute left-[18%] top-[16%] h-[20%] w-[62%] rounded-lg border border-dashed border-amber-300/70 bg-amber-300/5">
                    <span className="absolute -top-4 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                      Area NIK
                    </span>
                  </div>
                )}
              </div>

              {/* Live Detection Status Pills */}
              <div className="mt-4 flex flex-wrap justify-center gap-1.5 px-4">
                {autoCapturedFlash ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-lg">
                    <CheckCircle2 className="h-4 w-4" />
                    Terbaca Lengkap! Mengambil foto otomatis...
                  </span>
                ) : mode === 'ktp' ? (
                  <>
                    <LiveStatusChip
                      label={hasNik ? `NIK: ${liveOcr?.ktp.nik}` : 'Mencari NIK 16 digit...'}
                      ok={hasNik}
                    />
                    <LiveStatusChip
                      label={hasName ? `Nama: ${liveOcr?.ktp.nama_lengkap}` : 'Mencari Nama...'}
                      ok={hasName}
                    />
                    <LiveStatusChip
                      label={
                        hasRegion
                          ? `Wilayah: ${liveOcr?.ktp.desa_kelurahan || liveOcr?.ktp.alamat}`
                          : 'Mencari Alamat/Desa...'
                      }
                      ok={hasRegion}
                    />
                  </>
                ) : (
                  <>
                    <LiveStatusChip
                      label={hasNoKk ? `No. KK: ${liveOcr?.kk.no_kk}` : 'Mencari No. KK 16 digit...'}
                      ok={hasNoKk}
                    />
                    <LiveStatusChip
                      label={memberCount > 0 ? `${memberCount} anggota terbaca` : 'Mencari Anggota KK...'}
                      ok={memberCount > 0}
                    />
                  </>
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
          <p className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Posisikan dokumen pas di dalam kotak — foto otomatis terambil saat semua data terbaca.
          </p>
          <button
            type="button"
            disabled={!cameraReady || manualBusy || autoCapturedFlash}
            onClick={handleManualCapture}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-xs font-extrabold text-[#141416] shadow-md transition active:scale-[0.97] disabled:opacity-50"
          >
            {manualBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4 text-[#CC2331]" />
            )}
            <span>{manualBusy ? 'Memproses...' : 'Ambil Foto Sekarang'}</span>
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
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ok ? 'bg-white' : 'bg-amber-400 animate-pulse'}`} />
      <span className="truncate">{label}</span>
    </span>
  );
}
