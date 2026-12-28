'use client';
import { useLayoutEffect, useRef } from 'react';
import { Toaster, useSonner } from 'sonner';

/** An open dialog covers everything on the page, so messages are lifted above it each time one arrives. */
export function Providers({ children }: { children: React.ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);
  const { toasts } = useSonner();
  const newest = toasts[0]?.id;
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (newest !== undefined) el.showPopover();
  }, [newest]);
  return <>{children}<div ref={layer} popover="manual" className="size-0 overflow-visible border-0 bg-transparent p-0"><Toaster position="top-center" toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 16 }, classNames: { description: '!text-soft', actionButton: '!min-h-9 !rounded-full !px-3.5' } }} /></div></>;
}
