'use client';
import { Toaster } from 'sonner';

export function Providers({ children }: { children: React.ReactNode }) {
  return <>{children}<Toaster position="top-center" toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 16 } }} /></>;
}
