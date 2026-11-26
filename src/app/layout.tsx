import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Waiting List Gas LPG — Kopdes Merah Putih Desa Pakem',
  description:
    'Aplikasi input dan pembacaan foto KTP & Kartu Keluarga (KK) otomatis ke Google Spreadsheet untuk waiting list pembelian gas LPG di Kopdes Merah Putih Desa Pakem.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#cc2331',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={`${plusJakarta.className} min-h-screen antialiased`}>{children}</body>
    </html>
  );
}
