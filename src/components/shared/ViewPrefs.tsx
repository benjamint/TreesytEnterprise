import { useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronDown, Columns3, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useActor, useCan, useT } from '@/stores/hooks';
import { useViewPrefsStore } from '@/stores/viewPrefsStore';
import { StatCard } from './StatCard';

/** Key for one person's choice on one table or page. */
export function useViewKey(id: string) {
  const { userId } = useActor();
  return `${userId ?? 'anon'}:${id}`;
}

type Visibility = Record<string, boolean>;

/**
 * Column visibility for a table. With an id, the choice is saved for the person (per browser) and survives
 * reloads; without one it lasts while the page is open. Columns never chosen fall back to the defaults.
 */
export function useColumnPrefs(tableId: string | undefined, defaultHidden: readonly string[]) {
  const key = useViewKey(tableId ?? '');
  const stored = useViewPrefsStore((s) => (tableId ? s.columns[key] : undefined));
  const defaults = useMemo<Visibility>(() => Object.fromEntries(defaultHidden.map((id) => [id, false])), [defaultHidden.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [local, setLocal] = useState<Visibility | undefined>(undefined);
  const chosen = tableId ? stored : local;
  const visibility = useMemo(() => ({ ...defaults, ...chosen }), [defaults, chosen]);
  const set = (next: Visibility) => (tableId ? useViewPrefsStore.getState().setColumns(key, next) : setLocal(next));
  const reset = () => (tableId ? useViewPrefsStore.getState().resetColumns(key) : setLocal(undefined));
  return { visibility, set, reset, customised: !!chosen };
}

export interface ColumnChoice { id: string; label: string; visible: boolean }

/** The "Columns" menu: tick the columns to show; the rest stay one click away in the row's details. */
export function ColumnMenu({ items, onToggle, onReset, customised }: { items: ColumnChoice[]; onToggle: (id: string, visible: boolean) => void; onReset: () => void; customised: boolean }) {
  const { t } = useT();
  const shown = items.filter((c) => c.visible).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={t('table.columnsShown', { shown, total: items.length })}>
          <Columns3 /> {t('table.columns')} <span className="tnum text-[12px] text-muted">{`${shown}/${items.length}`}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-64 overflow-y-auto">
        <DropdownMenuLabel>{t('table.showColumns')}</DropdownMenuLabel>
        <p className="px-2 pb-1.5 text-[12px] leading-snug text-muted">{t('table.columnsHint')}</p>
        {items.map((c) => (
          // At least one column always stays visible.
          <DropdownMenuCheckboxItem key={c.id} checked={c.visible} disabled={c.visible && shown === 1} onCheckedChange={(v) => onToggle(c.id, !!v)} onSelect={(e) => e.preventDefault()}>
            {c.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!customised} onSelect={onReset}><RotateCcw className="h-4 w-4" /> {t('table.resetColumns')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface SummaryCard {
  id: string;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  /** Shown until the person picks their own cards. */
  default?: boolean;
  onClick?: () => void;
}

const GRID: Record<number, string> = {
  1: 'sm:grid-cols-1',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
  5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  6: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
};
export const MAX_CARDS = 6;

/**
 * Key figures shown right above a page's table, so people always see what they are looking at. The figures
 * follow the page's filters. People with "customise dashboard" pick which cards their page shows.
 */
export function SummaryStrip({ pageId, cards, note, className }: { pageId: string; cards: SummaryCard[]; note?: ReactNode; className?: string }) {
  const { t } = useT();
  const can = useCan();
  const key = useViewKey(pageId);
  const stored = useViewPrefsStore((s) => s.cards[key]);
  const defaults = cards.filter((c) => c.default).map((c) => c.id);
  const ids = (stored ?? defaults).filter((id) => cards.some((c) => c.id === id)).slice(0, MAX_CARDS);
  const shown = ids.map((id) => cards.find((c) => c.id === id)!);
  const toggle = (id: string, on: boolean) => {
    // Keep the page order, so cards don't jump around as people tick them.
    const next = cards.map((c) => c.id).filter((x) => (x === id ? on : ids.includes(x)));
    useViewPrefsStore.getState().setCards(key, next);
  };
  return (
    <section className={cn('mb-5', className)} aria-label={t('summary.title')}>
      {(note || can('dashboard.customise')) && (
        <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-muted">{note}</p>
          {can('dashboard.customise') && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm"><SlidersHorizontal /> {t('summary.customise')}</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>{t('summary.pick')}</DropdownMenuLabel>
                <p className="px-2 pb-1.5 text-[12px] leading-snug text-muted">{t('summary.pickHint', { max: MAX_CARDS })}</p>
                {cards.map((c) => {
                  const on = ids.includes(c.id);
                  return (
                    <DropdownMenuCheckboxItem key={c.id} checked={on} disabled={(on && ids.length === 1) || (!on && ids.length >= MAX_CARDS)} onCheckedChange={(v) => toggle(c.id, !!v)} onSelect={(e) => e.preventDefault()}>
                      {c.label}
                    </DropdownMenuCheckboxItem>
                  );
                })}
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!stored} onSelect={() => useViewPrefsStore.getState().resetCards(key)}><RotateCcw className="h-4 w-4" /> {t('summary.reset')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      <div className={cn('stat-strip grid gap-3', GRID[shown.length] ?? GRID[6])}>
        {shown.map((c) => <StatCard key={c.id} label={c.label} value={c.value} hint={c.hint} icon={c.icon} onClick={c.onClick} />)}
      </div>
    </section>
  );
}

/** Charts and deeper analysis, folded away under the table's summary until someone opens them (remembered per person). */
export function Insights({ pageId, title, hint, children, className }: { pageId: string; title?: string; hint?: string; children: ReactNode; className?: string }) {
  const { t } = useT();
  const key = useViewKey(`${pageId}:insights`);
  const open = useViewPrefsStore((s) => s.insights[key] ?? false);
  const id = `insights-${pageId}`;
  return (
    <section className={cn('mt-5 rounded-card border border-line bg-surface shadow-soft', className)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => useViewPrefsStore.getState().setInsights(key, !open)} className="flex w-full items-center justify-between gap-3 rounded-card px-5 py-3.5 text-left hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
        <span>
          <span className="block text-[14px] font-semibold text-ink">{title ?? t('summary.insights')}</span>
          <span className="block text-[13px] text-muted">{hint ?? t('summary.insightsHint')}</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && <div id={id} className="border-t border-line p-5">{children}</div>}
    </section>
  );
}
