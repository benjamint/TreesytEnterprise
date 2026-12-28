'use client';
import { CalendarDays, Clock, ExternalLink, Home, Scissors, Search, Settings, Share2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { StudioStore, useStudio } from '@/lib/studio-store';
import { StudioLogin } from './studio-login';
import { Wordmark } from './site-shell';
import { Loading, cx } from './ui';

const NAV = [
  ['/studio', 'Today', Home], ['/studio/bookings', 'Bookings', CalendarDays], ['/studio/styles', 'Styles', Scissors],
  ['/studio/availability', 'Hours', Clock], ['/studio/share', 'Share', Share2], ['/studio/google', 'Google', Search], ['/studio/settings', 'Settings', Settings],
] as const;
/** Seven don't fit on a phone, so there Google is opened from Share. */
const PHONE_NAV = NAV.filter(([href]) => href !== '/studio/google');

export function StudioShell({ children }: { children: React.ReactNode }) {
  return <StudioStore>{(access, done) => (access === 'in' ? <Shell>{children}</Shell> : <StudioLogin access={access} onDone={done} />)}</StudioStore>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const ready = useStudio((s) => s.ready);
  const pending = useStudio((s) => s.bookings.filter((b) => b.status === 'pending').length);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r bg-mist md:block">
        <div className="sticky top-0 flex h-dvh flex-col p-4">
          <Link href="/studio" className="px-3 py-3"><Wordmark /></Link>
          <nav aria-label="Studio" className="mt-4 space-y-1">
            {NAV.map(([href, label, Icon]) => {
              const on = href === '/studio' ? path === href : path.startsWith(href);
              return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cx('flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium', on ? 'bg-ink text-white' : 'hover:bg-blush')}><Icon size={19} />{label}{label === 'Bookings' && ready && pending > 0 && <span className="ml-auto rounded-full bg-honey px-2 text-sm font-bold text-ink">{pending}<span className="sr-only"> requests</span></span>}</Link>;
            })}
          </nav>
          <Link href="/" target="_blank" className="mt-auto flex min-h-11 items-center gap-3 px-3 font-medium text-soft hover:text-ink"><ExternalLink size={18} />View booking site</Link>
        </div>
      </aside>
      <div className="min-w-0 pb-28 md:pb-16">
        <header className="flex h-14 items-center justify-between border-b px-4 md:hidden"><Wordmark /><Link href="/" target="_blank" className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-wine">View site<ExternalLink size={15} /></Link></header>
        <main className="mx-auto max-w-6xl px-4 pt-6 md:px-8 md:pt-10">{ready ? children : <Opening />}</main>
      </div>
      <nav aria-label="Studio" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        {PHONE_NAV.map(([href, label, Icon]) => {
          const on = href === '/studio' ? path === href : path.startsWith(href) || (label === 'Share' && path.startsWith('/studio/google'));
          return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cx('relative flex min-h-15 flex-col items-center justify-center gap-1 text-[11px] font-semibold', on ? 'text-wine' : 'text-soft')}><Icon size={20} />{label}{label === 'Bookings' && ready && pending > 0 && <span className="absolute left-1/2 top-2 ml-2 size-2.5 rounded-full bg-honey ring-2 ring-paper" />}</Link>;
        })}
      </nav>
    </div>
  );
}

/** If the studio takes long to open, say why instead of loading forever. */
function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8_000); return () => clearTimeout(t); }, []);
  return slow ? <p role="status" className="py-16 text-soft">Still trying to open your studio. Check your internet connection; this page keeps trying by itself.</p> : <Loading />;
}

export function PageTitle({ title, intro, children }: { title: string; intro?: React.ReactNode; children?: React.ReactNode }) {
  return <div className="mb-6"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl md:text-4xl">{title}</h1>{children}</div>{intro && <p className="mt-2 max-w-2xl text-soft">{intro}</p>}</div>;
}
