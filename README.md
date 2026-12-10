# Aplikasi Input Waiting List Gas LPG — Kopdes Merah Putih Desa Pakem

Aplikasi web mobile-first (**Next.js + TypeScript + Tailwind CSS**) untuk membantu tim manager KDKMP menginput data warga dari foto **e-KTP** dan **Kartu Keluarga (KK)** langsung ke **Google Spreadsheet** dari HP masing-masing (siap deploy ke Vercel).

## Fitur Utama
- **Scan Foto KTP & KK Otomatis (Gemini Vision AI)**: Menguraikan seluruh field KTP (NIK 16 digit, Nama, TTL, Alamat, RT/RW, Dusun, Desa, Kecamatan, Kabupaten, Provinsi, Pekerjaan, dll.) sekaligus No. KK, Kepala Keluarga, dan seluruh **tabel Anggota Keluarga KK**.
- **Pencocokan Silang KTP vs KK & Anti-Duplikat**: Mengecek apakah NIK di KTP tercantum dalam KK tersebut serta memberi peringatan jika NIK / No. KK sudah pernah didaftarkan manager lain.
- **Kompresi & Putar Foto di HP**: Foto kamera HP otomatis dikompresi ke ~200 KB agar cepat diunggah lewat sinyal seluler desa, dengan tombol Putar 90° dan opsi Kamera HP / Galeri WhatsApp.
- **OCR Lokal Cadangan**: Jika kuota AI sedang padat atau belum ada API Key, tersedia tombol cadangan OCR langsung di browser.
- **Database Google Spreadsheet Anti-Tabrakan (`LockService`)**:
  - Otomatis membentuk 2 tab rapi: **`Waiting_List`** & **`Anggota_KK`**.
  - Memformat NIK, No. KK, RT/RW, dan No. HP sebagai teks murni sehingga angka 16 digit tidak rusak menjadi notasi ilmiah (`3.509E+15`).
  - Mendukung input bersamaan dari banyak HP manager tanpa saling menimpa.
  - Opsional arsip foto KTP/KK ke Google Drive jika `DRIVE_FOLDER_ID` diisi.
- **Mudah Dikunci Setelah Selesai**: Cukup set `APP_LOCKED=true` di Vercel (atau pause/hapus project Vercel) setelah Google Spreadsheet diserahkan.

---

## Panduan Cepat Setup & Deploy

### 1. Siapkan Google Spreadsheet (`Code.gs`)
1. Buat **Google Spreadsheet** baru.
2. Klik **Ekstensi (Extensions) → Apps Script**.
3. Hapus kode bawaan, salin seluruh isi [`google-apps-script/Code.gs`](google-apps-script/Code.gs) lalu tempel.
4. *(Opsional)* Isi `DRIVE_FOLDER_ID` jika foto KTP/KK ingin diarsipkan ke folder Google Drive; biarkan kosong `''` jika hanya butuh data teks di Spreadsheet.
5. Buat token acak yang kuat, lalu isi `SECRET_TOKEN` di Apps Script dan `GAS_SECRET_TOKEN` pada environment aplikasi dengan nilai yang sama.
6. Klik **Terapkan (Deploy) → Deployment baru → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
7. Salin URL Web App (`https://script.google.com/macros/s/.../exec`).

**Keamanan:** template Apps Script sekarang menolak request jika `SECRET_TOKEN` belum diisi dan menyimpan foto tanpa izin publik. Setelah mengganti kode, terbitkan versi deployment Apps Script yang baru dan rotasi token di Apps Script serta environment aplikasi. Foto yang diunggah oleh versi lama mungkin masih memiliki akses "siapa saja dengan link"; perubahan kode tidak mengubah izin file lama, jadi pemilik Drive perlu meninjau dan mencabut izin tersebut secara manual.

### 2. Menjalankan di Lokal (Testing)
Salin `.env.example` menjadi `.env.local`, isi nilai `GEMINI_API_KEY`, `GAS_WEBAPP_URL`, dan `GAS_SECRET_TOKEN`:

```bash
cp .env.example .env.local
npm run dev
```

Buka `http://localhost:3000`.

### 3. Deploy ke Vercel (Untuk Dipakai Manager Lewat HP Masing-masing)
1. Push folder ini ke GitHub (atau jalankan `npx vercel` dari terminal).
2. Di **Vercel Project Settings → Environment Variables**, masukkan:
   - `GEMINI_API_KEY` (dari https://aistudio.google.com/apikey)
   - `GEMINI_MODEL` (`gemini-3-flash-preview`)
   - `GAS_WEBAPP_URL` (URL `/exec` dari langkah 1)
   - `GAS_SECRET_TOKEN` (buat token acak yang kuat; nilainya harus sama dengan `SECRET_TOKEN` di `Code.gs`)
   - `APP_LOCKED` (`false`)
   - `NEXT_PUBLIC_DEFAULT_DESA` (`PAKEM`)
3. Deploy dan bagikan URL `https://...vercel.app` ke grup manager KDKMP!

### 4. Mengunci Aplikasi Setelah Selesai
Setelah Spreadsheet diserahkan:
- Ubah `APP_LOCKED=true` di Environment Variables Vercel lalu Redeploy, **atau**
- Hapus/Pause project di Vercel dan cabut deployment Web App di Apps Script Spreadsheet.
