'use client';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { fromMinutes, fromPrice } from '@/lib/engine';
import { money } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useStore } from '@/lib/store';
import type { Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { WhatsAppLink } from './site-shell';
import { Button, Empty, cx } from './ui';

export function StyleCard({ style }: { style: Style }) {
  const currency = useStore((s) => s.settings.currency);
  const { t, lang, href, duration } = useI18n();
  return (
    <Link href={href(`/styles/${style.slug}`)} className="group block">
      <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-mist">
        <StyleImage style={style} sizes="(min-width: 1024px) 300px, 50vw" className="size-full transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <h3 className="mt-3 text-lg group-hover:text-wine">{own(style, 'name', lang)}</h3>
      <p className="mt-1 font-semibold tabular-nums">{t.common.from(money(fromPrice(style), currency))}</p>
      <p className="mt-0.5 text-sm text-soft">{t.catalog.andUp(duration(fromMinutes(style)))}, {style.hairIncluded ? t.catalog.hairIn : t.catalog.hairOut}</p>
    </Link>
  );
}

export const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4';

const SORTS = ['featured', 'price', 'time'] as const;
type Sort = (typeof SORTS)[number];
/** Ignores case and accents, so "gyongy" finds "gyöngy". */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function Catalog() { return <CatalogView category={useSearchParams().get('category') ?? ''} />; }

export function CatalogView({ category }: { category: string }) {
  const { t, lang, href } = useI18n();
  const { styles, categories, settings } = useStore();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('featured');
  const [maxHours, setMaxHours] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);

  const live = styles.filter((s) => s.live);
  const active = categories.find((c) => c.slug === category);
  const words = fold(q).split(/\s+/).filter(Boolean);
  const shown = live
    .filter((s) => !active || s.categoryId === active.id)
    .filter((s) => {
      const c = categories.find((x) => x.id === s.categoryId);
      const text = fold([s.name, s.summary, c?.name, s.hu?.name, s.hu?.summary, c?.hu?.name].join(' '));
      return words.every((w) => text.includes(w));
    })
    .filter((s) => (!maxHours || fromMinutes(s) <= maxHours * 60) && (!maxPrice || fromPrice(s) <= maxPrice))
    .sort((a, b) => (sort === 'price' ? fromPrice(a) - fromPrice(b) : sort === 'time' ? fromMinutes(a) - fromMinutes(b) : Number(b.featured) - Number(a.featured)));

  const top = Math.max(0, ...live.map(fromPrice));
  // A round step (1, 2 or 5 times a power of ten) that gives about six choices in any currency.
  const rough = Math.max(1, top / 6), mag = 10 ** Math.floor(Math.log10(rough));
  const unit = mag * ([1, 2, 5].find((n) => n * mag >= rough) ?? 10);
  const prices = [1, 2, 3, 4, 5, 6].map((n) => n * unit).filter((p) => p < top);
  const go = (slug: string) => router.replace(href(slug ? `/styles?category=${slug}` : '/styles'), { scroll: false });
  const reset = () => { setQ(''); setMaxHours(0); setMaxPrice(0); go(''); };
  const pill = 'h-11 rounded-full border border-ink/20 bg-paper px-4 font-medium';

  return (
    <div className="wrap pt-8 md:pt-12">
      <h1 className="page-title">{active ? own(active, 'name', lang) : t.catalog.title}</h1>
      <p className="mt-3 max-w-xl text-lg text-soft">{active ? own(active, 'blurb', lang) : t.catalog.intro}</p>

      <div className="no-bar -mx-4 mt-7 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t.catalog.category}>
        {[{ id: '', slug: '', name: t.catalog.all }, ...categories.filter((c) => live.some((s) => s.categoryId === c.id)).map((c) => ({ ...c, name: own(c, 'name', lang) }))].map((c) => (
          <button key={c.id} type="button" aria-pressed={(active?.slug ?? '') === c.slug} onClick={() => go(c.slug)}
            className="h-11 shrink-0 rounded-full bg-mist px-5 font-semibold transition-colors hover:bg-blush aria-pressed:bg-ink aria-pressed:text-white">{c.name}</button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 border-b pb-6 md:flex">
        <label className="relative col-span-2 flex-1">
          <span className="sr-only">{t.catalog.search}</span>
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-soft" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.catalog.search} className={cx(pill, 'w-full pl-11 text-base font-normal')} />
        </label>
        <select aria-label={t.catalog.maxTime} className={pill} value={maxHours} onChange={(e) => setMaxHours(Number(e.target.value))}>
          <option value={0}>{t.catalog.anyTime}</option>{[2, 4, 6].map((h) => <option key={h} value={h}>{t.catalog.upToHours(h)}</option>)}
        </select>
        <select aria-label={t.catalog.maxPrice} className={pill} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))}>
          <option value={0}>{t.catalog.anyPrice}</option>{prices.map((p) => <option key={p} value={p}>{t.catalog.upTo(money(p, settings.currency))}</option>)}
        </select>
        <select aria-label={t.catalog.sort} className={cx(pill, 'col-span-2')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORTS.map((k) => <option key={k} value={k}>{t.catalog.sorts[k]}</option>)}
        </select>
      </div>

      <p className="my-5 text-soft" role="status">{t.common.styles(shown.length)}</p>
      {shown.length ? <div className={GRID}>{shown.map((s) => <StyleCard key={s.id} style={s} />)}</div>
        : <Empty title={t.catalog.none}><p>{t.catalog.noneText}</p><Button className="mt-5" variant="secondary" onClick={reset}>{t.catalog.clear}</Button></Empty>}
      {settings.whatsapp && (
        <section className="mt-16 flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-blush p-6 md:p-10">
          <div><h2 className="text-2xl md:text-3xl">{t.catalog.photoTitle}</h2><p className="mt-2 max-w-lg text-ink/80">{t.catalog.photoText}</p></div>
          <WhatsAppLink message={t.catalog.photoMessage} className="bg-transparent">{t.catalog.photoCta}</WhatsAppLink>
        </section>
      )}
    </div>
  );
}
