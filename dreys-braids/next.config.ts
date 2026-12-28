import type { NextConfig } from 'next';

const config: NextConfig = {
  // This app lives in a subfolder of another project; keep Next from picking up the parent lockfile.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default config;
