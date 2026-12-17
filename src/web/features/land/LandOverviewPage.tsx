import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, BadgeCheck, CalendarClock, CheckCircle2, ChevronRight, CloudSun, FileText, Leaf, Map as MapIcon, MapPinned, Repeat, Sprout, Trees } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Donut, Sparkline, StackedColumns } from '@/components/charts/charts';
import { Tip } from '@/components/ui/tooltip';
import { routeByKey } from '@/app/routes';
import { nurseryTotals, plotsDueMonitoring, projectStats, seedlingStock, treeDashboard, treesDue } from '@/services/landService';
import { cn } from '@/lib/utils';
import { useLandStore } from '@/stores/landStore';
import { useActor, useFormat, useOrgRows, useRouteAccessFn, useT } from '@/stores/hooks';
import { useLookups } from '@/web/features/people/shared';
import { CHECK_COLOR, LandMap, plotShape, useArea, useLandLookups } from './shared';

/** One card on the overview: title, one-line description, optional link to the full page. */
function Panel({ title, desc, to, linkLabel, className, children }: { title: string; desc?: string; to?: string; linkLabel?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-card border border-line bg-surface p-5 shadow-soft lg:p-6', className)} aria-label={title}>
      <header className="mb-5 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          {desc && <p className="mt-0.5 text-[12px] text-muted">{desc}</p>}
        </div>
        {to && linkLabel && <Link to={to} className="shrink-0 rounded-chip text-[12px] font-medium text-brand hover:underline">{linkLabel}</Link>}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const MONTHS = 12;

/**
 * Trees & land overview: one page that answers "how are our trees and land doing?" — key figures,
 * the seedling-to-tree pipeline, what needs attention, survival over time, plot compliance, a map,
 * species, nurseries and carbon projects. Every block links to the page that has the detail.
 */
export function LandOverviewPage() {
  const { t } = useT();
  const f = useFormat();
  const navigate = useNavigate();
  const { orgId } = useActor();
  const ll = useLandLookups();
  const lk = useLookups();
  const area = useArea();
  const access = useRouteAccessFn();
  const can = (key: string) => access(routeByKey(key)) === 'ok';

  const trees = useOrgRows(useLandStore((s) => s.trees));
  const plots = useOrgRows(useLandStore((s) => s.plots));
  const nurseries = useOrgRows(useLandStore((s) => s.nurseries));
  const allocations = useOrgRows(useLandStore((s) => s.allocations));
  const lots = useOrgRows(useLandStore((s) => s.lots));
  const projects = useOrgRows(useLandStore((s) => s.projects));
  const statements = useOrgRows(useLandStore((s) => s.statements));

  const d = useMemo(() => treeDashboard(trees, allocations), [trees, allocations]);
  // The services read the stores directly; the store rows above are the dependencies that make them re-run.
  const stock = useMemo(() => seedlingStock(orgId), [orgId, lots, allocations, trees, nurseries]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = useMemo(() => ({ trees: treesDue(orgId).length, plots: plotsDueMonitoring(orgId).length }), [orgId, trees, plots]); // eslint-disable-line react-hooks/exhaustive-deps

  // Last 12 planting months, oldest first.
  const months = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    for (let i = MONTHS - 1; i >= 0; i--) out.push(new Date(now.getFullYear(), now.getMonth() - i, 15).toISOString().slice(0, 7));
    return out;
  }, []);
  const cohort = new Map(d.byCohort.map((c) => [c.key, c]));
  const plantedTrend = months.map((m) => cohort.get(m)?.planted ?? 0);
  const survivalTrend = months.map((m) => cohort.get(m)?.survivalPct ?? 0).filter((_, i) => plantedTrend[i]! > 0);
  const columns = months.map((m) => ({ label: f.date(`${m}-15`, 'MMM'), alive: cohort.get(m)?.alive ?? 0, lost: (cohort.get(m)?.planted ?? 0) - (cohort.get(m)?.alive ?? 0) }));

  const checks = { CLEAR: 0, RISK: 0, NOT_CHECKED: 0 };
  for (const p of plots) checks[p.check?.result ?? 'NOT_CHECKED']++;
  const areaHa = plots.reduce((s, p) => s + p.areaHa, 0);
  const plotFarmers = new Set(plots.map((p) => p.farmerId)).size;
  const invalid = plots.filter((p) => p.validation && !p.validation.ok).length;

  const sum = (k: keyof (typeof stock)[number]) => stock.reduce((s, x) => s + (x[k] as number), 0);
  const pipeline = [
    { key: 'inNursery', value: sum('inNursery'), to: '/app/nurseries' },
    { key: 'sourced', value: sum('sourced'), to: '/app/seedlings' },
    { key: 'withAgents', value: sum('withAgents'), to: '/app/seedlings' },
    { key: 'withFarmers', value: sum('allocated'), to: '/app/seedlings' },
    { key: 'planted', value: sum('planted'), to: '/app/trees' },
    { key: 'alive', value: sum('alive'), to: '/app/trees' },
  ];
  const pipeMax = Math.max(1, ...pipeline.map((p) => p.value));

  const active = projects.filter((p) => p.status === 'ACTIVE').map((p) => ({ p, s: projectStats(p, trees) }));
  const co2Year = active.reduce((s, x) => s + x.s.tPerYear, 0);
  const co2ToDate = active.reduce((s, x) => s + x.s.tToDate, 0);

  const now = Date.now();
  const overdueRounds = nurseries.flatMap((n) => n.rounds.filter((r) => !r.doneAt && new Date(r.dueDate).getTime() < now)).length;
  const pendingTransfers = allocations.filter((a) => a.kind === 'TO_COMPANY' && a.consent?.status === 'PENDING').length;
  const draftDds = statements.filter((s) => s.status === 'DRAFT').length;

  type Tone = 'danger' | 'warning' | 'info';
  const attention = ([
    can('plots') && checks.RISK > 0 && { key: 'risk', tone: 'danger', icon: AlertTriangle, count: checks.RISK, to: '/app/plots' },
    can('trees') && due.trees > 0 && { key: 'treesDue', tone: 'warning', icon: CalendarClock, count: due.trees, to: '/app/trees?tab=list' },
    can('plots') && checks.NOT_CHECKED > 0 && { key: 'notChecked', tone: 'warning', icon: MapPinned, count: checks.NOT_CHECKED, to: '/app/plots' },
    can('plots') && invalid > 0 && { key: 'invalid', tone: 'warning', icon: MapIcon, count: invalid, to: '/app/plots' },
    can('plots') && due.plots > 0 && { key: 'plotsDue', tone: 'info', icon: CalendarClock, count: due.plots, to: '/app/plots' },
    can('nurseries') && overdueRounds > 0 && { key: 'rounds', tone: 'warning', icon: Sprout, count: overdueRounds, to: '/app/nurseries' },
    can('seedlings') && pendingTransfers > 0 && { key: 'transfers', tone: 'info', icon: Repeat, count: pendingTransfers, to: '/app/seedlings' },
    can('eudr') && draftDds > 0 && { key: 'dds', tone: 'info', icon: FileText, count: draftDds, to: '/app/eudr' },
  ].filter(Boolean) as { key: string; tone: Tone; icon: LucideIcon; count: number; to: string }[]);
  const toneCls: Record<Tone, string> = { danger: 'bg-danger/10 text-danger', warning: 'bg-warning/10 text-warning', info: 'bg-info/10 text-info' };

  const kpis: { key: string; route: string; icon: LucideIcon; value: string; sub: string; trend?: number[] }[] = [
    { key: 'planted', route: 'trees', icon: Trees, value: f.number(d.planted), sub: t('landOv.kpiSub.planted', { farmers: f.number(d.farmers) }), trend: plantedTrend },
    { key: 'survival', route: 'trees', icon: Leaf, value: `${f.number(d.alivePct)}%`, sub: t('landOv.kpiSub.survival', { dead: f.number(d.dead), nf: f.number(d.notFound) }), trend: survivalTrend },
    { key: 'area', route: 'plots', icon: MapIcon, value: area(areaHa), sub: t('landOv.kpiSub.area', { plots: f.number(plots.length), farmers: f.number(plotFarmers) }) },
    { key: 'eudr', route: 'eudr', icon: BadgeCheck, value: `${f.number(pct(checks.CLEAR, plots.length))}%`, sub: t('landOv.kpiSub.eudr', { risk: f.number(checks.RISK), nc: f.number(checks.NOT_CHECKED) }) },
    { key: 'seedlings', route: 'seedlings', icon: Sprout, value: f.number(sum('unassigned') + sum('inNursery') + sum('withAgents')), sub: t('landOv.kpiSub.seedlings', { nursery: f.number(sum('inNursery')), agents: f.number(sum('withAgents')) }) },
    { key: 'co2', route: 'carbon', icon: CloudSun, value: `${f.number(co2Year, { maximumFractionDigits: 1 })} t`, sub: t('landOv.kpiSub.co2', { total: f.number(co2ToDate, { maximumFractionDigits: 1 }), projects: f.number(active.length) }) },
  ];
  const shownKpis = kpis.filter((k) => can(k.route));

  const bySpecies = d.bySpecies.map((x) => {
    const alive = trees.filter((tr) => tr.speciesId === x.key && tr.state === 'ALIVE' && tr.heightM);
    return { ...x, name: ll.speciesName(x.key), height: alive.length ? alive.reduce((s, tr) => s + (tr.heightM ?? 0), 0) / alive.length : 0 };
  }).sort((a, b) => b.planted - a.planted);

  return (
    <>
      <PageHeader eyebrow={t('nav.section.trees')} title={t('nav.landOverview')} description={t('pages.landOverview')} />
      <div className="space-y-5">
        {/* Key figures */}
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line shadow-soft sm:grid-cols-2 xl:grid-cols-3" data-tour="stat">
          {shownKpis.map((k) => (
            <button key={k.key} type="button" onClick={() => navigate(routeByKey(k.route).path)} className="group flex min-h-[140px] flex-col bg-surface p-5 text-left transition-colors hover:bg-subtle focus-visible:relative lg:p-6">
              <span className="flex w-full items-center gap-2 text-[13px] font-medium text-muted">
                <k.icon className="h-3.5 w-3.5" aria-hidden="true" />
                <Tip label={t(`landOv.kpiHint.${k.key}`)}><span className="cursor-help underline decoration-muted/70 decoration-dotted underline-offset-[3px]">{t(`landOv.kpi.${k.key}`)}</span></Tip>
                <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              </span>
              <span className="mt-3 flex items-end justify-between gap-4">
                <span className="min-w-0">
                  <span className="tnum block text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink">{k.value}</span>
                  <span className="tnum mt-2.5 block text-[12px] text-muted">{k.sub}</span>
                </span>
                {k.trend && <Sparkline values={k.trend} className="mb-0.5 w-24 shrink-0" />}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {/* Seedling to tree pipeline */}
          <Panel className="lg:col-span-2" title={t('landOv.pipeline')} desc={t('landOv.pipelineDesc')}>
            <ol className="space-y-3">
              {pipeline.map((p, i) => {
                // Only the last two steps follow on from the one above (planted of given, alive of planted).
                const prev = p.key === 'planted' || p.key === 'alive' ? pipeline[i - 1]!.value : 0;
                return (
                  <li key={p.key}>
                    <Link to={p.to} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded-ctl text-[13px] sm:grid-cols-[minmax(0,11rem)_1fr_auto]">
                      <Tip label={t(`landOv.stageHint.${p.key}`)}><span className="truncate text-body group-hover:text-ink">{t(`landOv.stage.${p.key}`)}</span></Tip>
                      <span className="h-2 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
                        <span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(p.value ? 2 : 0, (p.value / pipeMax) * 100)}%`, opacity: 0.45 + (i / (pipeline.length - 1)) * 0.55 }} />
                      </span>
                      <span className="flex min-w-[7.5rem] items-baseline justify-end gap-2">
                        <span className="tnum font-semibold text-ink">{f.number(p.value)}</span>
                        <span className="tnum w-12 text-right text-[12px] text-muted">{prev > 0 ? `${f.number(Math.round((p.value / prev) * 100))}%` : ''}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-[12px] text-muted">{t('landOv.pipelineNote')}</p>
          </Panel>

          {/* Needs attention */}
          <Panel title={t('landOv.attention')} desc={t('landOv.attentionDesc')}>
            {attention.length ? (
              <ul className="-mx-2 space-y-0.5">
                {attention.map((a) => (
                  <li key={a.key}>
                    <Link to={a.to} className="group flex items-center gap-3 rounded-ctl px-2 py-2 transition-colors hover:bg-subtle">
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-ctl', toneCls[a.tone])}><a.icon className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink">{t(`landOv.alert.${a.key}`, { count: a.count })}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex flex-col items-center gap-2 py-8 text-center text-[13px] text-muted"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />{t('landOv.allClear')}</p>
            )}
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Panel className="lg:col-span-2" title={t('landOv.byMonth')} desc={t('landOv.byMonthDesc')} to="/app/trees" linkLabel={t('landOv.openTrees')}>
            <StackedColumns data={columns} series={[{ key: 'alive', label: t('land.state.ALIVE'), index: 2 }, { key: 'lost', label: t('landOv.lost'), index: -1 }]} format={(v) => f.number(v)} />
          </Panel>
          {can('plots') && (
            <Panel title={t('landOv.compliance')} desc={t('landOv.complianceDesc')} to="/app/plots" linkLabel={t('landOv.openPlots')}>
              <Donut
                data={[{ label: t('land.check.CLEAR'), value: checks.CLEAR, index: 0, color: CHECK_COLOR.CLEAR }, { label: t('land.check.RISK'), value: checks.RISK, index: 5, color: CHECK_COLOR.RISK }, { label: t('land.check.NOT_CHECKED'), value: checks.NOT_CHECKED, index: 3, color: CHECK_COLOR.NOT_CHECKED }]}
                format={(v) => f.number(v)}
                center={<><span className="tnum text-[24px] font-semibold leading-none text-ink">{`${f.number(pct(checks.CLEAR, plots.length))}%`}</span><span className="mt-1 text-[11px] text-muted">{t('landOv.clearShort')}</span></>}
              />
            </Panel>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {can('plots') && (
            <Panel className="lg:col-span-2" title={t('landOv.map')} desc={t('landOv.mapDesc')} to="/app/plots?tab=map" linkLabel={t('landOv.openMap')}>
              <LandMap ariaLabel={t('landOv.map')} height={340}
                legend={[{ label: t('land.check.CLEAR'), color: CHECK_COLOR.CLEAR }, { label: t('land.check.RISK'), color: CHECK_COLOR.RISK }, { label: t('land.check.NOT_CHECKED'), color: CHECK_COLOR.NOT_CHECKED }]}
                shapes={plots.filter((p) => p.polygon.length >= 3).map((p) => plotShape(p, `${p.code ?? ''} · ${ll.farmerName(p.farmerId)} · ${area(p.areaHa)}`, () => navigate(`/app/plots?open=${p.id}`)))} />
            </Panel>
          )}
          <Panel title={t('landOv.species')} desc={t('landOv.speciesDesc')}>
            {bySpecies.length ? (
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[12px] text-muted">
                    <th scope="col" className="pb-2 font-medium">{t('land.species')}</th>
                    <th scope="col" className="pb-2 text-right font-medium">{t('land.planted')}</th>
                    <th scope="col" className="pb-2 text-right font-medium"><Tip label={t('landOv.survivalHint')}><span className="cursor-help underline decoration-muted/70 decoration-dotted underline-offset-[3px]">{t('land.survivalPct')}</span></Tip></th>
                    <th scope="col" className="pb-2 text-right font-medium"><Tip label={t('landOv.heightHint')}><span className="cursor-help underline decoration-muted/70 decoration-dotted underline-offset-[3px]">{t('land.height')}</span></Tip></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bySpecies.map((s) => (
                    <tr key={s.key}>
                      <td className="py-2.5 pr-2 text-ink">{s.name}</td>
                      <td className="tnum py-2.5 text-right text-body">{f.number(s.planted)}</td>
                      <td className="py-2.5 text-right">
                        <span className="inline-flex items-center justify-end gap-2">
                          <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-canvas sm:block" aria-hidden="true"><span className={cn('block h-full rounded-full', s.survivalPct >= 80 ? 'bg-success' : s.survivalPct >= 60 ? 'bg-warning' : 'bg-danger')} style={{ width: `${s.survivalPct}%` }} /></span>
                          <span className="tnum w-12 text-ink">{`${f.number(s.survivalPct)}%`}</span>
                        </span>
                      </td>
                      <td className="tnum py-2.5 text-right text-body">{s.height ? `${f.number(s.height, { maximumFractionDigits: 2 })} m` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="py-8 text-center text-[13px] text-muted">{t('land.noTrees')}</p>}
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {can('nurseries') && (
            <Panel title={t('landOv.nurseries')} desc={t('landOv.nurseriesDesc')} to="/app/nurseries" linkLabel={t('landOv.openNurseries')}>
              {nurseries.length ? (
                <ul className="-mx-2">
                  {nurseries.slice(0, 6).map((n) => {
                    // Same rate as the Nurseries page and drawer: germinated ÷ potted (not ÷ poly bags sown).
                    const germPct = nurseryTotals(n).germinationPct;
                    const ready = n.batches.reduce((s, b) => s + Math.max(0, b.alive - b.disbursed), 0);
                    const next = n.rounds.filter((r) => !r.doneAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
                    const late = next && new Date(next.dueDate).getTime() < now;
                    return (
                      <li key={n.id}>
                        <Link to={`/app/nurseries?open=${n.id}`} className="flex items-center gap-3 rounded-ctl px-2 py-2.5 transition-colors hover:bg-subtle">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-ctl bg-brand-soft text-brand"><Sprout className="h-4 w-4" aria-hidden="true" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-ink">{n.name}</span>
                            <span className="block truncate text-[12px] text-muted">{`${lk.community(n.communityId)} · ${t('landOv.germination', { pct: f.number(germPct) })}`}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="tnum block text-[13px] font-semibold text-ink">{f.number(ready)}</span>
                            <span className={cn('block text-[12px]', late ? 'font-medium text-danger' : 'text-muted')}>{next ? (late ? t('landOv.roundLate') : t('landOv.roundDue', { date: f.date(next.dueDate) })) : t('landOv.readySeedlings')}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="py-8 text-center text-[13px] text-muted">{t('landOv.noNurseries')}</p>}
            </Panel>
          )}
          {can('carbon') && (
            <Panel title={t('landOv.carbon')} desc={t('landOv.carbonDesc')} to="/app/carbon" linkLabel={t('landOv.openCarbon')}>
              {active.length ? (
                <ul className="space-y-4">
                  {active.map(({ p, s }) => {
                    const target = p.speciesTargets.reduce((x, y) => x + y.target, 0);
                    const progress = target ? Math.min(100, Math.round((s.trees / target) * 100)) : 0;
                    return (
                      <li key={p.id}>
                        <Link to={`/app/carbon?open=${p.id}`} className="group block rounded-ctl">
                          <span className="flex items-baseline justify-between gap-3 text-[13px]">
                            <span className="truncate font-medium text-ink group-hover:text-brand">{p.name}</span>
                            <span className="tnum shrink-0 text-muted">{t('landOv.co2Line', { t: f.number(s.tPerYear, { maximumFractionDigits: 1 }) })}</span>
                          </span>
                          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-canvas" role="meter" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={p.name}><span className="block h-full rounded-full bg-brand" style={{ width: `${progress}%` }} /></span>
                          <span className="tnum mt-1.5 block text-[12px] text-muted">{t('landOv.projectLine', { trees: f.number(s.trees), target: f.number(target), survival: f.number(s.survivalPct) })}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="py-8 text-center text-[13px] text-muted">{t('landOv.noProjects')}</p>}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
