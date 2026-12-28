import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'next-env.d.ts'] },
  ...nextVitals,
  ...nextTs,
  // Photos are data URLs until Supabase Storage is connected, so next/image adds nothing yet.
  { rules: { '@next/next/no-img-element': 'off' } },
];
export default config;
