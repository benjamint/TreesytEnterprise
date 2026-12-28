'use client';
import { Toaster } from 'sonner';
import { useStoreSync } from '@/lib/store';

export function Providers({ children }: { children: React.ReactNode }) {
  useStoreSync();
  return <>{children}<Toaster position="top-center" toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 16 } }} /></>;
}
