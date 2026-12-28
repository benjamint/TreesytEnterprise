import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/providers';
import { seedSettings } from '@/lib/seed';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')),
  title: { default: `${seedSettings.name}: styles, prices and booking`, template: `%s | ${seedSettings.name}` },
  description: 'Browse braiding styles, see the full price and time, and book your appointment online.',
  openGraph: { siteName: seedSettings.name, type: 'website' },
};
export const viewport: Viewport = { themeColor: '#7d1a3b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Providers>{children}</Providers></body></html>;
}
