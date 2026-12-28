'use client';
import { Menu, MessageCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { time } from '@/lib/format';
import { localPath, own, stripLang } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useStore } from '@/lib/store';
import { ButtonLink, IconButton, buttonClass, cx } from './ui';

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

/** Stays on the same page and remembers the choice. A plain link, so filters and choices in the address are read at click time. */
function LangSwitch({ className }: { className?: string }) {
  const { lang, t } = useI18n();
  const other = lang === 'hu' ? 'en' : 'hu';
  const path = localPath(other, stripLang(usePathname()));
  return (
    <a href={path} lang={other} hrefLang={other} className={cx('min-h-11 items-center px-2 font-medium underline-offset-8 hover:underline', className)}
      onClick={(e) => {
        document.cookie = `lang=${other}; path=/; max-age=31536000; samesite=lax`;
        e.preventDefault();
        window.location.assign(path + window.location.search);
      }}>{t.nav.switchTo}</a>
  );
}

const onScroll = (cb: () => void) => { addEventListener('scroll', cb, { passive: true }); return () => removeEventListener('scroll', cb); };

export function SiteHeader() {
  const { t, href: to } = useI18n();
  const path = stripLang(usePathname());
  const NAV = [['/styles', t.nav.styles], ['/policies', t.nav.policies], ['/booking', t.nav.booking]] as const;
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  // The home page opens in color right to the top edge, so the bar stays clear until you scroll.
  const clear = useSyncExternalStore(onScroll, () => window.scrollY < 24, () => true) && path === '/' && !open;
  const links = NAV.map(([href, label]) => (
    <Link key={href} href={to(href)} aria-current={path.startsWith(href) ? 'page' : undefined}
      className="flex min-h-11 items-center font-medium underline-offset-8 hover:underline aria-[current=page]:text-wine aria-[current=page]:underline">{label}</Link>
  ));
  return (
    <header className={cx('sticky top-0 z-30 transition-colors duration-300', !clear && 'bg-paper/95 backdrop-blur')}>
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <Link href={to('/')} className="flex min-h-11 items-center"><Wordmark /></Link>
        <nav aria-label={t.nav.main} className="hidden items-center gap-7 md:flex">{links}</nav>
        <div className="flex items-center gap-1">
          <LangSwitch className="mr-2 hidden md:flex" />
          <ButtonLink href={to('/book')} size="sm">{t.nav.book}</ButtonLink>
          <IconButton label={open ? t.nav.close : t.nav.open} aria-expanded={open} className="-mr-2 md:hidden" onClick={() => setOpenOn(open ? null : path)}>{open ? <X /> : <Menu />}</IconButton>
        </div>
      </div>
      {open && <nav aria-label={t.nav.main} className="wrap border-t pb-4 pt-2 text-lg md:hidden">{links}<LangSwitch className="-ml-2 flex" /></nav>}
    </header>
  );
}

export function Hours() {
  const { t } = useI18n();
  const weekly = useStore((s) => s.availability.weekly);
  return (
    <dl className="space-y-1.5">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d} className="flex justify-between gap-6">
          <dt>{t.weekdays[d]}</dt>
          <dd className="text-right tabular-nums opacity-75">{weekly[d].length ? weekly[d].map((w) => `${time(w.start)} – ${time(w.end)}`).join(', ') : t.nav.closed}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SiteFooter() {
  const { t, lang, href: to } = useI18n();
  const s = useStore((x) => x.settings);
  const path = stripLang(usePathname());
  const handle = s.instagram.replace(/^@/, '');
  return (
    <footer className={cx('overflow-hidden bg-ink text-white', path !== '/' && 'mt-24')}>
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div>
          <p className="max-w-xs text-lg text-white/80">{own(s, 'about', lang)}</p>
        </div>
        <div className="flex flex-col items-start [&>a]:flex [&>a]:min-h-10 [&>a]:items-center [&>a]:underline-offset-4 hover:[&>a]:underline">
          <Link href={to('/styles')}>{t.meta.styles}</Link>
          <Link href={to('/policies')}>{t.nav.policies}</Link>
          <Link href={to('/privacy')}>{t.meta.privacy}</Link>
          <Link href={to('/booking')}>{t.booking.find}</Link>
          {s.phone && <a href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a>}
          {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
          {s.whatsapp && <a href={`https://wa.me/${s.whatsapp.replace(/\D/g, '')}`}>WhatsApp</a>}
          {handle && <a href={`https://instagram.com/${encodeURIComponent(handle)}`}>@{handle}</a>}
        </div>
        <div><h2 className="mb-3 text-lg">{t.nav.hours}</h2><Hours /></div>
      </div>
      <div className="wrap pb-6"><Wordmark className="block text-[clamp(3rem,13.2vw,10.75rem)] leading-[0.9] tracking-[-0.055em]" /></div>
      <div className="border-t border-white/15"><div className="wrap flex justify-between gap-4 py-4 text-sm text-white/70"><span>{[s.name, s.area].filter(Boolean).join(', ')}</span><Link href="/studio" className="underline-offset-4 hover:underline">{t.nav.studio}</Link></div></div>
    </footer>
  );
}
