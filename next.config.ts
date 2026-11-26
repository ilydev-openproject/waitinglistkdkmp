import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/*': ['./google-apps-script/Code.gs'],
  },
};

export default nextConfig;
