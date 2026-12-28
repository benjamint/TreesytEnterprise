'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { privacyReady } from '@/lib/privacy';
import type { Booking, Settings } from '@/lib/types';
import { Button, cx } from './ui';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A form over something saved. Shows the latest saved version until it is edited, and `merged()` puts only the
 * edited parts on top of the latest, so saving here can't undo a change made on another device meanwhile.
 */
export function useDraft<T extends object>(saved: T) {
  const [edit, setEdit] = useState<{ base: T; draft: T } | null>(null);
  const dirty = !!edit && !same(edit.base, edit.draft);
  return {
    dirty,
    draft: dirty ? edit.draft : saved,
    change: (p: Partial<T>) => setEdit((e) => (e && !same(e.base, e.draft) ? { base: e.base, draft: { ...e.draft, ...p } } : { base: saved, draft: { ...saved, ...p } })),
    merged: (): T => {
      if (!dirty) return saved;
      const changed = (Object.keys(edit.draft) as (keyof T)[]).filter((k) => !same(edit.draft[k], edit.base[k]));
      return changed.reduce((all, k) => ({ ...all, [k]: edit.draft[k] }), saved);
    },
    reset: () => setEdit(null),
  };
}

/** Asks before a link, or anything marked `data-leaves`, throws away unsaved changes. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const close = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('a[href], [data-leaves]');
      if (!el || e.metaKey || e.ctrlKey || e.shiftKey || (el instanceof HTMLAnchorElement && (el.target === '_blank' || !/^http/.test(el.protocol) || el.getAttribute('href')!.startsWith('#')))) return;
      if (!window.confirm('You have changes that are not saved. Leave without saving them?')) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', close);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', close); document.removeEventListener('click', click, true); };
  }, [dirty]);
}

/** Stays at the bottom of a form and always says whether it is saved. */
export function SaveBar({ label, dirty, problem, onSave, onDiscard, children }: { label: string; dirty: boolean; problem?: string; onSave: () => Promise<unknown>; onDiscard?: () => void; children?: React.ReactNode }) {
  useUnsaved(dirty);
  return (
    <div className="sticky bottom-15 z-20 mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t bg-paper py-3 md:bottom-0 md:py-4">
      <p role="status" className={cx('flex items-center gap-2 text-sm sm:order-1 sm:w-auto', dirty ? 'w-full' : 'order-1', dirty && problem ? 'font-medium text-alert' : dirty ? 'font-semibold' : 'text-soft')}>
        {dirty && !problem && <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-honey" />}{dirty ? problem || 'You have unsaved changes' : 'Everything is saved'}
      </p>
      <Button disabled={!dirty || !!problem} onClick={onSave}>{label}</Button>
      {dirty && onDiscard && <Button variant="ghost" onClick={() => { if (window.confirm('Throw away the changes you made here?')) onDiscard(); }}>Discard</Button>}
      {children}
    </div>
  );
}

/** Emails about an answer wait 20 seconds, so Undo is offered for a little less than that. */
export const UNDO_TIME = 15_000;
let latest: string | number | undefined;
/** Says what happened and what comes next. Only the newest stays, because an older Undo could take back later changes too. */
export function done(message: string, { description, undo, action }: { description?: string; undo?: () => unknown; action?: { label: string; onClick: () => void } } = {}) {
  if (latest !== undefined) toast.dismiss(latest);
  latest = toast.success(message, { description, duration: undo ? UNDO_TIME : description || action ? 8_000 : 4_000, action: undo ? { label: 'Undo', onClick: () => void undo() } : action });
}

/** The number in the form WhatsApp links need, or nothing when the country isn't clear. */
export function whatsAppNumber(phone: string, timeZone: string) {
  const n = phone.replace(/[^+\d]/g, '');
  return n.startsWith('+') ? n.slice(1) : n.startsWith('00') ? n.slice(2) : n.startsWith('06') && timeZone === 'Europe/Budapest' ? `36${n.slice(2)}` : '';
}

/** What is still missing before clients have everything they need. */
export const missingSetup = (s: Settings, anyLive: boolean) => [
  !anyLive && { href: '/studio/styles', title: 'Put a style on your site', text: 'Nobody can book until at least one style is showing.' },
  !s.address.trim() && { href: '/studio/settings#studio', title: 'Add your address', text: 'Clients get it once you confirm. Without it they won’t know where to go.' },
  !s.phone.trim() && !s.whatsapp.trim() && !s.email.trim() && { href: '/studio/settings#studio', title: 'Add a phone, WhatsApp or email', text: 'So clients can reach you with a question.' },
  !privacyReady(s) && { href: '/studio/settings/privacy', title: 'Finish your privacy notice', text: 'EU law asks for your name, a postal address and an email address.' },
].filter((x) => !!x);

export const overlaps = (b: Booking, x: Booking) => x.id !== b.id && x.date === b.date && x.start < b.start + b.minutes && x.start + x.minutes > b.start;
