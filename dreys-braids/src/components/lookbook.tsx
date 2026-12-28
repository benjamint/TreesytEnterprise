'use client';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { fromMinutes, fromPrice } from '@/lib/engine';
import { money } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { SAMPLE_PHOTOS } from '@/lib/seed';
import { useStore } from '@/lib/store';
import type { Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { ButtonLink, IconButton } from './ui';

/**
 * A line of styles that recedes into the distance. One number, `p`, is the position along the line;
 * each card's depth is its distance from `p`, and depth picks a stop from these tables.
 * Stops run from -1 (walking out past the viewer) to 4 (arriving at the back).
 */
const STOPS = {
  x: [50, 66, 82, 93, 101, 107], mx: [-30, 37, 68, 87, 101, 112], // center, in % of the stage: desktop, phone
  y: [96, 94, 89, 85, 82, 80], // feet, in % of the stage
  s: [1.08, 1, 0.76, 0.58, 0.45, 0.35], // size
  haze: [0, 0, 0.3, 0.52, 0.7, 0.82], // how much of the background color covers the card
};
const mod = (a: number, n: number) => ((a % n) + n) % n;

function place(i: number, n: number, p: number): CSSProperties {
  let d = mod(i - p, n);
  if (d > n - 1) d -= n;
  const k = Math.min(5, Math.max(0, d + 1)), a = Math.floor(k), b = Math.min(5, a + 1);
  const at = (t: number[]) => (t[a] + (t[b] - t[a]) * (k - a)).toFixed(3);
  const last = Math.min(4, n - 1);
  const opacity = d < 0 ? 1 + d : n > 2 ? Math.min(1, Math.max(0, (last - d) * 2)) : 1;
  return {
    '--x': at(STOPS.x), '--mx': at(STOPS.mx), '--y': at(STOPS.y), '--s': at(STOPS.s), '--haze': at(STOPS.haze),
    opacity: opacity.toFixed(3), visibility: opacity <= 0 ? 'hidden' : 'visible', zIndex: 50 - Math.round(d * 10),
    pointerEvents: d < -0.01 ? 'none' : 'auto', // a card on its way out must not catch clicks meant for the one behind it
  } as CSSProperties;
}

/** A pale version of a photo's own backdrop, light enough for dark text whatever the photo. */
function backdrop(img: HTMLImageElement) {
  try {
    const c = document.createElement('canvas');
    c.width = 12; c.height = 15;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 12, 15);
    const px = g.getImageData(0, 0, 12, 3).data;
    let r = 0, gr = 0, b = 0, count = 0;
    // Skip dark pixels: along the top edge those are hair, not backdrop.
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 270) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; count++; }
    if (!count) return null;
    [r, gr, b] = [r, gr, b].map((v) => v / count / 255);
    const max = Math.max(r, gr, b), min = Math.min(r, gr, b), c1 = max - min, l = (max + min) / 2;
    const h = !c1 ? 0 : max === r ? mod((gr - b) / c1, 6) : max === gr ? (b - r) / c1 + 2 : (r - gr) / c1 + 4;
    const s = c1 / (1 - Math.abs(2 * l - 1) || 1);
    return `hsl(${Math.round(h * 60)} ${Math.round(Math.min(0.75, Math.max(0.32, s * 1.5)) * 100)}% 86%)`;
  } catch { return null; }
}

export function Lookbook({ styles, children }: { styles: Style[]; children: ReactNode }) {
  const { t, lang, href, duration } = useI18n();
  const currency = useStore((s) => s.settings.currency);
  const n = styles.length;
  const [look, setLook] = useState(0);
  const [tints, setTints] = useState<Record<string, string>>({});
  const cards = useRef<(HTMLElement | null)[]>([]);
  const m = useRef({ p: 0, target: 0, frame: 0, last: 0, moved: 0 });

  const run = useCallback(() => {
    const s = m.current;
    if (s.frame) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    s.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - s.last);
      s.last = now;
      s.p = calm || Math.abs(s.target - s.p) < 0.002 ? s.target : s.p + (s.target - s.p) * (1 - Math.exp(-dt * 0.0075));
      cards.current.forEach((el, i) => {
        if (!el) return;
        for (const [k, v] of Object.entries(place(i, n, s.p))) if (k.startsWith('--')) el.style.setProperty(k, v); else el.style[k as 'opacity'] = String(v);
      });
      s.frame = s.p === s.target ? 0 : requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  }, [n]);
  useEffect(() => { const s = m.current; return () => { cancelAnimationFrame(s.frame); s.frame = 0; }; }, []);

  const goTo = (target: number) => { m.current.target = target; setLook(mod(Math.round(target), n)); run(); };
  const by = (d: number) => goTo(Math.round(m.current.target) + d);

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || n < 2) return;
    const x = e.clientX, from = m.current.target, pull = Math.max(140, e.currentTarget.clientWidth * 0.2);
    m.current.moved = 0;
    const move = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - x;
      m.current.moved = Math.max(m.current.moved, Math.abs(dx));
      if (m.current.moved > 6) goTo(from - dx / pull);
    };
    const end = () => {
      for (const k of ['pointerup', 'pointercancel'] as const) removeEventListener(k, end);
      removeEventListener('pointermove', move);
      if (m.current.moved > 6) goTo(Math.round(m.current.target));
    };
    addEventListener('pointermove', move);
    for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, end);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') by(1); else if (e.key === 'ArrowLeft') by(-1);
  };

  const current = styles[look];
  return (
    <section className="lookbook relative -mt-16 overflow-hidden pt-16" style={{ '--tint': tints[current.id] ?? 'var(--color-blush)' } as CSSProperties} onKeyDown={n > 1 ? keys : undefined}>
      <div className="wrap relative flex flex-col lg:min-h-[min(calc(100svh-4rem),52rem)] lg:justify-center lg:py-12">
        <div className="relative z-10 pt-6 lg:w-[46%] lg:pt-0">{children}</div>

        <div role="group" aria-roledescription="carousel" aria-label={t.home.looks} onPointerDown={drag} onDragStart={(e) => e.preventDefault()}
          className="stage relative -mx-4 mt-5 h-[min(88vw,27rem)] md:h-[36rem] cursor-grab touch-pan-y select-none active:cursor-grabbing lg:absolute lg:inset-y-0 lg:left-1/2 lg:mx-0 lg:mt-0 lg:h-auto lg:w-screen lg:-translate-x-1/2">
          {styles.map((s, i) => (
            <Link key={s.id} ref={(el) => { cards.current[i] = el; }} href={href(`/styles/${s.slug}`)} draggable={false} style={place(i, n, 0)}
              tabIndex={i === look ? 0 : -1} aria-hidden={i !== look} className="look absolute left-0 top-0 block aspect-[4/5]"
              onClick={(e) => {
                if (m.current.moved > 6) e.preventDefault();
                else if (i !== look) { e.preventDefault(); by(mod(i - look, n)); }
                m.current.moved = 0;
              }}>
              <span className="look-in relative block size-full overflow-hidden rounded-[1.75rem] bg-mist" style={{ animationDelay: `${Math.min(i, 5) * 80}ms` }}>
                <StyleImage style={s} priority={i === 0} sizes="(min-width: 1024px) 500px, 65vw" className="pointer-events-none size-full"
                  onLoad={(img) => { const c = backdrop(img); if (c) setTints((x) => ({ ...x, [s.id]: c })); }} />
                <span className="look-haze absolute inset-0" />
              </span>
            </Link>
          ))}
        </div>

        <div className="relative z-10 pb-10 pt-4 lg:mt-9 lg:w-[42%] lg:border-t lg:border-ink/20 lg:pb-0 lg:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div key={current.id} className="rise" aria-live="polite">
              <p className="font-display text-2xl font-semibold tracking-tight md:text-3xl">{own(current, 'name', lang)}</p>
              <p className="mt-1 tabular-nums"><strong>{t.common.from(money(fromPrice(current), currency))}</strong><span className="text-ink/75">, {t.catalog.andUp(duration(fromMinutes(current)))}</span></p>
            </div>
            {n > 1 && (
              <div className="flex shrink-0 gap-2">
                <IconButton label={t.home.prev} className="size-11 border border-ink/25 hover:bg-paper" onClick={() => by(-1)}><ArrowLeft size={19} /></IconButton>
                <IconButton label={t.home.nextLook} className="size-11 border border-ink/25 hover:bg-paper" onClick={() => by(1)}><ArrowRight size={19} /></IconButton>
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-4">
            <ButtonLink href={href(`/book?style=${current.slug}`)} size="lg">{t.home.bookThis}</ButtonLink>
            <ButtonLink href={href('/styles')} size="lg" variant="secondary" className="bg-transparent">{t.home.browse}</ButtonLink>
          </div>
          {styles.some((s) => s.photos[0]?.startsWith(SAMPLE_PHOTOS)) && <p className="mt-4 text-sm text-ink/75">{t.home.example}</p>}
        </div>
      </div>
    </section>
  );
}
