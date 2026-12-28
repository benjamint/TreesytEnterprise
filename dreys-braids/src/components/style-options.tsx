'use client';
import { Check } from 'lucide-react';
import { quote } from '@/lib/engine';
import { HAIR, HAIR_CODES, money } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useStore } from '@/lib/store';
import type { HairCode, Option, Selection, Style } from '@/lib/types';
import { cx } from './ui';

export const defaultSelection = (s: Style): Selection => ({ sizeId: s.sizes[0]?.id ?? '', lengthId: s.lengths[0]?.id ?? '', addOnIds: [], color: s.tone });

/** Selections travel in the address, so a chosen style can be shared or reopened. */
export function toQuery(style: Style, sel: Selection) {
  const p = new URLSearchParams({ style: style.slug, size: sel.sizeId, length: sel.lengthId, color: sel.color });
  if (sel.addOnIds.length) p.set('extras', sel.addOnIds.join('.'));
  return p.toString();
}
export function fromQuery(style: Style, p: { get: (k: string) => string | null }): Selection {
  const d = defaultSelection(style);
  const valid = (list: Option[], id: string | null, or: string) => (list.some((o) => o.id === id) ? id! : or);
  const color = p.get('color');
  return {
    sizeId: valid(style.sizes, p.get('size'), d.sizeId), lengthId: valid(style.lengths, p.get('length'), d.lengthId),
    addOnIds: (p.get('extras') ?? '').split('.').filter((id) => style.addOnIds.includes(id)),
    color: color && color in HAIR ? (color as HairCode) : d.color,
  };
}

const BOX = 'relative cursor-pointer rounded-2xl border border-ink/20 transition-colors hover:border-ink has-checked:border-wine has-checked:bg-blush has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-wine';

function Choice({ legend, name, list, value, onPick }: { legend: string; name: string; list: Option[]; value: string; onPick: (id: string) => void }) {
  const currency = useStore((s) => s.settings.currency);
  const { t, lang } = useI18n();
  if (!list.length) return null;
  const base = Math.min(...list.map((o) => o.price));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
        {list.map((o) => (
          <label key={o.id} className={cx(BOX, 'px-4 py-3')}>
            <input type="radio" name={name} className="sr-only" checked={value === o.id} onChange={() => onPick(o.id)} />
            <span className="block font-semibold">{own(o, 'name', lang)}</span>
            <span className="block text-sm text-soft tabular-nums">{o.price > base ? `+${money(o.price - base, currency)}` : t.options.base}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function StyleOptions({ style, sel, onChange }: { style: Style; sel: Selection; onChange: (s: Selection) => void }) {
  const { addOns, settings } = useStore();
  const { t, lang, duration } = useI18n();
  const extras = addOns.filter((a) => style.addOnIds.includes(a.id));
  return (
    <div className="space-y-7">
      <Choice legend={t.options.size} name="size" list={style.sizes} value={sel.sizeId} onPick={(sizeId) => onChange({ ...sel, sizeId })} />
      <Choice legend={t.options.length} name="length" list={style.lengths} value={sel.lengthId} onPick={(lengthId) => onChange({ ...sel, lengthId })} />
      <fieldset className="min-w-0">
        <legend className="mb-2.5 font-semibold">{t.options.color}: <span className="font-normal text-soft">{t.hair[sel.color]} ({sel.color})</span></legend>
        <div className="flex flex-wrap gap-1 sm:gap-2">
          {HAIR_CODES.map((code) => ({ code, h: HAIR[code] })).map(({ code, h }) => (
            <label key={code} title={`${t.hair[code]} (${code})`} className="relative size-10 cursor-pointer rounded-full border-4 border-paper ring-1 ring-ink/20 sm:size-11 has-checked:ring-2 has-checked:ring-wine has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-wine" style={{ background: h.base }}>
              <input type="radio" name="color" className="sr-only" aria-label={`${t.hair[code]}, ${code}`} checked={sel.color === code} onChange={() => onChange({ ...sel, color: code })} />
            </label>
          ))}
        </div>
      </fieldset>
      {extras.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="mb-2.5 font-semibold">{t.options.extras}</legend>
          <div className="space-y-2">
            {extras.map((a) => {
              const on = sel.addOnIds.includes(a.id);
              return (
                <label key={a.id} className={cx(BOX, 'flex items-center gap-3 px-4 py-3')}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange({ ...sel, addOnIds: on ? sel.addOnIds.filter((x) => x !== a.id) : [...sel.addOnIds, a.id] })} />
                  <span aria-hidden className={cx('grid size-6 shrink-0 place-items-center rounded-md border', on ? 'border-wine bg-wine text-white' : 'border-ink/30')}>{on && <Check size={16} />}</span>
                  <span className="flex-1 font-medium">{own(a, 'name', lang)}</span>
                  <span className="text-right text-sm tabular-nums"><span className="font-semibold">+{money(a.price, settings.currency)}</span>{a.minutes > 0 && <span className="block text-soft">{duration(a.minutes)}</span>}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export const useQuote = (style: Style, sel: Selection) => quote(style, sel, useStore((s) => s.addOns));
