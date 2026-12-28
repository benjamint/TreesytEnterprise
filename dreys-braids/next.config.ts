import type { NextConfig } from 'next';

const config: NextConfig = {
  // This app lives in a subfolder of another project; keep Next from picking up the parent lockfile.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
  images: { remotePatterns: [new URL('/storage/v1/object/public/styles/**', process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://nhavjanihlojmdhtgasr.supabase.co')] },
};

export default config;
