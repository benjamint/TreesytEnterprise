'use client';
import { Menu, MessageCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { WEEKDAYS, time } from '@/lib/format';
import { useStore } from '@/lib/store';
import { ButtonLink, IconButton, buttonClass, cx } from './ui';

const NAV = [['/styles', 'Styles'], ['/policies', 'Policies'], ['/booking', 'My booking']] as const;

export function Wordmark({ className }: { className?: string }) {
  const name = useStore((s) => s.settings.name);
  return <span className={cx('font-display text-xl font-bold tracking-tight', className)}>{name}</span>;
}

/** Opens a WhatsApp chat with the message filled in. Renders nothing until a number is set in Settings. */
export function WhatsAppLink({ message, children, className }: { message: string; children: React.ReactNode; className?: string }) {
  const digits = useStore((s) => s.settings.whatsapp).replace(/\D/g, '');
  if (!digits) return null;
  return <a href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={buttonClass({ variant: 'secondary' }, className)}><MessageCircle size={18} />{children}</a>;
}

export function SiteHeader() {
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const links = NAV.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path.startsWith(href) ? 'page' : undefined}
      className="flex min-h-11 items-center font-medium underline-offset-8 hover:underline aria-[current=page]:text-wine aria-[current=page]:underline">{label}</Link>
  ));
  return (
    <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur">
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <Link href="/" className="flex min-h-11 items-center"><Wordmark /></Link>
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">{links}</nav>
        <div className="flex items-center gap-1">
          <ButtonLink href="/book" size="sm">Book</ButtonLink>
          <IconButton label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="-mr-2 md:hidden" onClick={() => setOpenOn(open ? null : path)}>{open ? <X /> : <Menu />}</IconButton>
        </div>
      </div>
      {open && <nav aria-label="Main" className="wrap border-t pb-4 pt-2 text-lg md:hidden">{links}</nav>}
    </header>
  );
}

export function Hours() {
  const weekly = useStore((s) => s.availability.weekly);
  return (
    <dl className="space-y-1.5">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d} className="flex justify-between gap-6">
          <dt>{WEEKDAYS[d]}</dt>
          <dd className="text-right tabular-nums opacity-75">{weekly[d].length ? weekly[d].map((w) => `${time(w.start)} – ${time(w.end)}`).join(', ') : 'Closed'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SiteFooter() {
  const s = useStore((x) => x.settings);
  const handle = s.instagram.replace(/^@/, '');
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div>
          <Wordmark className="text-3xl" />
          <p className="mt-3 max-w-xs text-white/75">{s.about}</p>
        </div>
        <div className="flex flex-col items-start [&>a]:flex [&>a]:min-h-10 [&>a]:items-center [&>a]:underline-offset-4 hover:[&>a]:underline">
          <Link href="/styles">Styles and prices</Link>
          <Link href="/policies">Policies</Link>
          <Link href="/booking">Find my booking</Link>
          {s.phone && <a href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a>}
          {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
          {s.whatsapp && <a href={`https://wa.me/${s.whatsapp.replace(/\D/g, '')}`}>WhatsApp</a>}
          {handle && <a href={`https://instagram.com/${encodeURIComponent(handle)}`}>@{handle}</a>}
        </div>
        <div><h2 className="mb-3 text-lg">Hours</h2><Hours /></div>
      </div>
      <div className="border-t border-white/15"><div className="wrap flex justify-between gap-4 py-4 text-sm text-white/70"><span>{[s.name, s.area].filter(Boolean).join(', ')}</span><Link href="/studio" className="underline-offset-4 hover:underline">Studio</Link></div></div>
    </footer>
  );
}
