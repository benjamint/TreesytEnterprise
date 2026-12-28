import type { Metadata } from 'next';
import { StudioShell } from '@/components/studio-shell';
export const metadata: Metadata = { title: 'Studio', robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return <StudioShell>{children}</StudioShell>; }
