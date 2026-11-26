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
  };
}
