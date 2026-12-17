/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Libraries change rarely, so they get their own files that browsers keep cached between releases;
        // the app code (which changes with every release) stays small.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          ui: ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu', '@radix-ui/react-tooltip', '@radix-ui/react-tabs', '@radix-ui/react-popover', 'cmdk', 'sonner', 'framer-motion'],
          vendor: ['clsx', 'i18next', 'react-i18next', 'date-fns', 'date-fns-tz', 'libphonenumber-js', '@tanstack/react-table', 'tailwind-merge', 'zustand', 'lucide-react'],
          'i18n-en': ['./src/i18n/en.json'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/test/setup.ts'],
  },
});
