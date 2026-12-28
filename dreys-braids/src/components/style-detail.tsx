'use client';
import { ChevronLeft, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { depositFor, nextOpenings } from '@/lib/engine';
import { day, duration, money, time } from '@/lib/format';
import { useNow, useReady, useStore } from '@/lib/store';
import type { Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { StyleCard } from './catalog';
import { WhatsAppLink } from './site-shell';
import { StyleOptions, defaultSelection, toQuery, useQuote } from './style-options';
import { ButtonLink, Empty, IconButton, Loading, cx } from './ui';

export async function shareLink(title: string, url: string) {
  try {
    if (navigator.share) await navigator.share({ title, url });
    else { await navigator.clipboard.writeText(url); toast.success('Link copied'); }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast.error('Could not copy the link. Copy it from the address bar.');
  }
}

export function StyleDetail({ slug }: { slug: string }) {
  const style = useStore((s) => s.styles.find((x) => x.slug === slug && x.live));
  const ready = useReady();
  if (!style) return ready ? <div className="wrap pt-12"><Empty title="This style isn't available"><p>It may have been renamed or taken off the menu.</p><ButtonLink href="/styles" className="mt-5">Browse styles</ButtonLink></Empty></div> : <Loading />;
  return <Detail key={style.id} style={style} />;
}

function Detail({ style }: { style: Style }) {
  const { settings, categories, styles, availability, bookings } = useStore();
  const ready = useReady();
  const now = useNow();
  const [sel, setSel] = useState(() => defaultSelection(style));
  const [photo, setPhoto] = useState(0);
  const q = useQuote(style, sel);
  const deposit = depositFor(q.price, settings);
  const category = categories.find((c) => c.id === style.categoryId);
  const openings = ready ? nextOpenings({ minutes: q.minutes, availability, bookings, now }, 3) : [];
  const more = styles.filter((s) => s.live && s.id !== style.id).sort((a, b) => Number(b.categoryId === style.categoryId) - Number(a.categoryId === style.categoryId)).slice(0, 4);
  const href = `/book?${toQuery(style, sel)}`;

  return (
    <div className="wrap pt-4 md:pt-8">
      <div className="flex items-center justify-between">
        <Link href={category ? `/styles?category=${category.slug}` : '/styles'} className="flex min-h-11 items-center gap-1 font-medium text-soft hover:text-ink"><ChevronLeft size={18} />{category?.name ?? 'Styles'}</Link>
        <IconButton label="Share this style" onClick={() => shareLink(style.name, window.location.href)}><Share2 size={19} /></IconButton>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-14">
        <div className="md:sticky md:top-20 md:self-start">
          <div className="aspect-square overflow-hidden rounded-3xl bg-mist md:aspect-[4/5] md:max-h-[calc(100dvh-7rem)] md:w-full"><StyleImage style={style} photo={photo} tone={sel.color} className="size-full" /></div>
          {style.photos.length > 1 && (
            <div className="no-bar mt-3 flex gap-2 overflow-x-auto p-1">
              {style.photos.map((p, i) => <button key={i} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={photo === i} onClick={() => setPhoto(i)} className={cx('size-18 shrink-0 overflow-hidden rounded-xl', photo === i && 'ring-2 ring-wine')}><img src={p} alt="" className="size-full object-cover" /></button>)}
            </div>
          )}
        </div>
        <div>
          <h1 className="text-4xl md:text-5xl">{style.name}</h1>
          <p className="mt-3 text-lg text-soft">{style.description || style.summary}</p>
          <p className="mt-3 font-semibold">{style.hairIncluded ? 'Braiding hair is included in the price.' : 'Please bring your own braiding hair.'}{!style.hairIncluded && style.hairNote && <span className="font-normal text-soft"> You&apos;ll need {style.hairNote}.</span>}</p>
          <div className="mt-8"><StyleOptions style={style} sel={sel} onChange={setSel} /></div>

          <div className="mt-8 rounded-3xl bg-mist p-5 sm:p-6">
            <div className="flex items-end justify-between gap-4">
              <div><p className="font-display text-4xl font-bold tabular-nums">{money(q.price, settings.currency)}</p><p className="mt-1 text-soft">About {duration(q.minutes)}{deposit > 0 && `, ${money(deposit, settings.currency)} deposit`}</p></div>
              <ButtonLink href={href} size="lg" className="max-md:hidden">Choose a time</ButtonLink>
            </div>
            {openings.length > 0 && (
              <div className="mt-5 border-t border-ink/10 pt-4">
                <p className="mb-2 text-sm font-semibold">Next openings for this length of appointment</p>
                <div className="flex flex-wrap gap-2">{openings.map((o) => <ButtonLink key={o.date} size="sm" variant="secondary" href={`${href}&date=${o.date}&time=${o.start}`}>{day(o.date)}, {time(o.start)}</ButtonLink>)}</div>
              </div>
            )}
            {ready && !openings.length && <p className="mt-4 border-t border-ink/10 pt-4 text-soft">Nothing open for an appointment this long right now. A shorter length or fewer extras may fit.</p>}
          </div>

          <WhatsAppLink className="mt-4 w-full" message={`Hi! I have a question about ${style.name}.`}>Ask about this style</WhatsAppLink>
          <div className="mt-6 divide-y border-y">
            {([['How to come prepared', style.prep], ...settings.policies.slice(0, 2).map((p) => [p.title, p.body])] as [string, string][]).filter(([, b]) => b).map(([t, b]) => (
              <details key={t} className="group"><summary className="flex min-h-14 items-center justify-between font-semibold">{t}<span aria-hidden className="text-xl text-wine transition-transform group-open:rotate-45">+</span></summary><p className="pb-5 text-soft">{b}</p></details>
            ))}
          </div>
        </div>
      </div>

      {more.length > 0 && <section className="pt-20"><h2 className="mb-6 text-3xl">You might also like</h2><div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">{more.map((s) => <StyleCard key={s.id} style={s} />)}</div></section>}

      <div className="sticky bottom-0 z-20 -mx-4 mt-10 flex items-center justify-between gap-4 border-t bg-paper px-4 py-3 md:hidden">
        <p><span className="block text-xl font-bold tabular-nums">{money(q.price, settings.currency)}</span><span className="text-sm text-soft">{duration(q.minutes)}</span></p>
        <ButtonLink href={href}>Choose a time</ButtonLink>
      </div>
    </div>
  );
}
