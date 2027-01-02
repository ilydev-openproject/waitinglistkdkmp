import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function config(phase: string): NextConfig {
  return {
    reactStrictMode: true,
    // Pisahkan folder cache dev dan build agar `next build` tidak merusak `next dev` yang sedang berjalan
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    outputFileTracingIncludes: {
      '/*': ['./google-apps-script/Code.gs'],
    },
    webpack: (config) => {
      // OpenCV.js (dipakai PP-OCR di browser) memuat kode Node opsional yang tidak dipakai di browser.
      config.resolve.fallback = {
        ...(config.resolve.fallback || {}),
        fs: false,
        path: false,
        crypto: false,
        os: false,
      };
      return config;
    },
  };
}
