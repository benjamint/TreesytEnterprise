import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, Download, RotateCcw, ScanSearch, Trash2, TreeDeciduous } from 'lucide-react';
import { toast } from 'sonner';
import type { RemovedTree, Tree, TreeState } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/shared/PageHeader';
import { PermissionGate } from '@/components/shared/Gates';
import { DataTable, downloadCsv } from '@/components/shared/DataTable';
import { StatCard } from '@/components/shared/StatCard';
import { SummaryStrip } from '@/components/shared/ViewPrefs';
import { HintWrap } from '@/components/shared/StatusBadge';
import { FilePick } from '@/components/shared/FilePick';
import { Field } from '@/components/shared/Field';
import { DetailDrawer, Facts, FilterBar, TabEmpty, useDrawerParam } from '@/components/shared/ListKit';
import { HBars, StackedColumns } from '@/components/charts/charts';
import { recordTreeVisit, treeDashboard, treeDue } from '@/services/landService';
import { exportRangeProblem, markGenuine, monitoredTreeRows, monitoringSummary, removeTestTrees, restoreRemovedTrees, scanForTestData, type MonitoringFilter } from '@/services/greenTracker';
import { cn } from '@/lib/utils';
import { useLandStore } from '@/stores/landStore';
import { useActor, useFormat, useOrgRows, useOrgSettings, useT } from '@/stores/hooks';
import { useLookups } from '@/web/features/people/shared';
import { mono } from '@/web/features/buying/common';
import { DateRange, LandMap, SafeSection, STATE_COLOR, useLandLookups, usePageTab, usePeriodLabel } from './shared';

const TABS = ['list', 'map', 'review', 'insights'] as const;
const STATES: TreeState[] = ['ALIVE', 'DEAD', 'NOT_FOUND'];
const CAUSES = ['drought', 'fire', 'termites', 'grazing', 'cutting', 'unknown'];
const ISSUES = ['termites', 'livestock', 'fire', 'mistletoe', 'pests'];
const REVIEW_COLOR = 'var(--series-7)';

export function StateBadge({ state }: { state: TreeState }) {
  const { t } = useT();
  return <HintWrap hint={t(`landHint.state.${state}`)}><Badge tone={state === 'ALIVE' ? 'success' : state === 'DEAD' ? 'danger' : 'warning'}>{t(`land.state.${state}`)}</Badge></HintWrap>;
}

/** "Possible test data" until someone verifies the record. */
export function ReviewBadge({ tree }: { tree: Tree }) {
  const { t } = useT();
  if (tree.review?.status !== 'SUSPECTED') return null;
  return <HintWrap hint={t('land.review.badgeHint')}><Badge tone="unknown"><AlertTriangle className="h-3 w-3" /> {t('land.review.badge')}</Badge></HintWrap>;
}

/** People who planted or monitored any of these trees (the agent filter). */
function useTreeAgents(trees: Tree[]) {
  const lk = useLookups();
  return useMemo(() => {
    const ids = new Set<string>();
    for (const x of trees) { ids.add(x.createdBy); for (const v of x.visits) ids.add(v.by); }
    return [...ids].filter(Boolean).map((id) => ({ value: id, label: lk.user(id) })).sort((a, b) => a.label.localeCompare(b.label));
  }, [trees, lk]);
}

/** Tree monitoring (PRD I3 + Green Tracker changes 1, 3, 9): dashboard, register, map, test-data review. */
export function TreesPage() {
  const { t } = useT();
  const [tab, setTab] = usePageTab(TABS, 'list');
  const trees = useOrgRows(useLandStore((s) => s.trees));
  const removed = useOrgRows(useLandStore((s) => s.removedTrees));
  const [openId, open, close] = useDrawerParam();
  const current = trees.find((x) => x.id === openId);
  const suspected = trees.filter((x) => x.review?.status === 'SUSPECTED').length;
  return (
    <>
      <PageHeader eyebrow={t('nav.section.trees')} title={t('nav.trees')} description={t('pages.trees')} />
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[14px] font-medium', tab === k ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink')}>{t(`land.tTab.${k}`)}{k === 'review' && suspected > 0 && <span className="ml-1.5 rounded-full bg-unknown px-1.5 text-[11px] text-white dark:text-canvas">{suspected}</span>}</button>)}
      </div>
      {tab === 'insights' && <SafeSection label={t('land.tTab.insights')} message={t('land.calcFailed')} retryLabel={t('land.retry')}><TreeDashboard trees={trees} /></SafeSection>}
      {tab === 'list' && <TreeList trees={trees} onOpen={open} openId={openId} />}
      {tab === 'map' && <TreeMap trees={trees} onOpen={open} />}
      {tab === 'review' && <ReviewTab trees={trees} removed={removed} onOpen={open} />}
      {current && <TreeDrawer key={current.id} tree={current} onClose={close} />}
    </>
  );
}

function TreeDashboard({ trees }: { trees: Tree[] }) {
  const { t } = useT();
  const f = useFormat();
  const ll = useLandLookups();
  const lk = useLookups();
  const settings = useOrgSettings();
  const period = usePeriodLabel();
  const agents = useTreeAgents(trees);
  const allocations = useOrgRows(useLandStore((s) => s.allocations));
  const [species, setSpecies] = useState('');
  const [agent, setAgent] = useState('');
  const [round, setRound] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filter: MonitoringFilter = { from: from || undefined, to: to || undefined, agentUserId: agent || undefined, speciesId: species || undefined, round: round ? Number(round) : undefined };
  const s = useMemo(() => monitoringSummary(trees, settings, filter), [trees, settings, from, to, agent, species, round]); // eslint-disable-line react-hooks/exhaustive-deps
  // The charts follow the same scope as the figures: trees planted or monitored under the filters.
  const scoped = useMemo(() => {
    if (!agent && !round && !from && !to) return species ? trees.filter((x) => x.speciesId === species) : trees;
    const ids = new Set(s.rows.map((r) => r.tree.id));
    return trees.filter((x) => (!species || x.speciesId === species) && (ids.has(x.id) || (!round && (!agent || x.createdBy === agent) && (!from || x.plantedAt >= from) && (!to || x.plantedAt <= to))));
  }, [s, trees, species, agent, round, from, to]);
  const d = useMemo(() => treeDashboard(scoped, species ? allocations.filter((a) => a.speciesId === species) : allocations), [scoped, allocations, species]);
  const cohort = d.byCohort.slice(-10).map((c) => ({ label: f.date(`${c.key}-15`, 'MMM yy'), alive: c.alive, lost: c.planted - c.alive }));
  const select = 'h-10 rounded-ctl border border-line bg-surface px-3 text-[14px]';
  const filtered = !!(species || agent || round || from || to);
  const chosen = round ? s.periods.find((p) => p.round === Number(round)) : undefined;
  const summary = [round ? period(Number(round)) : t('land.allPeriods'), from || to ? `${from ? f.date(from) : '…'} – ${to ? f.date(to) : '…'}` : t('land.range.all'), agent ? lk.user(agent) : t('land.allAgents'), species ? ll.speciesName(species) : t('land.allSpecies')].join(' · ');
  const pct = (n: number) => (s.trees ? `${f.number(Math.round((n / s.trees) * 1000) / 10)}%` : '—');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3 shadow-soft">
        <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} label={t('land.dateRange')} />
        <select value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t('col.agent')} className={select}><option value="">{t('land.allAgents')}</option>{agents.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
        <select value={round} onChange={(e) => setRound(e.target.value)} aria-label={t('land.monitoringPeriod')} className={select}><option value="">{t('land.allPeriods')}</option>{settings.land.treeRoundDays.map((_, i) => <option key={i} value={i + 1}>{period(i + 1)}</option>)}</select>
        <select value={species} onChange={(e) => setSpecies(e.target.value)} aria-label={t('land.species')} className={select}><option value="">{t('land.allSpecies')}</option>{ll.species.map((x) => <option key={x.id} value={x.id}>{ll.speciesName(x.id)}</option>)}</select>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setSpecies(''); setAgent(''); setRound(''); setFrom(''); setTo(''); }}>{t('table.clearFilters')}</Button>}
      </div>
      <p className="text-[13px] text-muted" aria-live="polite">{t('land.showing', { what: summary })}</p>
      {filtered && s.trees === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
          {/* Why a period shows zero: no tree has reached it yet, trees are waiting for visits, or the filters exclude them. */}
          {chosen && !chosen.visits && !chosen.awaiting ? (
            <>
              <p className="text-[15px] font-semibold text-ink">{t('land.notReached', { period: period(chosen.round) })}</p>
              <p className="mt-1 text-[14px] text-muted">{t('land.notReachedHint', { from: chosen.fromDay })}</p>
            </>
          ) : (
            <>
              <p className="text-[15px] font-semibold text-ink">{chosen ? t('land.noPeriodRecords', { period: period(chosen.round) }) : t('land.noFilterRecords')}</p>
              <p className="mt-1 text-[14px] text-muted">{chosen && chosen.awaiting > 0 ? t('land.awaitingPeriod', { count: chosen.awaiting }) : t('land.tryWider')}</p>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="stat-strip grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={round ? t('land.treesMonitored') : t('land.treesInScope')} value={f.number(s.trees)} hint={t('land.visitsN', { n: f.number(s.visits) })} />
            <StatCard label={t('land.state.ALIVE')} value={f.number(s.alive)} hint={pct(s.alive)} />
            <StatCard label={t('land.state.DEAD')} value={f.number(s.dead)} hint={pct(s.dead)} />
            <StatCard label={t('land.state.NOT_FOUND')} value={f.number(s.notFound)} hint={pct(s.notFound)} />
            <StatCard label={t('land.disbursed')} value={f.number(d.disbursed)} hint={t('land.farmersN', { n: f.number(d.farmers) })} />
          </div>
          <section className="rounded-card border border-line bg-surface shadow-soft">
            <div className="border-b border-line px-5 py-4"><h3 className="text-[14px] font-semibold text-ink">{t('land.periodsTitle')}</h3><p className="text-[13px] text-muted">{t('land.periodsHint')}</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-[14px]">
                <thead><tr className="border-b border-line bg-canvas text-left text-[12px] text-label">{[t('land.monitoringPeriod'), t('land.window'), t('land.visits'), t('land.state.ALIVE'), t('land.state.DEAD'), t('land.state.NOT_FOUND'), t('land.visitDates'), t('land.awaiting')].map((h, i) => <th key={h} scope="col" className={cn('px-4 py-2.5 font-semibold', ((i >= 2 && i <= 5) || i === 7) && 'text-right')}>{h}</th>)}</tr></thead>
                <tbody>
                  {s.periods.filter((p) => !round || p.round === Number(round)).map((p) => (
                    <tr key={p.round} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-medium text-ink"><span className="flex items-center gap-2 whitespace-nowrap">{period(p.round)}<Badge tone={p.kind === 'PRIMARY' ? 'info' : 'neutral'}>{t(`land.periodKind.${p.kind}`)}</Badge></span></th>
                      <td className="px-4 py-2.5 text-body">{p.toDay != null ? t('land.windowDays', { from: p.fromDay, to: p.toDay }) : t('land.windowFrom', { from: p.fromDay })}</td>
                      {p.visits ? [p.visits, p.alive, p.dead, p.notFound].map((v, i) => <td key={i} className="tnum px-4 py-2.5 text-right">{f.number(v)}</td>) : <td colSpan={4} className="px-4 py-2.5 text-right text-muted">{t('land.noVisitsPeriod')}</td>}
                      <td className="whitespace-nowrap px-4 py-2.5 text-body">{p.firstAt ? `${f.date(p.firstAt, 'd MMM yy')} – ${f.date(p.lastAt!, 'd MMM yy')}` : '—'}</td>
                      <td className="tnum px-4 py-2.5 text-right">{p.awaiting ? <Badge tone="warning">{f.number(p.awaiting)}</Badge> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-card border border-line bg-surface p-5 shadow-soft"><h3 className="mb-3 text-[14px] font-semibold text-ink">{t('land.aliveByPeriod')}</h3>{s.periods.some((p) => p.visits) ? <StackedColumns data={s.periods.filter((p) => p.visits).map((p) => ({ label: period(p.round, true), alive: p.alive, dead: p.dead, notFound: p.notFound }))} series={[{ key: 'alive', label: t('land.state.ALIVE'), index: 2 }, { key: 'dead', label: t('land.state.DEAD'), index: 7 }, { key: 'notFound', label: t('land.state.NOT_FOUND'), index: 3 }]} format={(v) => f.number(v)} /> : <TabEmpty>{t('land.noVisits')}</TabEmpty>}</section>
            <section className="rounded-card border border-line bg-surface p-5 shadow-soft"><h3 className="mb-3 text-[14px] font-semibold text-ink">{t('land.survivalByCohort')}</h3>{cohort.length ? <StackedColumns data={cohort} series={[{ key: 'alive', label: t('land.state.ALIVE'), index: 2 }, { key: 'lost', label: t('land.lost'), index: -1 }]} format={(v) => f.number(v)} /> : <TabEmpty>{t('land.noTrees')}</TabEmpty>}</section>
            <section className="rounded-card border border-line bg-surface p-5 shadow-soft"><h3 className="mb-3 text-[14px] font-semibold text-ink">{t('land.survivalBySpecies')}</h3>{d.bySpecies.length ? <HBars data={d.bySpecies.map((x) => ({ label: ll.speciesName(x.key), value: x.survivalPct }))} format={(v) => `${f.number(v)}%`} /> : <TabEmpty>{t('land.noTrees')}</TabEmpty>}</section>
            <section className="rounded-card border border-line bg-surface p-5 shadow-soft"><h3 className="mb-3 text-[14px] font-semibold text-ink">{t('land.causes')}</h3>{d.causes.length ? <HBars data={d.causes.map(([k, v]) => ({ label: t(`land.cause.${k}`, { defaultValue: k }), value: v }))} format={(v) => f.number(v)} /> : <TabEmpty>{t('land.noDeaths')}</TabEmpty>}</section>
          </div>
        </>
      )}
    </div>
  );
}

function TreeList({ trees, onOpen, openId }: { trees: Tree[]; onOpen: (id: string) => void; openId: string | null }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const settings = useOrgSettings();
  const period = usePeriodLabel();
  const agents = useTreeAgents(trees);
  const plots = useOrgRows(useLandStore((s) => s.plots));
  const [q, setQ] = useState('');
  const [species, setSpecies] = useState('');
  const [state, setState] = useState('');
  const [round, setRound] = useState('');
  const [agent, setAgent] = useState('');
  const [view, setView] = useState<'all' | 'due' | 'dead' | 'issues'>('all');
  const [exporting, setExporting] = useState(false);
  const plotCode = useMemo(() => new Map(plots.map((p) => [p.id, p.code ?? ''])), [plots]);
  const inView = (x: Tree, v: typeof view) => v === 'all' || (v === 'due' ? treeDue(x, settings) != null : v === 'dead' ? x.state !== 'ALIVE' : x.issues.length > 0);
  const query = q.trim().toLowerCase();
  // "Monitored in" looks at every visit, not only the latest, so earlier periods keep their trees.
  const shown = trees.filter((x) => inView(x, view) && (!species || x.speciesId === species) && (!state || x.state === state)
    && (!round || (round === '0' ? x.visits.length === 0 : x.visits.some((v) => String(v.round) === round)))
    && (!agent || x.createdBy === agent || x.visits.some((v) => v.by === agent))
    && (!query || x.code.toLowerCase().includes(query) || ll.farmerName(x.farmerId).toLowerCase().includes(query)));
  const due = shown.filter((x) => treeDue(x, settings) != null).length;
  const count = (st: TreeState) => shown.filter((x) => x.state === st).length;
  const pct = (n: number) => (shown.length ? `${f.number(Math.round((n / shown.length) * 1000) / 10)}%` : '—');
  const columns = useMemo<ColumnDef<Tree, unknown>[]>(() => [
    { id: 'code', header: t('land.treeCode'), accessorKey: 'code', cell: (c) => <span className="flex items-center gap-1.5">{mono(c.getValue() as string)}<ReviewBadge tree={c.row.original} /></span> },
    { id: 'species', header: t('land.species'), accessorFn: (x) => ll.speciesName(x.speciesId) },
    { id: 'farmer', header: t('land.farmer'), accessorFn: (x) => ll.farmerName(x.farmerId) },
    { id: 'community', header: t('col.community'), accessorFn: (x) => lk.community(x.communityId) },
    { id: 'plot', header: t('land.plot'), accessorFn: (x) => (x.plotId ? plotCode.get(x.plotId) ?? '' : ''), cell: (c) => (c.getValue() ? mono(c.getValue() as string) : <span className="text-muted">{'—'}</span>) },
    { id: 'planted', header: t('land.plantedOn'), accessorKey: 'plantedAt', cell: (c) => f.date(c.getValue() as string) },
    { id: 'last', header: t('land.lastVisit'), accessorFn: (x) => x.lastVisitAt ?? '', cell: (c) => (c.getValue() ? f.date(c.getValue() as string) : <span className="text-muted">{'—'}</span>) },
    { id: 'round', header: t('land.lastPeriod'), accessorKey: 'round', cell: (c) => { const due = treeDue(c.row.original, settings); return <span className="flex items-center gap-1.5 whitespace-nowrap">{period(c.getValue() as number, true)}{due != null && <Badge tone="warning">{t('land.duePeriod', { period: period(due, true) })}</Badge>}</span>; } },
    { id: 'state', header: t('land.stateCol'), accessorKey: 'state', cell: (c) => <StateBadge state={c.getValue() as TreeState} /> },
    { id: 'height', header: t('land.height'), accessorFn: (x) => x.heightM ?? 0, cell: (c) => (c.row.original.state === 'ALIVE' && c.row.original.heightM ? `${f.number(c.row.original.heightM, { maximumFractionDigits: 2 })} m` : '—') },
    { id: 'health', header: t('land.health'), accessorFn: (x) => x.health ?? -1, cell: (c) => (c.row.original.health != null ? f.number(c.row.original.health) : '—') },
    { id: 'issues', header: t('land.issues'), accessorFn: (x) => x.issues.join(', '), cell: (c) => c.row.original.issues.map((i) => t(`land.issue.${i}`, { defaultValue: i })).join(', ') || '—' },
    { id: 'agent', header: t('col.agent'), accessorFn: (x) => lk.user(x.createdBy) },
  ], [t, f, lk, ll, settings, plotCode, period]);
  return (
    <>
      <SummaryStrip pageId="land.trees" note={t('summary.followsFilters')} cards={[
        { id: 'shown', label: t('summary.trees.shown'), value: f.number(shown.length), hint: t('summary.ofTotal', { n: f.number(trees.length) }), icon: TreeDeciduous, default: true },
        { id: 'alive', label: t('land.state.ALIVE'), value: f.number(count('ALIVE')), hint: pct(count('ALIVE')), default: true },
        { id: 'dead', label: t('land.state.DEAD'), value: f.number(count('DEAD')), hint: pct(count('DEAD')), default: true },
        { id: 'notFound', label: t('land.state.NOT_FOUND'), value: f.number(count('NOT_FOUND')), hint: pct(count('NOT_FOUND')), default: true },
        { id: 'due', label: t('summary.trees.due'), value: f.number(due), hint: t('summary.clickToFilter'), icon: CalendarClock, default: true, onClick: () => setView('due') },
        { id: 'issues', label: t('summary.trees.issues'), value: f.number(shown.filter((x) => x.issues.length > 0).length), hint: t('summary.clickToFilter'), onClick: () => setView('issues') },
        { id: 'monitored', label: t('summary.trees.monitored'), value: f.number(shown.filter((x) => x.visits.length > 0).length), hint: pct(shown.filter((x) => x.visits.length > 0).length) },
        { id: 'suspected', label: t('land.review.badge'), value: f.number(shown.filter((x) => x.review?.status === 'SUSPECTED').length), hint: t('summary.trees.suspectedHint') },
      ]} />
      <FilterBar search={q} onSearch={setQ} placeholder={t('land.searchTrees')}
        views={(['all', 'due', 'dead', 'issues'] as const).map((v) => ({ key: v, label: t(`land.tView.${v}`), active: view === v, onSelect: () => setView(v), count: trees.filter((x) => inView(x, v)).length }))}
        filters={[
          { key: 'species', label: t('land.species'), value: species, onChange: setSpecies, options: ll.species.map((s) => ({ value: s.id, label: ll.speciesName(s.id) })) },
          { key: 'state', label: t('land.stateCol'), value: state, onChange: setState, options: STATES.map((s) => ({ value: s, label: t(`land.state.${s}`) })) },
          { key: 'round', label: t('land.monitoredIn'), value: round, onChange: setRound, options: [{ value: '0', label: t('land.notMonitoredYet') }, ...settings.land.treeRoundDays.map((_, i) => ({ value: String(i + 1), label: period(i + 1) }))] },
          { key: 'agent', label: t('col.agent'), value: agent, onChange: setAgent, options: agents },
        ]}
        onClear={() => { setQ(''); setSpecies(''); setState(''); setRound(''); setAgent(''); setView('all'); }}
        extra={<PermissionGate permission="trees.export"><Button variant="secondary" onClick={() => setExporting(true)}><Download /> {t('land.exportMonitoring')}</Button></PermissionGate>} />
      <DataTable columns={columns} data={shown} onRowClick={(x) => onOpen(x.id)} activeId={openId} getRowId={(x) => x.id} empty={t('land.noTrees')} tableId="land.trees" initialHidden={['community', 'plot', 'planted', 'height', 'health', 'issues', 'agent']} />
      {exporting && <ExportDialog trees={shown} filters={{ agent, round, species }} onClose={() => setExporting(false)} />}
    </>
  );
}

/**
 * Export monitored trees (change 9): one row per monitoring visit in the date range, following the list's
 * filters, for internal and commission reporting. The range limit is the company setting (a year by default).
 */
function ExportDialog({ trees, filters, onClose }: { trees: Tree[]; filters: { agent: string; round: string; species: string }; onClose: () => void }) {
  const { t } = useT();
  const f = useFormat();
  const ll = useLandLookups();
  const lk = useLookups();
  const settings = useOrgSettings();
  const { orgId } = useActor();
  const period = usePeriodLabel();
  const max = settings.land.exportMaxDays;
  const [from, setFrom] = useState(new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const problem = exportRangeProblem(orgId, from, to);
  const rows = problem ? [] : monitoredTreeRows(trees, settings, { from, to, agentUserId: filters.agent || undefined, round: filters.round && filters.round !== '0' ? Number(filters.round) : undefined, speciesId: filters.species || undefined });
  const run = () => {
    try {
      downloadCsv(`monitored-trees-${from}-to-${to}.csv`,
        [t('land.treeCode'), t('land.species'), t('land.farmer'), t('col.community'), t('land.plantedOn'), t('land.monitoringPeriod'), t('land.visitDate'), t('land.monitoredBy'), t('land.stateCol'), t('land.heightM'), t('land.health'), t('land.causeOfDeath'), t('land.issues'), t('land.recordedOn'), t('land.photos')],
        rows.map(({ tree: x, v }) => [x.code, ll.speciesName(x.speciesId), ll.farmerName(x.farmerId), lk.community(x.communityId), x.plantedAt, period(v.round), v.at.slice(0, 10), lk.user(v.by), t(`land.state.${v.state}`), v.heightM ?? '', v.health ?? '', v.causeOfDeath ? t(`land.cause.${v.causeOfDeath}`, { defaultValue: v.causeOfDeath }) : '', v.issues.join('; '), v.device, v.photos.length]));
      toast.success(t('land.toast.exported', { count: rows.length }));
      onClose();
    } catch { toast.error(t('land.exportFailed')); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('land.exportMonitoredTrees')}</DialogTitle><DialogDescription>{t('land.exportMonitoredHint', { days: max })}</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('land.visitedFrom')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('land.visitedFrom')} /></Field>
          <Field label={t('land.visitedTo')} error={problem && problem !== 'rangeRequired' ? t(`land.error.${problem}`, { days: max }) : undefined}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('land.visitedTo')} /></Field>
        </div>
        {!problem && <p className="text-[14px] text-body" aria-live="polite">{rows.length ? t('land.exportVisits', { count: rows.length, trees: f.number(new Set(rows.map((r) => r.tree.id)).size) }) : t('land.exportNone')}</p>}
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={!!problem || !rows.length} onClick={run}><Download /> {t('common.export')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TreeMap({ trees, onOpen }: { trees: Tree[]; onOpen: (id: string) => void }) {
  const { t } = useT();
  const ll = useLandLookups();
  const settings = useOrgSettings();
  const period = usePeriodLabel();
  const plots = useOrgRows(useLandStore((s) => s.plots));
  const [species, setSpecies] = useState('');
  const [round, setRound] = useState('');
  const [showReview, setShowReview] = useState(false);
  const underReview = trees.filter((x) => x.review?.status === 'SUSPECTED').length;
  // Possible test records stay off the production map until someone verifies them.
  const shown = trees.filter((x) => (showReview || x.review?.status !== 'SUSPECTED') && (!species || x.speciesId === species) && (!round || x.visits.some((v) => String(v.round) === round)));
  const plotIds = new Set(shown.map((x) => x.plotId).filter(Boolean));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={species} onChange={(e) => setSpecies(e.target.value)} aria-label={t('land.species')} className="h-10 rounded-ctl border border-line bg-surface px-3 text-[14px]"><option value="">{t('land.allSpecies')}</option>{ll.species.map((s) => <option key={s.id} value={s.id}>{ll.speciesName(s.id)}</option>)}</select>
        <select value={round} onChange={(e) => setRound(e.target.value)} aria-label={t('land.monitoredIn')} className="h-10 rounded-ctl border border-line bg-surface px-3 text-[14px]"><option value="">{t('land.allPeriods')}</option>{settings.land.treeRoundDays.map((_, i) => <option key={i} value={i + 1}>{period(i + 1)}</option>)}</select>
        {underReview > 0 && <label className="flex items-center gap-2 text-[14px] text-body"><input type="checkbox" checked={showReview} onChange={(e) => setShowReview(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand))]" /> {t('land.review.showOnMap', { count: underReview })}</label>}
      </div>
      <LandMap ariaLabel={t('land.treeMap')} height={560}
        legend={[...STATES.map((s) => ({ label: t(`land.state.${s}`), color: STATE_COLOR[s] })), ...(showReview ? [{ label: t('land.review.badge'), color: REVIEW_COLOR }] : []), { label: t('land.plot'), color: '#6b7280' }]}
        shapes={plots.filter((p) => plotIds.has(p.id) && p.polygon.length >= 3).map((p) => ({ id: p.id, polygon: p.polygon, color: '#6b7280', label: p.code ?? '' }))}
        points={shown.map((x) => ({ id: x.id, lat: x.gps.lat, lng: x.gps.lng, color: x.review?.status === 'SUSPECTED' ? REVIEW_COLOR : STATE_COLOR[x.state], label: `${x.code} · ${ll.speciesName(x.speciesId)} · ${t(`land.state.${x.state}`)}`, onClick: () => onOpen(x.id) }))} />
    </div>
  );
}

/** Test-data review (change 3): flagged records are checked; only confirmed ones leave production, and can be restored. */
function ReviewTab({ trees, removed, onOpen }: { trees: Tree[]; removed: RemovedTree[]; onOpen: (id: string) => void }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const { orgId, userId } = useActor();
  const flagged = trees.filter((x) => x.review?.status === 'SUSPECTED');
  const [picked, setPicked] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const sel = picked.filter((id) => flagged.some((x) => x.id === id));
  const toggle = (id: string) => setPicked(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const scan = () => { const n = scanForTestData(orgId, userId ?? 'system'); toast.success(t('land.review.scanned', { count: n })); };
  const remove = () => {
    try {
      const n = removeTestTrees(orgId, sel, reason, userId ?? 'system');
      toast.success(t('land.review.removed', { count: n }));
      setPicked([]); setConfirming(false); setReason('');
    } catch (e) { toast.error(t(`land.error.${(e as Error).message}`, { defaultValue: (e as Error).message })); }
  };
  return (
    <div className="space-y-5">
      <section className="rounded-card border border-line bg-surface p-5 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl"><h3 className="text-[15px] font-semibold text-ink">{t('land.review.title')}</h3><p className="mt-1 text-[14px] text-muted">{t('land.review.hint')}</p></div>
          <PermissionGate permission="trees.edit"><Button variant="secondary" onClick={scan}><ScanSearch /> {t('land.review.scan')}</Button></PermissionGate>
        </div>
      </section>
      {flagged.length ? (
        <section className="rounded-card border border-line bg-surface shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <label className="flex items-center gap-2 text-[14px] font-medium text-ink"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={sel.length === flagged.length} onChange={(e) => setPicked(e.target.checked ? flagged.map((x) => x.id) : [])} /> {t('land.review.flaggedN', { count: flagged.length })}</label>
            <div className="flex flex-wrap gap-2">
              <PermissionGate permission="trees.edit"><Button size="sm" variant="secondary" disabled={!sel.length} onClick={() => { markGenuine(orgId, sel, userId ?? 'system'); toast.success(t('land.review.markedGenuine', { count: sel.length })); setPicked([]); }}><CheckCircle2 /> {t('land.review.genuine')}</Button></PermissionGate>
              <PermissionGate permission="trees.delete"><Button size="sm" variant="danger" disabled={!sel.length} onClick={() => setConfirming(true)}><Trash2 /> {t('land.review.remove')}</Button></PermissionGate>
            </div>
          </div>
          <ul className="divide-y divide-line">{flagged.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[14px]">
              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={sel.includes(x.id)} onChange={() => toggle(x.id)} aria-label={x.code} />
              <button type="button" onClick={() => onOpen(x.id)} className="min-w-0 flex-1 text-left">
                <span className="block font-mono font-medium text-ink">{x.code}</span>
                <span className="block text-[12px] text-muted">{`${ll.speciesName(x.speciesId)} · ${ll.farmerName(x.farmerId)} · ${lk.user(x.createdBy)} · ${f.date(x.plantedAt)} · ${x.gps.lat.toFixed(4)}, ${x.gps.lng.toFixed(4)}`}</span>
              </button>
              <span className="flex flex-wrap gap-1">{x.review!.reasons.map((r) => <Badge key={r} tone="unknown">{t(`land.review.reason.${r}`)}</Badge>)}</span>
            </li>
          ))}</ul>
        </section>
      ) : <TabEmpty>{t('land.review.none')}</TabEmpty>}
      {removed.length > 0 && (
        <section className="rounded-card border border-line bg-surface shadow-soft">
          <div className="border-b border-line px-4 py-3"><h3 className="text-[14px] font-semibold text-ink">{t('land.review.removedTitle', { count: removed.length })}</h3><p className="text-[13px] text-muted">{t('land.review.removedHint')}</p></div>
          <ul className="divide-y divide-line">{removed.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[14px]">
              <span><span className="block font-mono text-ink">{x.code}</span><span className="text-[12px] text-muted">{t('land.review.removedBy', { name: lk.user(x.removedBy), date: f.dateTime(x.removedAt), reason: x.removalReason })}</span></span>
              <PermissionGate permission="trees.delete"><Button size="sm" variant="ghost" onClick={() => { restoreRemovedTrees(orgId, [x.id], userId ?? 'system'); toast.success(t('land.review.restored', { code: x.code })); }}><RotateCcw /> {t('land.review.restore')}</Button></PermissionGate>
            </li>
          ))}</ul>
        </section>
      )}
      {confirming && (
        <Dialog open onOpenChange={(o) => !o && setConfirming(false)}>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('land.review.confirmTitle', { count: sel.length })}</DialogTitle><DialogDescription>{t('land.review.confirmHint')}</DialogDescription></DialogHeader>
            <Field label={t('land.review.reasonLabel')}><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('land.review.reasonPlaceholder')} aria-label={t('land.review.reasonLabel')} /></Field>
            <DialogFooter><Button variant="secondary" onClick={() => setConfirming(false)}>{t('common.cancel')}</Button><Button variant="danger" disabled={!reason.trim()} onClick={remove}><Trash2 /> {t('land.review.removeConfirm')}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function TreeDrawer({ tree: x, onClose }: { tree: Tree; onClose: () => void }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const settings = useOrgSettings();
  const period = usePeriodLabel();
  const plot = useLandStore((s) => s.plots.find((p) => p.id === x.plotId));
  const [visit, setVisit] = useState(false);
  const due = treeDue(x, settings);
  return (
    <>
      <DetailDrawer open onClose={onClose} title={x.code} subtitle={`${ll.speciesName(x.speciesId)} · ${ll.farmerName(x.farmerId)} · ${lk.community(x.communityId)}`}
        badges={<><StateBadge state={x.state} /><ReviewBadge tree={x} />{due != null && <Badge tone="warning">{t('land.duePeriod', { period: period(due, true) })}</Badge>}</>}
        actions={x.state === 'ALIVE' ? <PermissionGate permission="trees.edit"><Button size="sm" onClick={() => setVisit(true)}><ClipboardCheck /> {t('land.recordVisit')}</Button></PermissionGate> : undefined}
        tabs={[
          {
            key: 'overview', label: t('land.tab.overview'), content: (
              <div className="space-y-5">
                {x.review?.status === 'SUSPECTED' && <p className="rounded-ctl border border-line bg-canvas px-3 py-2.5 text-[13px] text-body">{t('land.review.drawerNote', { reasons: x.review.reasons.map((r) => t(`land.review.reason.${r}`)).join(', ') })}</p>}
                <Facts items={[
                  [t('land.plantedOn'), f.date(x.plantedAt)], [t('land.plot'), plot?.code ?? '—'],
                  [t('land.height'), x.heightM ? `${f.number(x.heightM, { maximumFractionDigits: 2 })} m` : '—'], [t('land.health'), x.health != null ? f.number(x.health) : '—'],
                  [t('land.lastPeriod'), period(x.round)], [t('land.lastVisit'), x.lastVisitAt ? f.dateTime(x.lastVisitAt) : '—'],
                  [t('land.issues'), x.issues.map((i) => t(`land.issue.${i}`, { defaultValue: i })).join(', ') || '—'], [t('land.gps'), `${x.gps.lat.toFixed(5)}, ${x.gps.lng.toFixed(5)}`],
                ]} />
                <LandMap ariaLabel={x.code} height={240} shapes={plot && plot.polygon.length >= 3 ? [{ id: plot.id, polygon: plot.polygon, color: '#6b7280', label: plot.code ?? '' }] : []} points={[{ id: x.id, lat: x.gps.lat, lng: x.gps.lng, color: STATE_COLOR[x.state], label: x.code }]} />
              </div>
            ),
          },
          {
            key: 'visits', label: t('land.tab.visits'), count: x.visits.length, content: x.visits.length ? (
              <ol className="space-y-2">{[...x.visits].reverse().map((v) => (
                <li key={v.id} className="rounded-ctl border border-line px-3 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2"><StateBadge state={v.state} /><span className="font-medium text-ink">{period(v.round)}</span><span className="text-muted">{`${f.dateTime(v.at)} · ${lk.user(v.by)} · ${t(`people.device.${v.device}`)}`}</span></div>
                  <div className="mt-1 text-body">{[v.heightM ? `${f.number(v.heightM, { maximumFractionDigits: 2 })} m` : '', v.health != null && v.state === 'ALIVE' ? t('land.healthN', { n: v.health }) : '', v.causeOfDeath ? t('land.causeOf', { cause: t(`land.cause.${v.causeOfDeath}`, { defaultValue: v.causeOfDeath }) }) : '', v.issues.map((i) => t(`land.issue.${i}`, { defaultValue: i })).join(', ')].filter(Boolean).join(' · ')}</div>
                  {v.photos.length > 0 && <div className="mt-1 text-[12px] text-muted">{v.photos.join(', ')}</div>}
                </li>
              ))}</ol>
            ) : <TabEmpty>{t('land.noVisits')}</TabEmpty>,
          },
        ]} />
      {visit && <VisitDialog tree={x} onClose={() => setVisit(false)} />}
    </>
  );
}

/** Web visit form, the same fields as the species form on the phone (alive / dead logic). */
export function VisitDialog({ tree: x, onClose }: { tree: Tree; onClose: () => void }) {
  const { t } = useT();
  const { userId } = useActor();
  const period = usePeriodLabel();
  const [state, setState] = useState<TreeState>('ALIVE');
  const [height, setHeight] = useState(String(x.heightM ?? ''));
  const [rating, setRating] = useState(4);
  const [issues, setIssues] = useState<string[]>([]);
  const [cause, setCause] = useState('');
  const [photo, setPhoto] = useState<string>();
  const invalid = !photo || (state === 'DEAD' && !cause) || (state === 'ALIVE' && !(Number(height) > 0));
  const save = () => {
    recordTreeVisit(x.id, { state, heightM: state === 'ALIVE' ? Number(height) : undefined, rating, issues, causeOfDeath: state === 'DEAD' ? cause : undefined, photos: [photo!], actorId: userId ?? 'system', device: 'web' });
    toast.success(t('land.toast.visit', { code: x.code, state: t(`land.state.${state}`) }));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('land.visitTitle', { code: x.code })}</DialogTitle><DialogDescription>{period(x.round + 1)}</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('land.stateCol')}>{STATES.map((s) => <button key={s} type="button" role="radio" aria-checked={state === s} onClick={() => setState(s)} className={cn('rounded-ctl border px-2 py-2.5 text-[14px] font-medium', state === s ? 'border-brand bg-brand-soft text-ink' : 'border-line text-body')}>{t(`land.state.${s}`)}</button>)}</div>
          {state === 'ALIVE' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('land.heightM')}><Input type="number" step="0.05" value={height} onChange={(e) => setHeight(e.target.value)} aria-label={t('land.heightM')} /></Field>
                <Field label={t('land.rating')}><select value={rating} onChange={(e) => setRating(Number(e.target.value))} aria-label={t('land.rating')} className="h-ctl w-full rounded-ctl border border-line bg-surface px-3 text-[14px]">{[1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{'★'.repeat(r)}</option>)}</select></Field>
              </div>
              <fieldset><legend className="mb-2 text-[13px] font-semibold text-label">{t('land.issues')}</legend><div className="flex flex-wrap gap-2">{ISSUES.map((i) => <button key={i} type="button" aria-pressed={issues.includes(i)} onClick={() => setIssues(issues.includes(i) ? issues.filter((y) => y !== i) : [...issues, i])} className={cn('rounded-chip border px-3 py-1.5 text-[13px]', issues.includes(i) ? 'border-brand bg-brand-soft text-ink' : 'border-line text-body')}>{t(`land.issue.${i}`)}</button>)}</div></fieldset>
            </>
          )}
          {state === 'DEAD' && <Field label={t('land.causeOfDeath')}><select value={cause} onChange={(e) => setCause(e.target.value)} aria-label={t('land.causeOfDeath')} className="h-ctl w-full rounded-ctl border border-line bg-surface px-3 text-[14px]"><option value="">{t('land.pickCause')}</option>{CAUSES.map((c) => <option key={c} value={c}>{t(`land.cause.${c}`)}</option>)}</select></Field>}
          <FilePick label={t('land.photo')} value={photo} onChange={setPhoto} sample="tree.jpg" />
        </div>
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={invalid} onClick={save}>{t('common.save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { CAUSES, ISSUES };
