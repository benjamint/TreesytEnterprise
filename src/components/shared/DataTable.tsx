import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type RowSelectionState, type SortingState, type VisibilityState,
} from '@tanstack/react-table';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, RotateCw, SearchX, X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from './EmptyState';
import { useDemoStore } from '@/stores/demoStore';
import { useListUiStore } from '@/stores/listUiStore';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useFormat, useT } from '@/stores/hooks';
import { Tip } from '@/components/ui/tooltip';
import { useColumnHint } from './columnHints';
import { ColumnMenu, useColumnPrefs } from './ViewPrefs';

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number;
}

interface Props<T> {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  pageSize?: number;
  onRowClick?: (row: T) => void;
  /** Row id for selection (enables checkboxes). */
  getRowId?: (row: T) => string;
  /** Bulk actions for the selected rows. */
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  /** Column picker (columns need an `id` or `accessorKey`). */
  columnPicker?: boolean;
  /** Saves each person's column choice for this table (turns the column picker on). */
  tableId?: string;
  initialHidden?: string[];
  /** Columns hidden until picked, including ones added later (e.g. new form questions). */
  hiddenByDefault?: (columnId: string) => boolean;
  /** CSV export of the filtered rows. */
  exportCsv?: { fileName: string; columns: ExportColumn<T>[] };
  empty?: ReactNode;
  /** Highlights the row whose drawer is open. */
  activeId?: string | null;
}

export function downloadCsv(fileName: string, header: string[], rows: (string | number)[][]) {
  const esc = (s: string | number) => {
    const v = String(s ?? '');
    return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const csv = `\uFEFF${[header, ...rows].map((r) => r.map(esc).join(',')).join('\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Table with sorting, paging, row selection with bulk actions, column picker and CSV export (PRD 6.2). */
export function DataTable<T>({ columns, data, pageSize = 10, onRowClick, getRowId, bulkActions, columnPicker: picker, tableId, initialHidden = [], hiddenByDefault, exportCsv, empty, activeId }: Props<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const columnPicker = picker || !!tableId;
  const { pathname: route } = useLocation();
  // Every table with a column picker remembers the choice; without an id it is keyed by page and first columns.
  const prefId = tableId ?? (picker ? `${route}#${columns.slice(0, 3).map((c) => c.id ?? '').join(',')}` : undefined);
  const prefs = useColumnPrefs(prefId, initialHidden);
  const visibility = prefs.visibility;
  const { t } = useT();
  const f = useFormat();
  const hintFor = useColumnHint();
  const selectable = !!getRowId && !!bulkActions;
  const { pathname } = useLocation();
  const filtersOn = useListUiStore((st) => st.path === pathname && st.active);
  const clearFilters = useListUiStore((st) => st.clear);
  // Demo panel → Screen states: a slow network shows skeletons first; "errors" fails until Try again.
  const listMode = useDemoStore((st) => st.listMode);
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>(listMode === 'normal' ? 'ready' : 'loading');
  useEffect(() => {
    if (listMode === 'normal') { setPhase('ready'); return; }
    setPhase('loading');
    const id = setTimeout(() => setPhase(listMode === 'error' ? 'error' : 'ready'), 900);
    return () => clearTimeout(id);
  }, [listMode]);
  const retry = () => { setPhase('loading'); setTimeout(() => setPhase('ready'), 700); };

  const allColumns = useMemo<ColumnDef<T, unknown>[]>(() => {
    if (!selectable) return columns;
    return [
      {
        id: '_select',
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => (
          <input type="checkbox" aria-label={t('table.selectAll')} checked={table.getIsAllPageRowsSelected()} ref={(el) => { if (el) el.indeterminate = table.getIsSomePageRowsSelected(); }} onChange={table.getToggleAllPageRowsSelectedHandler()} className="h-4 w-4 cursor-pointer accent-[rgb(var(--brand))]" />
        ),
        cell: ({ row }) => <input type="checkbox" aria-label={t('table.selectRow')} checked={row.getIsSelected()} onClick={(e) => e.stopPropagation()} onChange={row.getToggleSelectedHandler()} className="h-4 w-4 cursor-pointer accent-[rgb(var(--brand))]" />,
      },
      ...columns,
    ];
  }, [columns, selectable, t]);

  const effectiveVisibility = useMemo<VisibilityState>(() => ({
    ...Object.fromEntries(columns.map((c) => c.id ?? '').filter((id) => id && hiddenByDefault?.(id)).map((id) => [id, false])),
    ...visibility,
  }), [columns, hiddenByDefault, visibility]);
  const setVisibility = (u: VisibilityState | ((old: VisibilityState) => VisibilityState)) => prefs.set(typeof u === 'function' ? u(effectiveVisibility) : u);
  const table = useReactTable({
    data,
    columns: allColumns,
    state: { sorting, rowSelection: selection, columnVisibility: effectiveVisibility },
    onSortingChange: setSorting,
    onRowSelectionChange: setSelection,
    onColumnVisibilityChange: setVisibility,
    getRowId: getRowId ? (r) => getRowId(r) : undefined,
    enableRowSelection: selectable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
    autoResetPageIndex: true,
  });
  // Selection is dropped for rows that leave the data (filters, deletes).
  useEffect(() => {
    if (!getRowId) return;
    const ids = new Set(data.map(getRowId));
    setSelection((s) => {
      const next = Object.fromEntries(Object.entries(s).filter(([id]) => ids.has(id)));
      return Object.keys(next).length === Object.keys(s).length ? s : next;
    });
  }, [data, getRowId]);

  const selectedRows = table.getSelectedRowModel().flatRows.map((r) => r.original);
  const { pageIndex } = table.getState().pagination;
  const from = data.length === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(data.length, (pageIndex + 1) * pageSize);
  // Columns without a header (row actions) always show.
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide() && c.id !== '_select' && !(typeof c.columnDef.header === 'string' && !c.columnDef.header));
  const exportRows = () => {
    if (!exportCsv) return;
    const rows = table.getSortedRowModel().rows.map((r) => r.original);
    downloadCsv(exportCsv.fileName, exportCsv.columns.map((c) => c.header), rows.map((r) => exportCsv.columns.map((c) => c.value(r))));
  };

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-soft" data-tour="data-table">
      {(columnPicker || exportCsv || selectedRows.length > 0) && (
        <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-1.5">
          {selectedRows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium text-ink">{t('table.selected', { count: selectedRows.length })}</span>
              {bulkActions?.(selectedRows, () => setSelection({}))}
              <Button variant="ghost" size="sm" onClick={() => setSelection({})}>{t('table.clearSelection')}</Button>
            </div>
          ) : (
            <span className="text-[13px] text-muted">{t('table.count', { count: data.length, n: f.number(data.length) })}</span>
          )}
          <div className="flex gap-2">
            {columnPicker && (
              <ColumnMenu
                items={hideable.map((c) => ({ id: c.id, label: typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id, visible: c.getIsVisible() }))}
                onToggle={(id, v) => table.getColumn(id)?.toggleVisibility(v)}
                onReset={prefs.reset}
                customised={prefs.customised}
              />
            )}
            {exportCsv && <Button variant="ghost" size="sm" onClick={exportRows} disabled={!data.length}><Download /> {t('common.export')}</Button>}
          </div>
        </div>
      )}
      <div className={cn('overflow-x-auto scrollbar-thin', phase === 'ready' && data.length > 0 && 'hidden md:block', phase !== 'ready' && 'hidden')}>
        <table className="w-full min-w-[640px] border-collapse text-[14px]">
          <thead className="sticky top-0 bg-subtle">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const sorted = h.column.getIsSorted();
                  const label = h.column.columnDef.header;
                  const hint = (h.column.columnDef.meta as { hint?: string } | undefined)?.hint ?? (typeof label === 'string' && label ? hintFor(label) : undefined);
                  const text = hint ? <span className="cursor-help underline decoration-muted/70 decoration-dotted underline-offset-[3px]">{flexRender(label, h.getContext())}</span> : flexRender(label, h.getContext());
                  return (
                    <th key={h.id} scope="col" className={cn('h-9 whitespace-nowrap border-b border-line px-4 text-left align-middle text-[12px] font-medium text-muted', h.column.id === '_select' && 'w-10 pr-0')}>
                      {h.isPlaceholder ? null : h.column.id === '_select' || (typeof label === 'string' && !label) ? (
                        flexRender(label, h.getContext())
                      ) : !h.column.getCanSort() ? (
                        hint ? <Tip label={hint}><span tabIndex={0} className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">{text}</span></Tip> : text
                      ) : (
                        <Tip label={hint ?? ''} disabled={!hint}>
                          <button type="button" onClick={h.column.getToggleSortingHandler()} className="-mx-1 inline-flex items-center gap-1 rounded px-1 text-[12px] font-medium text-muted transition-colors hover:text-ink">
                            {text}
                            {sorted === 'asc' && <ArrowUp className="h-3 w-3" />}
                            {sorted === 'desc' && <ArrowDown className="h-3 w-3" />}
                          </button>
                        </Tip>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row, i) => (
              <tr
                key={row.id}
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row.original); } : undefined}
                className={cn('row-in h-12 border-b border-line last:border-0 transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand', onRowClick && 'cursor-pointer', (row.getIsSelected() || (activeId && row.id === activeId)) && 'bg-brand-soft/50 hover:bg-brand-soft/60')}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={cn('tnum whitespace-nowrap px-4 align-middle text-body', cell.column.id === '_select' && 'w-10 pr-0')}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {phase === 'loading' && (
        <div className="space-y-3 p-4" role="status" aria-live="polite" aria-label={t('table.loading')}>
          {Array.from({ length: Math.min(pageSize, 6) }, (_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-4 w-28" /><Skeleton className="h-4 flex-1" /><Skeleton className="hidden h-4 w-24 sm:block" /><Skeleton className="hidden h-6 w-20 rounded-full md:block" />
            </div>
          ))}
        </div>
      )}
      {phase === 'error' && (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" role="alert">
          <span className="rounded-full bg-danger/10 p-3 text-danger"><AlertTriangle className="h-5 w-5" aria-hidden="true" /></span>
          <div><p className="font-medium text-ink">{t('table.errorTitle')}</p><p className="text-[14px] text-muted">{t('table.errorHint')}</p></div>
          <Button variant="secondary" size="sm" onClick={retry}><RotateCw /> {t('table.retry')}</Button>
        </div>
      )}
      {phase === 'ready' && data.length === 0 && (filtersOn ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="rounded-full bg-canvas p-3 text-muted"><SearchX className="h-5 w-5" aria-hidden="true" /></span>
          <div><p className="font-medium text-ink">{t('table.noMatch')}</p><p className="text-[14px] text-muted">{t('table.noMatchHint')}</p></div>
          {clearFilters && <Button variant="secondary" size="sm" onClick={clearFilters}><X /> {t('table.clearFilters')}</Button>}
        </div>
      ) : typeof empty === 'object' && empty ? empty : <EmptyState bare title={empty ?? t('table.empty')} />)}
      {phase === 'ready' && data.length > 0 && (
        <ul className="divide-y divide-line md:hidden" aria-label={t('table.cards')}>
          {table.getRowModel().rows.map((row) => {
            const cells = row.getVisibleCells().filter((c) => c.column.id !== '_select');
            const head = (c: (typeof cells)[number]) => { const h = c.column.columnDef.header; return typeof h === 'string' ? h : ''; };
            // A leading column without a header (avatar, status dot) joins the next one as the card title.
            const lead = cells.length > 1 && !head(cells[0]!) ? 2 : 1;
            const titleCells = cells.slice(0, lead);
            const rest = cells.slice(lead);
            return (
              <li key={row.id} className={cn('px-4 py-3', (row.getIsSelected() || (activeId && row.id === activeId)) && 'bg-brand-soft/40')}>
                <div className="flex items-start gap-3">
                  {selectable && <input type="checkbox" aria-label={t('table.selectRow')} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} className="mt-1 h-4 w-4 accent-[rgb(var(--brand))]" />}
                  <div role={onRowClick ? 'button' : undefined} tabIndex={onRowClick ? 0 : undefined} onClick={onRowClick ? () => onRowClick(row.original) : undefined} onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(row.original); } } : undefined} className={cn('min-w-0 flex-1 rounded-ctl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand', onRowClick && 'cursor-pointer')}>
                    {titleCells.length > 0 && <div className="mb-2 flex min-w-0 items-center gap-2.5 font-medium text-ink">{titleCells.map((c) => <span key={c.id} className="min-w-0 truncate">{flexRender(c.column.columnDef.cell, c.getContext())}</span>)}</div>}
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                      {rest.slice(0, 6).map((c) => (
                        <div key={c.id} className="min-w-0"><dt className="text-[12px] text-muted">{head(c)}</dt><dd className="truncate text-body">{flexRender(c.column.columnDef.cell, c.getContext())}</dd></div>
                      ))}
                    </dl>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px] text-muted">
        <span className="tnum">{`${f.number(from)}–${f.number(to)} / ${f.number(data.length)}`}</span>
        <div className="flex gap-2">
          <Button variant="secondary" size="iconSm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label={t('table.previous')}>
            <ChevronLeft />
          </Button>
          <Button variant="secondary" size="iconSm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label={t('table.next')}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
