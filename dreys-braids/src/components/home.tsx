'use client';
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { fromMinutes, fromPrice, nextOpenings } from '@/lib/engine';
import { money, time } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useNow, useReady, useStore } from '@/lib/store';
import { StyleImage } from './braid-art';
import { GRID, StyleCard } from './catalog';
import { Lookbook } from './lookbook';
import { ButtonLink } from './ui';

const BIG = 'text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-[0.96] tracking-[-0.035em]';

export function Home() {
  const { t, lang, href, day, duration } = useI18n();
  const { settings, styles, categories, availability, taken } = useStore();
  const ready = useReady();
  const now = useNow();
  const [limit, setLimit] = useState(3);
  const live = styles.filter((s) => s.live);
  const looks = [...live.filter((s) => s.featured), ...live.filter((s) => !s.featured)].slice(0, 8);
  const quickest = live.length ? Math.min(...live.map(fromMinutes)) : 0;
  const openings = ready && live.length ? nextOpenings({ minutes: quickest, availability, bookings: taken, now }, 3) : [];
  // Styles that fit the time a client has, the ones that use it best first.
  const fits = (h: number) => live.filter((s) => !h || fromMinutes(s) <= h * 60).sort((a, b) => fromMinutes(b) - fromMinutes(a));
  const limits = [2, 3, 4, 0].filter((h) => fits(h).length);
  const active = limits.includes(limit) ? limit : 0;

  const intro = (
    <>
      <h1 className="rise text-[clamp(2.6rem,11.5vw,4.5rem)] font-bold leading-[0.96] tracking-[-0.04em] lg:text-[clamp(3rem,5vw,4.75rem)]">{own(settings, 'tagline', lang).split(/(?<=[.!?])\s+/).map((line) => <span key={line} className="block">{line} </span>)}</h1>
      <p className="rise mt-6 hidden max-w-sm text-lg text-ink/80 lg:block" style={{ animationDelay: '90ms' }}>{own(settings, 'about', lang)}</p>
    </>
  );

  return (
    <>
      {looks.length ? <Lookbook key={looks.map((s) => s.id).join()} styles={looks}>{intro}</Lookbook>
        : <section className="-mt-16 bg-blush pb-20 pt-32"><div className="wrap">{intro}</div></section>}

      {live.length > 0 && (
        <section className="wrap pt-20 md:pt-32" aria-labelledby="cats">
          <h2 id="cats" className="sr-only">{t.home.categories}</h2>
          <ul className="border-b">
            {categories.map((c) => ({ c, list: live.filter((s) => s.categoryId === c.id) })).filter((x) => x.list.length).map(({ c, list }) => (
              <li key={c.id} className="reveal border-t">
                <Link href={href(`/styles?category=${c.slug}`)} className="group grid grid-cols-[1fr_auto] items-center gap-x-5 py-4 md:grid-cols-[1.25fr_1fr_auto] md:gap-x-10 md:py-5">
                  <span className="font-display text-[clamp(1.9rem,5.6vw,4.25rem)] font-bold leading-none tracking-[-0.035em] transition-[color,translate] duration-300 group-hover:translate-x-2 group-hover:text-wine">{own(c, 'name', lang)}</span>
                  <span className="mt-2 text-soft md:mt-0 max-md:col-start-1"><span className="max-md:hidden">{own(c, 'blurb', lang)}</span><span className="block font-semibold tabular-nums text-ink md:mt-1">{t.home.count(list.length, money(Math.min(...list.map(fromPrice)), settings.currency))}</span></span>
                  <span className="h-24 w-20 overflow-hidden rounded-2xl bg-mist max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 md:h-28 md:w-36"><StyleImage style={list[0]} sizes="144px" className="size-full object-[50%_25%] transition-transform duration-500 group-hover:scale-110" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {live.length > 0 && (
        <section className="wrap pt-24 md:pt-36" aria-labelledby="fit">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
            <div><h2 id="fit" className={BIG}>{t.home.fit}</h2><p className="mt-4 text-lg text-soft">{t.home.fitText}</p></div>
            <div className="no-bar -mx-4 flex max-w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 py-1" role="group" aria-label={t.home.fit}>
              {limits.map((h) => (
                <button key={h} type="button" aria-pressed={active === h} onClick={() => setLimit(h)}
                  className="h-12 shrink-0 rounded-full border border-ink/20 px-5 font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{h ? duration(h * 60) : t.home.allDay}</button>
              ))}
            </div>
          </div>
          <div className={`${GRID} mt-10`}>{fits(active).slice(0, 4).map((s) => <div key={s.id} className="rise"><StyleCard style={s} /></div>)}</div>
          <Link href={href('/styles')} className="group mt-10 inline-flex min-h-11 items-center gap-2 text-lg font-semibold text-wine underline-offset-4 hover:underline">{t.home.all(live.length)}<ArrowRight size={19} className="transition-transform group-hover:translate-x-1" /></Link>
        </section>
      )}

      <section className="mt-24 bg-wine-deep text-white md:mt-36" aria-labelledby="how">
        <div className="grid lg:grid-cols-2">
          <div className="relative h-[70vw] overflow-hidden lg:h-auto lg:min-h-[46rem]"><Image src="/photos/home-how.jpg" alt={t.home.howAlt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="drift object-cover" /></div>
          <div className="px-[clamp(1rem,4vw,2.5rem)] py-16 lg:max-w-[38rem] lg:self-center lg:pl-20 lg:py-24">
            <h2 id="how" className={BIG}>{t.home.how}</h2>
            <ol className="mt-10 divide-y divide-white/20 border-y border-white/20">
              {t.home.steps(settings.autoConfirm).map(([title, b], i) => (
                <li key={title} className="reveal flex gap-6 py-6"><span className="font-display text-2xl font-bold tabular-nums text-honey">{i + 1}</span><div><h3 className="text-2xl">{title}</h3><p className="mt-1.5 text-white/80">{b}</p></div></li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="bg-[#e6d3cc]" aria-labelledby="open">
        <div className="wrap grid lg:grid-cols-2">
          <div className="py-16 lg:self-center lg:py-28 lg:pr-12">
            <h2 id="open" className={BIG}>{t.home.closing}</h2>
            {openings.length > 0 && (
              <>
                <ul className="mt-9 max-w-md divide-y divide-ink/20 border-y border-ink/20">
                  {openings.map((o) => <li key={o.date} className="flex justify-between gap-4 py-4 font-display text-2xl font-semibold tabular-nums"><span>{day(o.date)}</span><span>{time(o.start)}</span></li>)}
                </ul>
                <p className="mt-4 max-w-md text-ink/80">{t.home.openingsNote}</p>
              </>
            )}
            <ButtonLink href={href('/book')} size="lg" className="mt-8">{t.home.book}</ButtonLink>
          </div>
          <div className="relative -mx-4 h-[110vw] max-h-[44rem] lg:mx-0 lg:h-auto lg:max-h-none lg:min-h-[44rem]">
            <div className="absolute inset-0 overflow-hidden lg:-right-[calc((100vw-min(100vw,76rem))/2+clamp(1rem,4vw,2.5rem))]">
              <Image src="/photos/home-hero.jpg" alt={t.home.heroAlt} fill sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover object-[50%_70%]" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
