'use client';
import { ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { fromMinutes, fromPrice, nextOpenings } from '@/lib/engine';
import { HAIR, day, duration, money, time } from '@/lib/format';
import { useNow, useReady, useStore } from '@/lib/store';
import type { HairCode, Style } from '@/lib/types';
import { BraidCurtain, StyleImage } from './braid-art';
import { WhatsAppLink } from './site-shell';
import { Button, ButtonLink, Empty, cx } from './ui';

export function StyleCard({ style }: { style: Style }) {
  const currency = useStore((s) => s.settings.currency);
  return (
    <Link href={`/styles/${style.slug}`} className="group block">
      <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-mist">
        <StyleImage style={style} className="size-full transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <h3 className="mt-3 text-lg group-hover:text-wine">{style.name}</h3>
      <p className="mt-1 font-semibold tabular-nums">From {money(fromPrice(style), currency)}</p>
      <p className="mt-0.5 text-sm text-soft">{duration(fromMinutes(style))} and up, {style.hairIncluded ? 'hair included' : 'bring your own hair'}</p>
    </Link>
  );
}

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4';

const HERO_TONES: HairCode[] = ['99J', '1B', '30', '27'];

export function Home() {
  const { settings, styles, categories, availability, bookings } = useStore();
  const ready = useReady();
  const now = useNow();
  const [tone, setTone] = useState<HairCode>('99J');
  const live = styles.filter((s) => s.live);
  const featured = [...live.filter((s) => s.featured), ...live.filter((s) => !s.featured)].slice(0, 8);
  const quickest = live.length ? Math.min(...live.map(fromMinutes)) : 0;
  const openings = ready && live.length ? nextOpenings({ minutes: quickest, availability, bookings, now }, 1) : [];

  return (
    <>
      <section className="relative overflow-hidden bg-blush">
        <div className="wrap grid md:min-h-[36rem] md:grid-cols-[1.05fr_1fr]">
          <div className="order-2 pb-12 pt-6 md:order-1 md:self-center md:py-20 md:pr-8">
            <h1 className="max-w-[11ch] text-[clamp(2.75rem,6.2vw,4.75rem)] font-bold leading-[0.96]">{settings.tagline}</h1>
            <p className="mt-6 max-w-md text-lg text-ink/80">{settings.about}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/styles" size="lg">Browse styles</ButtonLink>
              <ButtonLink href="/book" size="lg" variant="secondary" className="bg-transparent">Book now</ButtonLink>
            </div>
            <p className="mt-6 min-h-6 text-ink/80">{openings[0] && <>Next opening: <strong className="text-ink">{day(openings[0].date)} at {time(openings[0].start)}</strong></>}</p>
          </div>
          <div className="relative order-1 -mx-4 h-64 overflow-hidden md:order-2 md:mx-0 md:h-auto md:overflow-visible">
            <BraidCurtain tone={tone} className="absolute inset-x-0 -top-28 h-96 w-full md:top-0 md:h-full md:overflow-visible" />
            <div className="absolute bottom-5 right-0 hidden gap-1 rounded-full bg-paper p-1.5 md:flex" role="group" aria-label="Preview a hair color">
              {HERO_TONES.map((c) => (
                <button key={c} type="button" aria-label={HAIR[c].name} title={HAIR[c].name} aria-pressed={tone === c} onClick={() => setTone(c)}
                  className={cx('size-9 rounded-full border-4 border-paper', tone === c && 'ring-2 ring-ink')} style={{ background: HAIR[c].base }} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="wrap pt-14 md:pt-20" aria-labelledby="cats">
        <h2 id="cats" className="text-3xl md:text-4xl">What are you getting done?</h2>
        <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => ({ c, list: live.filter((s) => s.categoryId === c.id) })).filter((x) => x.list.length).map(({ c, list }) => (
            <li key={c.id} className="border-t">
              <Link href={`/styles?category=${c.slug}`} className="group flex items-center justify-between gap-4 py-5">
                <span><span className="font-display text-xl font-semibold group-hover:text-wine">{c.name}</span><span className="mt-1 block text-soft">{c.blurb}</span><span className="mt-1 block font-semibold tabular-nums">{list.length} {list.length === 1 ? 'style' : 'styles'}, from {money(Math.min(...list.map(fromPrice)), settings.currency)}</span></span>
                <ArrowRight className="shrink-0 text-wine transition-transform group-hover:translate-x-1" size={20} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap pt-16 md:pt-24" aria-labelledby="feat">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="feat" className="text-3xl md:text-4xl">Styles to start with</h2>
          <Link href="/styles" className="flex min-h-11 items-center font-semibold text-wine underline-offset-4 hover:underline">See all {live.length}</Link>
        </div>
        <div className={GRID}>{featured.map((s) => <StyleCard key={s.id} style={s} />)}</div>
      </section>

      <section className="wrap pt-20 md:pt-28" aria-labelledby="how">
        <div className="grid gap-10 rounded-3xl bg-mist p-6 md:grid-cols-[1fr_1.6fr] md:p-12">
          <h2 id="how" className="text-3xl md:text-4xl">No back-and-forth in the DMs</h2>
          <ol className="space-y-6">
            {[
              ['Build your style', 'Choose size, length, color and extras. The price and time update as you go.'],
              ['Pick a time that fits', 'You only see times with room for your whole appointment.'],
              ['Hold your chair', settings.autoConfirm ? 'Your booking is confirmed right away, and you can move or cancel it online.' : 'Drey reviews your request and confirms it. You can move or cancel it online.'],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-4"><span className="font-display text-2xl font-bold text-wine tabular-nums">{i + 1}</span><div><h3 className="text-xl">{t}</h3><p className="mt-1 text-soft">{b}</p></div></li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

const SORTS = { featured: 'Recommended', price: 'Lowest price', time: 'Quickest' } as const;
type Sort = keyof typeof SORTS;

export function Catalog() {
  const { styles, categories, settings } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get('category') ?? '';
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('featured');
  const [maxHours, setMaxHours] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);

  const live = styles.filter((s) => s.live);
  const active = categories.find((c) => c.slug === category);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = live
    .filter((s) => !active || s.categoryId === active.id)
    .filter((s) => {
      const text = `${s.name} ${s.summary} ${categories.find((c) => c.id === s.categoryId)?.name}`.toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .filter((s) => (!maxHours || fromMinutes(s) <= maxHours * 60) && (!maxPrice || fromPrice(s) <= maxPrice))
    .sort((a, b) => (sort === 'price' ? fromPrice(a) - fromPrice(b) : sort === 'time' ? fromMinutes(a) - fromMinutes(b) : Number(b.featured) - Number(a.featured)));

  const top = Math.max(0, ...live.map(fromPrice));
  // A round step (1, 2 or 5 times a power of ten) that gives about six choices in any currency.
  const rough = Math.max(1, top / 6), mag = 10 ** Math.floor(Math.log10(rough));
  const unit = mag * ([1, 2, 5].find((n) => n * mag >= rough) ?? 10);
  const prices = [1, 2, 3, 4, 5, 6].map((n) => n * unit).filter((p) => p < top);
  const go = (slug: string) => router.replace(slug ? `/styles?category=${slug}` : '/styles', { scroll: false });
  const reset = () => { setQ(''); setMaxHours(0); setMaxPrice(0); go(''); };
  const pill = 'h-11 rounded-full border border-ink/20 bg-paper px-4 font-medium';

  return (
    <div className="wrap pt-8 md:pt-12">
      <h1 className="text-4xl md:text-6xl">{active?.name ?? 'Styles and prices'}</h1>
      <p className="mt-3 max-w-xl text-lg text-soft">{active?.blurb ?? 'Starting prices and times are shown. Open a style to choose size, length and extras.'}</p>

      <div className="no-bar -mx-4 mt-7 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Category">
        {[{ id: '', slug: '', name: 'All' }, ...categories.filter((c) => live.some((s) => s.categoryId === c.id))].map((c) => (
          <button key={c.id} type="button" aria-pressed={(active?.slug ?? '') === c.slug} onClick={() => go(c.slug)}
            className="h-11 shrink-0 rounded-full bg-mist px-5 font-semibold transition-colors hover:bg-blush aria-pressed:bg-ink aria-pressed:text-white">{c.name}</button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 border-b pb-6 md:flex">
        <label className="relative col-span-2 flex-1">
          <span className="sr-only">Search styles</span>
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-soft" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search styles" className={cx(pill, 'w-full pl-11 text-base font-normal')} />
        </label>
        <select aria-label="Longest time" className={pill} value={maxHours} onChange={(e) => setMaxHours(Number(e.target.value))}>
          <option value={0}>Any time</option>{[2, 4, 6].map((h) => <option key={h} value={h}>Up to {h} hours</option>)}
        </select>
        <select aria-label="Highest price" className={pill} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))}>
          <option value={0}>Any price</option>{prices.map((p) => <option key={p} value={p}>Up to {money(p, settings.currency)}</option>)}
        </select>
        <select aria-label="Sort by" className={cx(pill, 'col-span-2')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <p className="my-5 text-soft" role="status">{shown.length} {shown.length === 1 ? 'style' : 'styles'}</p>
      {shown.length ? <div className={GRID}>{shown.map((s) => <StyleCard key={s.id} style={s} />)}</div>
        : <Empty title="No styles match"><p>Try a different word or a wider price or time.</p><Button className="mt-5" variant="secondary" onClick={reset}>Clear filters</Button></Empty>}
      {settings.whatsapp && (
        <section className="mt-16 flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-blush p-6 md:p-10">
          <div><h2 className="text-2xl md:text-3xl">Have a picture of the style you want?</h2><p className="mt-2 max-w-lg text-ink/80">Send it over and we&apos;ll tell you which style, size and length to book.</p></div>
          <WhatsAppLink message="Hi! I have a picture of a style I want. Which one should I book?" className="bg-transparent">Send a photo</WhatsAppLink>
        </section>
      )}
    </div>
  );
}
