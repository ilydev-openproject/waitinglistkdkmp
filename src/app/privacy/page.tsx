import Link from 'next/link';

export const metadata = {
  title: 'Kebijakan Privasi — Kopdes Merah Putih',
  description: 'Kebijakan Privasi Portal Waiting List Gas LPG Kopdes Merah Putih.',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F5F5F7] px-4 py-10 text-[#141416]">
      <div className="mx-auto max-w-2xl rounded-3xl border border-black/[0.06] bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-zinc-100 pb-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#CC2331]">
              Kopdes Merah Putih
            </p>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
              Kebijakan Privasi
            </h1>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-[#F5F5F7] px-3.5 py-2 text-xs font-bold text-[#141416] transition hover:bg-zinc-200"
          >
            Kembali
          </Link>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-zinc-600">
          <p>
            Aplikasi <strong>Portal Waiting List Gas LPG Kopdes Merah Putih</strong> digunakan oleh
            pengurus koperasi desa untuk mencatat antrean warga serta mengarsipkan dokumen
            pendukung ke Google Spreadsheet dan Google Drive milik akun koperasi masing-masing.
          </p>

          <div>
            <h2 className="font-bold text-[#141416]">1. Data yang Diakses melalui Google OAuth</h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>
                <strong>Profil &amp; Email Google</strong> (<code>userinfo.email</code>,{' '}
                <code>userinfo.profile</code>): digunakan untuk mengidentifikasi akun pengurus desa
                yang terhubung.
              </li>
              <li>
                <strong>Google Sheets &amp; Google Drive</strong> (<code>spreadsheets</code>,{' '}
                <code>drive.file</code>): digunakan hanya untuk membuat dan mengelola Spreadsheet
                waiting list serta folder arsip foto KTP/KK milik akun Anda.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-bold text-[#141416]">2. Penyimpanan &amp; Keamanan Data</h2>
            <p className="mt-1">
              Token otorisasi disimpan dalam kondisi terenkripsi untuk menjaga koneksi otomatis
              antara portal desa dan Google Spreadsheet/Drive Anda. Jika fitur pembacaan AI
              digunakan, foto KTP/KK dikirim ke Gemini API yang dikonfigurasi untuk desa tersebut
              agar datanya dapat dibaca. Foto yang diarsipkan di Google Drive tetap mengikuti
              izin akun pemilik Drive; aplikasi tidak membuat file baru dapat diakses publik.
            </p>
          </div>

          <div>
            <h2 className="font-bold text-[#141416]">3. Pencabutan Akses</h2>
            <p className="mt-1">
              Anda dapat mencabut akses aplikasi kapan saja melalui pengaturan keamanan akun Google
              Anda di{' '}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#CC2331] underline"
              >
                myaccount.google.com/permissions
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
