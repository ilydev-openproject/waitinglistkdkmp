'use client';

import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { PublicSelfRegister, type PublicVillageInfo } from './PublicSelfRegister';

/** Waktu pendaftaran dibuka: Minggu, 3 Januari 2027 pukul 08.00 WIB. */
const OPEN_AT = new Date('2027-01-03T08:00:00+07:00').getTime();

export function RegistrationGate({ village }: { village: PublicVillageInfo }) {
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () => setOpen(Date.now() >= OPEN_AT);
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, []);

  if (open === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5F2]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#B91C28]/30 border-t-[#B91C28]" />
      </div>
    );
  }

  if (open) {
    return <PublicSelfRegister village={village} />;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F5F2] px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-black/[0.06] bg-white p-7 text-center shadow-xl shadow-black/[0.06]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B91C28]/10 text-[#B91C28]">
          <CalendarClock className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-extrabold text-neutral-900">Pendaftaran Belum Dibuka</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          Pendaftaran mandiri warga <span className="font-bold text-neutral-900">{village.kopdes_name}</span>{' '}
          akan dibuka besok, <span className="font-bold text-neutral-900">Minggu, 3 Januari 2027 pukul 08.00 WIB</span>.
          Silakan kembali lagi pada waktu tersebut.
        </p>
        <p className="mt-4 text-xs text-neutral-400">
          Halaman ini akan terbuka otomatis saat waktunya tiba.
        </p>
      </section>
    </main>
  );
}
