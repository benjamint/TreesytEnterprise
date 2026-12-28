'use client';
import { useId, type ReactNode } from 'react';
import { HAIR } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import type { HairCode, Pattern, Style } from '@/lib/types';

type Tone = { base: string; light: string; dark: string };
const r = (n: number) => Math.round(n * 100) / 100;

/** One strand crossing the braid: a leaf shape with a few hair lines running through it. */
function Lobe({ x, y, w, h, side, t }: { x: number; y: number; w: number; h: number; side: 1 | -1; t: Tone }) {
  const p = (dx: number, dy: number) => `${r(x + side * dx * w)} ${r(y + dy * h)}`;
  return (
    <g>
      <path d={`M${p(0.5, 0)} C${p(0.72, 0.55)} ${p(0.42, 1.35)} ${p(-0.3, 1.85)} C${p(-0.52, 1.2)} ${p(-0.2, 0.25)} ${p(0.42, -0.1)}Z`} fill={t.base} stroke={t.dark} strokeWidth={w * 0.035} />
      <path d={`M${p(0.44, 0.22)} C${p(0.4, 0.65)} ${p(0.12, 1)} ${p(-0.16, 1.3)}`} fill="none" stroke={t.light} strokeWidth={w * 0.07} opacity={0.75} strokeLinecap="round" />
      <path d={`M${p(0.36, 0.2)} C${p(0.2, 0.55)} ${p(0, 0.85)} ${p(-0.18, 1.18)}`} fill="none" stroke={t.light} strokeWidth={w * 0.025} opacity={0.6} />
      <path d={`M${p(0.49, 0.36)} C${p(0.42, 0.85)} ${p(0.2, 1.12)} ${p(-0.1, 1.36)}`} fill="none" stroke={t.dark} strokeWidth={w * 0.03} opacity={0.6} />
    </g>
  );
}

type Tile = 'plait' | 'rope' | 'loc';

/** A seamless vertical tile, so a full braid costs one rectangle instead of a hundred shapes. */
function BraidTile({ id, w, kind, t }: { id: string; w: number; kind: Tile; t: Tone }) {
  const step = kind === 'plait' ? w * 0.4 : w * 0.62;
  const H = step * 2;
  let body: ReactNode;
  if (kind === 'loc') {
    body = (
      <>
        <rect x={w * 0.12} width={w * 0.76} y={-1} height={H + 2} fill={t.base} />
        <rect x={w * 0.24} width={w * 0.18} y={-1} height={H + 2} fill={t.light} opacity={0.35} />
        <rect x={w * 0.7} width={w * 0.18} y={-1} height={H + 2} fill={t.dark} opacity={0.5} />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M${w * 0.12} ${r((H / 4) * (i + 0.35))} q${w * 0.38} ${r(H / 7)} ${w * 0.76} ${r(-H / 16)}`} fill="none" stroke={i % 2 ? t.dark : t.light} strokeWidth={w * 0.04} opacity={0.65} />
        ))}
      </>
    );
  } else {
    body = [-2, -1, 0, 1, 2].map((i) => <Lobe key={i} x={w / 2} y={i * step} w={w * 0.8} h={kind === 'rope' ? step * 1.15 : step} side={kind === 'rope' || i % 2 === 0 ? 1 : -1} t={t} />);
  }
  return <pattern id={id} width={w} height={H} patternUnits="userSpaceOnUse">{body}</pattern>;
}

function Strand({ tile, x, y, w, len, phase = 0, ends }: { tile: string; x: number; y: number; w: number; len: number; phase?: number; ends?: ReactNode }) {
  return (
    <g transform={`translate(${r(x)} ${r(y)})`}>
      <rect width={w} height={r(len)} y={0} rx={w * 0.45} fill={`url(#${tile})`} style={phase ? { transform: `translateY(${-phase}px)` } : undefined} />
      {ends}
    </g>
  );
}

const Bead = ({ x, y, w, c }: { x: number; y: number; w: number; c: string }) => (
  <g>
    <rect x={x} y={y} width={w} height={w * 0.72} rx={w * 0.26} fill={c} />
    <rect x={x + w * 0.16} y={y + w * 0.12} width={w * 0.2} height={w * 0.4} rx={w * 0.1} fill="#fff" opacity={0.6} />
  </g>
);

const BEADS = ['#f0b554', '#fff6e6', '#c2385a'];

/** Braids laid along a curve, for styles that follow the scalp. */
function Row({ from, bend, to, w, t }: { from: [number, number]; bend: [number, number]; to: [number, number]; w: number; t: Tone }) {
  const at = (k: number) => [0, 1].map((i) => (1 - k) ** 2 * from[i] + 2 * k * (1 - k) * bend[i] + k * k * to[i]);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.06;
  const step = w * 0.42;
  const n = Math.ceil(length / step);
  return (
    <>
      {Array.from({ length: n + 1 }, (_, i) => {
        const [x, y] = at(i / n), [x2, y2] = at(Math.min(1, i / n) + 0.01);
        const angle = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI - 90;
        return <g key={i} transform={`translate(${r(x)} ${r(y)}) rotate(${r(angle)})`}><Lobe x={0} y={0} w={w * Math.min(1, 0.45 + i * 0.07)} h={step} side={i % 2 ? 1 : -1} t={t} /></g>;
      })}
    </>
  );
}

const W = 400, H = 500;
const wobble = (i: number, n = 1) => (((i * 37 + 11) % 17) / 17 - 0.5) * n;

export function BraidArt({ pattern, tone, className, label }: { pattern: Pattern; tone: HairCode; className?: string; label?: string }) {
  const id = `b${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const t = HAIR[tone];
  const scalp = '#8f5d43', part = '#c08f70';

  const hanging = (count: number, w: number, kind: Tile, top: (i: number) => number, len: (i: number) => number, ends?: (i: number, len: number) => ReactNode) => {
    const gap = W / count;
    return Array.from({ length: count }, (_, i) => (
      <Strand key={i} tile={id + kind} x={gap * i + (gap - w) / 2 + wobble(i, 5)} y={top(i)} w={w} len={len(i)} ends={ends?.(i, len(i))} />
    ));
  };
  const beads = (w: number, n: number) => (i: number, len: number) => Array.from({ length: n }, (_, k) => <Bead key={k} x={-w * 0.02} y={len - 6 + k * w * 0.74} w={w * 1.04} c={BEADS[(i + k) % 3]} />);

  let art: ReactNode;
  let tiles: [Tile, number][] = [];
  const grid = (rows: number, cols: number, w: number) => (
    <>
      <rect width={W} height={H * 0.34} fill={scalp} />
      {Array.from({ length: rows * cols }, (_, i) => {
        const cw = W / cols, ch = (H * 0.32) / rows, x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
        return (
          <g key={i}>
            <rect x={x + 2} y={y + 2} width={cw - 4} height={ch - 4} rx={5} fill={scalp} stroke={part} strokeWidth={4} />
            <Strand tile={`${id}plait`} x={x + (cw - w) / 2} y={y + ch * 0.4} w={w} len={H} />
          </g>
        );
      })}
    </>
  );

  switch (pattern) {
    case 'box': tiles = [['plait', 62]]; art = grid(2, 6, 62); break;
    case 'knotless': tiles = [['plait', 38]]; art = hanging(11, 38, 'plait', () => -8, (i) => 430 + wobble(i, 90)); break;
    case 'boho':
      tiles = [['plait', 44]];
      art = (
        <>
          {hanging(9, 44, 'plait', () => -8, (i) => 440 + wobble(i, 70))}
          {Array.from({ length: 14 }, (_, i) => {
            const x = 14 + i * 28.5 + wobble(i, 16), y = 70 + ((i * 83) % 250);
            const s = 13 + (i % 3) * 3;
            const curl = Array.from({ length: 6 }, (_, k) => `c${k % 2 ? -s * 1.7 : s * 1.7} ${s * 0.3} ${k % 2 ? -s * 1.7 : s * 1.7} ${s * 1.3} 0 ${s * 1.6}`).join(' ');
            return <path key={i} d={`M${r(x)} ${y} ${curl}`} fill="none" stroke={i % 2 ? t.light : t.base} strokeWidth={i % 2 ? 2.2 : 4} strokeLinecap="round" />;
          })}
        </>
      );
      break;
    case 'twists': tiles = [['rope', 46]]; art = hanging(9, 46, 'rope', () => -8, (i) => 440 + wobble(i, 80)); break;
    case 'locs': tiles = [['loc', 40]]; art = hanging(9, 40, 'loc', () => -8, (i) => 430 + wobble(i, 110)); break;
    case 'beads': tiles = [['plait', 48]]; art = hanging(8, 48, 'plait', () => -8, (i) => 310 + wobble(i, 60), beads(48, 3)); break;
    case 'cornrows':
      art = (
        <>
          <rect width={W} height={H} fill={scalp} />
          {[-1, 0, 1, 2, 3, 4, 5, 6].map((i) => {
            const x = i * 66 + 34;
            return <path key={i} d={`M${x + 33} -10 Q${x + 78} 250 ${x + 8} 520`} fill="none" stroke={part} strokeWidth={5} />;
          })}
          {[-1, 0, 1, 2, 3, 4, 5, 6].map((i) => <Row key={i} from={[i * 66 + 34, -20]} bend={[i * 66 + 80, 250]} to={[i * 66 + 6, 520]} w={52} t={t} />)}
        </>
      );
      break;
    case 'fulani':
      art = (
        <>
          <rect width={W} height={H} fill={scalp} />
          {[-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => (
            <Row key={`${s}${i}`} from={[200 + s * 30, i * 88 - 70]} bend={[200 + s * 120, i * 88 - 60]} to={[200 + s * 230, i * 88 + 70]} w={62} t={t} />
          )))}
          <Row from={[200, -20]} bend={[200, 250]} to={[200, 520]} w={78} t={t} />
          {[110, 236, 362].map((y, i) => <Bead key={y} x={174} y={y} w={52} c={BEADS[i]} />)}
        </>
      );
      break;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <defs>
        {tiles.map(([kind, w]) => <BraidTile key={kind} id={id + kind} w={w} kind={kind} t={t} />)}
      </defs>
      <rect width={W} height={H} fill={t.bg} />
      {art}
    </svg>
  );
}

/** The hero: braids of different lengths hanging from the top edge, finished with beads. */
export function BraidCurtain({ tone, className }: { tone: HairCode; className?: string }) {
  const id = `c${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const t = HAIR[tone];
  const w = 62, gap = 64, count = 16;
  return (
    <svg viewBox="0 0 660 640" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden>
      <defs><BraidTile id={`${id}p`} w={w} kind="plait" t={t} /></defs>
      {Array.from({ length: count }, (_, i) => {
        const len = 330 + Math.sin(i * 0.62 + 0.2) * 120 + wobble(i, 70);
        return (
          <g key={i} className="sway" style={{ animationDelay: `${-i * 0.7}s`, animationDuration: `${4.5 + (i % 4) * 0.6}s` }}>
            <Strand tile={`${id}p`} x={i * gap + 5} y={-10} w={w} len={len}
              ends={<>{[0, 1, 2].slice(0, 1 + (i % 3)).map((k) => <Bead key={k} x={10} y={len - 8 + k * 32} w={42} c={BEADS[(i + k) % 3]} />)}
                <path d={`M${w * 0.3} ${len + 24 + (i % 3) * 32} q2 26 -4 44 M${w * 0.5} ${len + 24 + (i % 3) * 32} q-2 30 2 54 M${w * 0.7} ${len + 24 + (i % 3) * 32} q0 24 6 40`} stroke={t.base} strokeWidth={5} strokeLinecap="round" fill="none" /></>} />
          </g>
        );
      })}
    </svg>
  );
}

/** A real photo when there is one, otherwise the illustration. */
export function StyleImage({ style, photo = 0, tone, className = '' }: { style: Style; photo?: number; tone?: HairCode; className?: string }) {
  const { t, lang } = useI18n();
  const name = own(style, 'name', lang);
  const src = style.photos[photo];
  if (src) return <img src={src} alt={name} className={`object-cover ${className}`} />;
  return <BraidArt pattern={style.pattern} tone={tone ?? style.tone} label={t.catalog.art(name)} className={className} />;
}
