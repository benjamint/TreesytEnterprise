import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRightLeft, Download, Info, Minus, PackageX, Receipt, RotateCcw, Search, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SeedlingAllocation, SeedlingLot, SeedlingPayment } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PermissionGate } from '@/components/shared/Gates';
import { DataTable, downloadCsv } from '@/components/shared/DataTable';
import { FilePick } from '@/components/shared/FilePick';
import { Field } from '@/components/shared/Field';
import { DetailDrawer, Facts, FilterBar, useDrawerParam } from '@/components/shared/ListKit';
import { adjustAssignment, attachPayment, commissionSummary, exportRangeProblem, heldCodes, lotHistory, monitoredSeedlingRows, moveToAgent, releaseSeedlings, traceSeedling, type ReleaseKind } from '@/services/greenTracker';
import { cn } from '@/lib/utils';
import { useLandStore } from '@/stores/landStore';
import { useActor, useCan, useCurrentOrg, useFormat, useOrgRows, useOrgSettings, useT } from '@/stores/hooks';
import { useLookups } from '@/web/features/people/shared';
import { useLandLookups } from './shared';

const today = () => new Date().toISOString().slice(0, 10);
const select = 'h-ctl w-full rounded-ctl border border-line bg-surface px-3 text-[14px] text-ink';
export const PAY_METHODS: SeedlingPayment['method'][] = ['MOBILE_MONEY', 'CASH', 'BANK', 'OTHER'];

/** The interim inventory rules (an open decision in the PRD), shown wherever seedlings change hands. */
export function InventoryRulesNote() {
  const { t } = useT();
  return (
    <details className="rounded-ctl border border-line bg-canvas px-3 py-2 text-[13px] text-body">
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-ink"><Info className="h-4 w-4 text-muted" aria-hidden /> {t('land.rules.title')}</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">{['RETURNED', 'RECALLED', 'DAMAGED', 'UNASSIGNED', 'ADJUSTED', 'MOVED'].map((k) => <li key={k}>{t(`land.rules.${k}`)}</li>)}</ul>
    </details>
  );
}

/** Change 4: type a seedling code to see where it came from and everything that happened to it. */
export function TracePanel() {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const { orgId } = useActor();
  useLandStore((s) => s.movements);
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const r = code ? traceSeedling(orgId, code) : undefined;
  const who = (d: Record<string, unknown>) => [d.agentId ? lk.agent(String(d.agentId)) : '', d.farmerId ? ll.farmerName(String(d.farmerId)) : '', d.buyer ? String(d.buyer) : '', d.toAgentId ? `→ ${lk.agent(String(d.toAgentId))}` : '', d.reason ? String(d.reason) : ''].filter(Boolean).join(' · ');
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-soft">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setCode(q.trim()); }}>
        <div className="min-w-[220px] flex-1"><Field label={t('land.trace.label')}><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('land.trace.placeholder')} aria-label={t('land.trace.label')} /></Field></div>
        <Button type="submit" variant="secondary" disabled={!q.trim()}><Search /> {t('land.trace.go')}</Button>
      </form>
      {code && !r && <p className="mt-3 text-[14px] text-muted" role="status">{t('land.trace.notFound', { code })}</p>}
      {r && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[15px] font-semibold text-ink">{r.code}</span><Badge tone={r.status === 'PLANTED' ? 'success' : r.status === 'DAMAGED' ? 'danger' : r.status === 'RETURNED' ? 'warning' : 'info'}>{t(`land.trace.status.${r.status}`)}</Badge></div>
          <Facts items={[
            [t('land.trace.origin'), r.originKnown ? (r.nursery ? `${r.nursery.name} · ${r.batch?.number ?? t('land.sourceUnavailable')}` : r.lot.supplierName ?? '') : t('land.sourceUnavailable')],
            [t('land.lot'), `${r.lot.number} · ${t(`land.lotSource.${r.lot.source}`)}`],
            [t('land.species'), ll.speciesName(r.lot.speciesId)], [t('land.receivedAt'), f.date(r.lot.receivedAt)],
          ]} />
          <ol className="space-y-1.5 border-l border-line pl-4 text-[13px]">
            {r.steps.map((s, i) => <li key={i}><span className="text-muted">{f.date(s.at)}</span> · <span className="font-medium text-ink">{t(`land.trace.step.${s.kind}`, s.detail)}</span>{who(s.detail) && <span className="text-body">{` · ${who(s.detail)}`}</span>}{s.by && <span className="text-muted">{` · ${lk.user(s.by)}`}</span>}</li>)}
          </ol>
        </div>
      )}
    </section>
  );
}

/** Change 5: assignments that are still held (by agents or buyers), with every quantity change kept. */
export function DisbursementTab() {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const rows = useOrgRows(useLandStore((s) => s.allocations));
  const movements = useOrgRows(useLandStore((s) => s.movements));
  const [openId, open, close] = useDrawerParam();
  const [species, setSpecies] = useState('');
  const [kind, setKind] = useState('');
  const [agent, setAgent] = useState('');
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const list = rows.filter((a) => (!query || (a.kind === 'TO_BUYER' ? a.buyer?.name ?? '' : lk.agent(a.agentId)).toLowerCase().includes(query)) && (a.kind === 'TO_AGENT' || a.kind === 'TO_BUYER') && (!species || a.speciesId === species) && (!kind || a.kind === kind) && (!agent || a.agentId === agent)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const stats = useMemo(() => new Map(list.map((a) => {
    const mv = movements.filter((m) => m.allocationId === a.id);
    const sum = (k: string) => mv.filter((m) => m.kind === k).reduce((s, m) => s + m.quantity, 0);
    const held = heldCodes(a, rows).length;
    return [a.id, { held, given: a.kind === 'TO_AGENT' ? a.quantity - held : 0, returned: sum('RETURNED') + sum('RECALLED') + sum('UNASSIGNED'), damaged: sum('DAMAGED'), moved: sum('MOVED'), picked: a.quantity + sum('RETURNED') + sum('RECALLED') + sum('UNASSIGNED') + sum('DAMAGED') + sum('MOVED') }];
  })), [list, movements, rows]);
  const columns = useMemo<ColumnDef<SeedlingAllocation, unknown>[]>(() => [
    { id: 'date', header: t('col.date'), accessorKey: 'createdAt', cell: (c) => f.date(c.getValue() as string) },
    { id: 'to', header: t('land.to'), accessorFn: (a) => (a.kind === 'TO_BUYER' ? a.buyer?.name ?? '' : lk.agent(a.agentId)), cell: (c) => <span className="flex items-center gap-1.5"><Badge tone={c.row.original.kind === 'TO_BUYER' ? 'paid' : 'info'}>{t(`land.allocKind.${c.row.original.kind}`)}</Badge>{c.getValue() as string}</span> },
    { id: 'species', header: t('land.species'), accessorFn: (a) => ll.speciesName(a.speciesId) },
    { id: 'picked', header: t('land.disb.picked'), accessorFn: (a) => stats.get(a.id)?.picked ?? 0, cell: (c) => f.number(c.getValue() as number) },
    { id: 'given', header: t('land.disb.given'), accessorFn: (a) => stats.get(a.id)?.given ?? 0, cell: (c) => f.number(c.getValue() as number) },
    { id: 'returned', header: t('land.returned'), accessorFn: (a) => stats.get(a.id)?.returned ?? 0, cell: (c) => f.number(c.getValue() as number) },
    { id: 'damaged', header: t('land.damaged'), accessorFn: (a) => stats.get(a.id)?.damaged ?? 0, cell: (c) => f.number(c.getValue() as number) },
    { id: 'held', header: t('land.disb.held'), accessorFn: (a) => stats.get(a.id)?.held ?? 0, cell: (c) => <span className="font-semibold text-ink">{f.number(c.getValue() as number)}</span> },
    { id: 'changes', header: t('land.disb.changes'), accessorFn: (a) => a.history?.length ?? 0, cell: (c) => ((c.getValue() as number) ? <Badge tone="neutral">{t('land.changesN', { count: c.getValue() as number })}</Badge> : '—') },
    { id: 'proof', header: t('land.buyer.proof'), accessorFn: (a) => (a.kind === 'TO_BUYER' ? (a.payment?.proof ? 1 : 0) : -1), cell: (c) => (c.row.original.kind !== 'TO_BUYER' ? '—' : c.row.original.payment?.proof ? <Badge tone="success">{t('land.buyer.proofAttached')}</Badge> : <Badge tone="warning">{t('land.buyer.proofMissing')}</Badge>) },
  ], [t, f, lk, ll, stats]);
  const current = rows.find((a) => a.id === openId);
  return (
    <div className="space-y-3">
      <InventoryRulesNote />
      <FilterBar search={q} onSearch={setQ} placeholder={t('land.disb.search')}
        filters={[
          { key: 'species', label: t('land.species'), value: species, onChange: setSpecies, options: ll.species.map((s) => ({ value: s.id, label: ll.speciesName(s.id) })) },
          { key: 'kind', label: t('col.type'), value: kind, onChange: setKind, options: ['TO_AGENT', 'TO_BUYER'].map((k) => ({ value: k, label: t(`land.allocKind.${k}`) })) },
          { key: 'agent', label: t('col.agent'), value: agent, onChange: setAgent, options: [...new Set(rows.filter((a) => a.kind === 'TO_AGENT').map((a) => a.agentId!).filter(Boolean))].map((id) => ({ value: id, label: lk.agent(id) })) },
        ]}
        onClear={() => { setQ(''); setSpecies(''); setKind(''); setAgent(''); }} />
      <DataTable columns={columns} data={list} onRowClick={(a) => open(a.id)} activeId={openId} getRowId={(a) => a.id} empty={t('land.noAssignments')} tableId="land.disbursement" initialHidden={['returned', 'damaged', 'changes']}
        exportCsv={{ fileName: 'seedling-disbursement.csv', columns: [{ header: t('col.date'), value: (a) => a.createdAt.slice(0, 10) }, { header: t('col.type'), value: (a) => t(`land.allocKind.${a.kind}`) }, { header: t('land.to'), value: (a) => (a.kind === 'TO_BUYER' ? a.buyer?.name ?? '' : lk.agent(a.agentId)) }, { header: t('land.species'), value: (a) => ll.speciesName(a.speciesId) }, { header: t('land.disb.picked'), value: (a) => stats.get(a.id)?.picked ?? 0 }, { header: t('land.disb.given'), value: (a) => stats.get(a.id)?.given ?? 0 }, { header: t('land.returned'), value: (a) => stats.get(a.id)?.returned ?? 0 }, { header: t('land.damaged'), value: (a) => stats.get(a.id)?.damaged ?? 0 }, { header: t('land.disb.held'), value: (a) => stats.get(a.id)?.held ?? 0 }] }} />
      {current && <AssignmentDrawer key={current.id} allocation={current} onClose={close} />}
    </div>
  );
}

type Action = 'adjust' | ReleaseKind | 'move' | 'payment';

function AssignmentDrawer({ allocation: a, onClose }: { allocation: SeedlingAllocation; onClose: () => void }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const lot = useLandStore((s) => s.lots.find((l) => l.id === a.lotId));
  const nursery = useLandStore((s) => s.nurseries.find((n) => n.id === lot?.nurseryId));
  const allAllocs = useLandStore((s) => s.allocations);
  const movements = useLandStore((s) => s.movements).filter((m) => m.allocationId === a.id || (m.kind === 'MOVED' && m.allocationId === a.id));
  const [action, setAction] = useState<Action | null>(null);
  const canAssign = useCan()('seedlings.assign');
  const held = heldCodes(a, allAllocs).length;
  const name = a.kind === 'TO_BUYER' ? a.buyer?.name ?? '' : lk.agent(a.agentId);
  return (
    <>
      <DetailDrawer open onClose={onClose} title={name} subtitle={`${t(`land.allocKind.${a.kind}`)} · ${ll.speciesName(a.speciesId)} · ${f.date(a.createdAt)}`}
        badges={<><Badge tone="info">{t('land.disb.heldN', { n: f.number(held) })}</Badge>{a.kind === 'TO_BUYER' && (a.payment?.proof ? <Badge tone="success">{t('land.buyer.proofAttached')}</Badge> : <Badge tone="warning">{t('land.buyer.proofMissing')}</Badge>)}</>}
        actions={canAssign ? <>
          <Button size="sm" variant="secondary" onClick={() => setAction('adjust')}>{t('land.act2.adjust')}</Button>
          <Button size="sm" variant="secondary" disabled={!held} onClick={() => setAction('RETURNED')}><Undo2 /> {t('land.act2.RETURNED')}</Button>
          <Button size="sm" variant="secondary" disabled={!held} onClick={() => setAction('DAMAGED')}><PackageX /> {t('land.act2.DAMAGED')}</Button>
          <Button size="sm" variant="ghost" disabled={!held} onClick={() => setAction('RECALLED')}><RotateCcw /> {t('land.act2.RECALLED')}</Button>
          {a.kind === 'TO_AGENT' && <Button size="sm" variant="ghost" disabled={!held} onClick={() => setAction('move')}><ArrowRightLeft /> {t('land.act2.move')}</Button>}
          <Button size="sm" variant="ghost" disabled={!held} onClick={() => setAction('UNASSIGNED')}><Minus /> {t('land.act2.UNASSIGNED')}</Button>
          {a.kind === 'TO_BUYER' && <Button size="sm" variant="ghost" onClick={() => setAction('payment')}><Receipt /> {a.payment?.proof ? t('land.buyer.replaceProof') : t('land.buyer.attachProof')}</Button>}
        </> : undefined}
        tabs={[
          {
            key: 'details', label: t('land.tab.overview'), content: (
              <div className="space-y-4">
                <Facts items={[
                  [t('land.disb.current'), f.number(a.quantity)], [t('land.disb.held'), f.number(held)],
                  [t('land.lot'), lot ? `${lot.number} · ${t(`land.lotSource.${lot.source}`)}` : t('land.sourceUnavailable')],
                  [t('land.trace.origin'), lot?.source === 'NURSERY' ? (nursery ? nursery.name : t('land.sourceUnavailable')) : lot?.supplierName ?? t('land.sourceUnavailable')],
                  [t('land.codes'), a.codes.length ? `${a.codes[0]} – ${a.codes.at(-1)}` : '—'], [t('land.recordedOn'), t(`people.device.${a.device ?? 'web'}`)],
                  ...(a.buyer ? [[t('land.buyer.kind'), t(`land.buyer.kinds.${a.buyer.kind}`)], [t('land.buyer.phone'), a.buyer.phone || '—'], [t('land.buyer.location'), a.buyer.location || '—'], [t('land.buyer.contact'), a.buyer.contact || '—']] as [string, string][] : []),
                  ...(a.payment ? [[t('land.buyer.amount'), f.money({ amountMinor: a.payment.amountMinor, currency: a.payment.currency })], [t('land.buyer.method'), `${t(`land.pay.${a.payment.method}`)}${a.payment.reference ? ` · ${a.payment.reference}` : ''}`], [t('land.buyer.paidAt'), f.date(a.payment.paidAt)], [t('land.buyer.proof'), a.payment.proof ? `${a.payment.proof.name} · ${lk.user(a.payment.proof.by)}` : t('land.buyer.proofMissing')]] as [string, string][] : []),
                ]} />
              </div>
            ),
          },
          {
            key: 'history', label: t('land.tab.history'), count: (a.history?.length ?? 0), content: (
              <div className="space-y-4">
                <section>
                  <h4 className="mb-2 text-[13px] font-semibold text-ink">{t('land.disb.quantityHistory')}</h4>
                  <ol className="space-y-1.5 border-l border-line pl-4 text-[13px]">
                    <li><span className="text-muted">{f.dateTime(a.createdAt)}</span> · <span className="text-ink">{t('land.disb.firstAssigned', { n: f.number(a.history?.[0]?.from ?? a.quantity) })}</span> <span className="text-muted">{`· ${lk.user(a.createdBy)}`}</span></li>
                    {(a.history ?? []).map((h, i) => <li key={i}><span className="text-muted">{f.dateTime(h.at)}</span> · <span className="text-ink">{t('land.disb.changed', { from: f.number(h.from), to: f.number(h.to) })}</span>{h.reason && <span className="text-body">{` · ${reasonText(h.reason, t)}`}</span>} <span className="text-muted">{`· ${lk.user(h.by)}`}</span></li>)}
                  </ol>
                </section>
                {movements.length > 0 && (
                  <section>
                    <h4 className="mb-2 text-[13px] font-semibold text-ink">{t('land.disb.movements')}</h4>
                    <ul className="divide-y divide-line rounded-ctl border border-line text-[13px]">{[...movements].sort((x, y) => y.at.localeCompare(x.at)).map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"><span><Badge tone={m.kind === 'DAMAGED' ? 'danger' : m.kind === 'RETURNED' ? 'warning' : 'neutral'}>{t(`land.mv.${m.kind}`)}</Badge> <span className="text-ink">{f.number(m.quantity)}</span>{m.toAgentId && <span className="text-body">{` → ${lk.agent(m.toAgentId)}`}</span>}{m.reason && <span className="text-body">{` · ${m.reason}`}</span>}</span><span className="text-muted">{`${f.dateTime(m.at)} · ${lk.user(m.by)} · ${t(`people.device.${m.device}`)}`}</span></li>)}</ul>
                  </section>
                )}
              </div>
            ),
          },
        ]} />
      {action === 'payment' && <PaymentDialog allocation={a} onClose={() => setAction(null)} />}
      {action && action !== 'payment' && <MovementDialog allocation={a} held={held} action={action} onClose={() => setAction(null)} />}
    </>
  );
}

const reasonText = (r: string, t: (k: string, o?: Record<string, unknown>) => string) => {
  const m = /^(RETURNED|RECALLED|DAMAGED|UNASSIGNED|MOVED)(?::\s*(.*))?$/.exec(r);
  return m ? [t(`land.mv.${m[1]}`), m[2]].filter(Boolean).join(': ') : r;
};

function MovementDialog({ allocation: a, held, action, onClose }: { allocation: SeedlingAllocation; held: number; action: Exclude<Action, 'payment'>; onClose: () => void }) {
  const { t } = useT();
  const lk = useLookups();
  const { userId } = useActor();
  const [qty, setQty] = useState(action === 'adjust' ? String(a.quantity) : action === 'UNASSIGNED' ? String(held) : '');
  const [reason, setReason] = useState('');
  const [toAgent, setToAgent] = useState(lk.agents.find((x) => x.id !== a.agentId)?.id ?? '');
  const [error, setError] = useState<string>();
  const needsReason = action === 'RECALLED' || action === 'DAMAGED';
  const save = () => {
    try {
      const n = Number(qty);
      if (action === 'adjust') adjustAssignment(a.id, n, reason, userId ?? 'system');
      else if (action === 'move') moveToAgent(a.id, toAgent, n, reason, userId ?? 'system');
      else releaseSeedlings(a.id, action, n, reason, userId ?? 'system');
      toast.success(t(`land.toast.mv.${action}`, { n: action === 'adjust' ? n : action === 'UNASSIGNED' ? held : n }));
      onClose();
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t(`land.act2.${action}`)}</DialogTitle><DialogDescription>{t(`land.act2Hint.${action}`, { held })}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          {action === 'move' && <Field label={t('land.disb.toAgent')}><select value={toAgent} onChange={(e) => setToAgent(e.target.value)} aria-label={t('land.disb.toAgent')} className={select}>{lk.agents.filter((x) => x.id !== a.agentId).map((x) => <option key={x.id} value={x.id}>{lk.agent(x.id)}</option>)}</select></Field>}
          {action !== 'UNASSIGNED' && <Field label={action === 'adjust' ? t('land.disb.newQuantity', { from: a.quantity }) : t('col.quantity')} error={error && !['reasonRequired'].includes(error) ? t(`land.error.${error}`, { held }) : undefined}><Input type="number" min={0} value={qty} onChange={(e) => { setQty(e.target.value); setError(undefined); }} aria-label={t('col.quantity')} /></Field>}
          <Field label={needsReason ? t('land.disb.reasonRequired') : t('land.disb.reasonOptional')} error={error === 'reasonRequired' ? t('land.error.reasonRequired') : undefined}><Input value={reason} onChange={(e) => { setReason(e.target.value); setError(undefined); }} aria-label={t('land.disb.reason')} /></Field>
        </div>
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button variant={action === 'DAMAGED' ? 'danger' : 'primary'} onClick={save}>{t('common.save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Buyer fields + payment and proof, shared by the assign dialog and "attach proof later". */
export interface PaymentDraft { amount: string; method: SeedlingPayment['method']; reference: string; paidAt: string; proof?: string }
export const emptyPayment = (): PaymentDraft => ({ amount: '', method: 'MOBILE_MONEY', reference: '', paidAt: today(), proof: undefined });

export function PaymentFields({ v, onChange, required }: { v: PaymentDraft; onChange: (v: PaymentDraft) => void; required: boolean }) {
  const { t } = useT();
  const org = useCurrentOrg();
  return (
    <fieldset className="space-y-3 rounded-ctl border border-line p-3">
      <legend className="px-1 text-[13px] font-semibold text-label">{required ? t('land.buyer.paymentRequired') : t('land.buyer.paymentOptional')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('land.buyer.amountIn', { currency: org.currency })}><Input type="number" min={0} value={v.amount} onChange={(e) => onChange({ ...v, amount: e.target.value })} aria-label={t('land.buyer.amount')} /></Field>
        <Field label={t('land.buyer.method')}><select value={v.method} onChange={(e) => onChange({ ...v, method: e.target.value as SeedlingPayment['method'] })} aria-label={t('land.buyer.method')} className={select}>{PAY_METHODS.map((m) => <option key={m} value={m}>{t(`land.pay.${m}`)}</option>)}</select></Field>
        <Field label={t('land.buyer.reference')}><Input value={v.reference} onChange={(e) => onChange({ ...v, reference: e.target.value })} aria-label={t('land.buyer.reference')} /></Field>
        <Field label={t('land.buyer.paidAt')}><Input type="date" max={today()} value={v.paidAt} onChange={(e) => onChange({ ...v, paidAt: e.target.value })} aria-label={t('land.buyer.paidAt')} /></Field>
      </div>
      <FilePick label={t('land.buyer.proofFile')} value={v.proof} onChange={(p) => onChange({ ...v, proof: p })} sample="payment-receipt.jpg" />
    </fieldset>
  );
}

export const paymentOf = (v: PaymentDraft, currency: string) => {
  const dec = currency === 'XOF' ? 0 : 2;
  return { amountMinor: Math.round(Number(v.amount) * 10 ** dec), currency, method: v.method, reference: v.reference.trim() || undefined, paidAt: v.paidAt };
};

function PaymentDialog({ allocation: a, onClose }: { allocation: SeedlingAllocation; onClose: () => void }) {
  const { t } = useT();
  const org = useCurrentOrg();
  const { userId } = useActor();
  const [v, setV] = useState<PaymentDraft>(() => a.payment ? { amount: String(a.payment.amountMinor / 10 ** (a.payment.currency === 'XOF' ? 0 : 2)), method: a.payment.method, reference: a.payment.reference ?? '', paidAt: a.payment.paidAt, proof: undefined } : emptyPayment());
  const save = () => {
    try {
      attachPayment(a.id, { ...paymentOf(v, a.payment?.currency ?? org.currency), proofName: v.proof ?? '' }, userId ?? 'system');
      toast.success(t('land.buyer.proofSaved'));
      onClose();
    } catch (e) { toast.error(t(`land.error.${(e as Error).message}`)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('land.buyer.attachProof')}</DialogTitle><DialogDescription>{a.buyer?.name}</DialogDescription></DialogHeader>
        <PaymentFields v={v} onChange={setV} required />
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={!v.proof || !(Number(v.amount) > 0)} onClick={save}>{t('common.save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change 4: a lot's origin ("source unavailable" when it is missing) and its movement history. */
export function LotDrawer({ lot: l, onClose }: { lot: SeedlingLot; onClose: () => void }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const nursery = useLandStore((s) => s.nurseries.find((n) => n.id === l.nurseryId));
  useLandStore((s) => s.movements);
  useLandStore((s) => s.allocations);
  const h = lotHistory(l);
  const batch = nursery?.batches.find((b) => b.id === l.batchId);
  const origin = l.source === 'NURSERY' ? (nursery ? `${nursery.name} (${nursery.code}) · ${batch?.number ?? t('land.sourceUnavailable')}` : t('land.sourceUnavailable')) : l.supplierName || t('land.sourceUnavailable');
  return (
    <DetailDrawer open onClose={onClose} title={l.number} subtitle={`${ll.speciesName(l.speciesId)} · ${f.number(l.quantity)} · ${f.date(l.receivedAt)}`}
      badges={<Badge tone={l.source === 'NURSERY' ? 'teal' : 'info'}>{t(`land.lotSource.${l.source}`)}</Badge>}
      tabs={[
        {
          key: 'overview', label: t('land.tab.overview'), content: (
            <div className="space-y-4">
              <Facts items={[[t('land.trace.origin'), origin], [t('land.codes'), `${l.codeFrom} – ${l.codeTo}`], [t('land.receivedAt'), f.date(l.receivedAt)], [t('land.cost'), l.cost ? f.money(l.cost) : '—']]} />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{([[t('land.assigned'), h.assigned], [t('land.inStockShort'), h.available], [t('land.returned'), h.returned], [t('land.damaged'), h.damaged]] as [string, number][]).map(([k, v]) => <div key={k} className="rounded-ctl border border-line px-3 py-2.5"><div className="text-[12px] text-muted">{k}</div><div className="tnum text-[16px] font-semibold text-ink">{f.number(v)}</div></div>)}</div>
            </div>
          ),
        },
        {
          key: 'history', label: t('land.tab.history'), count: h.allocations.length + h.movements.length, content: (
            <ol className="space-y-1.5 border-l border-line pl-4 text-[13px]">
              {[
                ...h.movements.map((m) => ({ at: m.at, text: `${t(`land.mv.${m.kind}`)} · ${f.number(m.quantity)}${m.agentId ? ` · ${lk.agent(m.agentId)}` : ''}${m.buyerName ? ` · ${m.buyerName}` : ''}${m.toAgentId ? ` → ${lk.agent(m.toAgentId)}` : ''}${m.reason ? ` · ${m.reason}` : ''}`, by: m.by })),
                ...h.allocations.filter((a) => !h.movements.some((m) => m.kind === 'ASSIGNED' && m.allocationId === a.id)).map((a) => ({ at: a.createdAt, text: `${t(`land.allocKind.${a.kind}`)} · ${f.number(a.history?.[0]?.from ?? a.quantity)} · ${a.kind === 'TO_BUYER' ? a.buyer?.name ?? '' : lk.agent(a.agentId)}`, by: a.createdBy })),
                { at: l.createdAt, text: t('land.trace.step.RECEIVED'), by: l.createdBy },
              ].sort((x, y) => y.at.localeCompare(x.at)).map((e, i) => <li key={i}><span className="text-muted">{f.dateTime(e.at)}</span> · <span className="text-ink">{e.text}</span> <span className="text-muted">{`· ${lk.user(e.by)}`}</span></li>)}
            </ol>
          ),
        },
      ]} />
  );
}

/** Change 9: monitored seedlings and the commission summary, over the company's export limit (a year by default). */
export function ExportsPanel() {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const { orgId } = useActor();
  const settings = useOrgSettings();
  const nurseries = useOrgRows(useLandStore((s) => s.nurseries));
  const trees = useOrgRows(useLandStore((s) => s.trees));
  const [from, setFrom] = useState(new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(today());
  const [agent, setAgent] = useState('');
  const problem = exportRangeProblem(orgId, from, to);
  const seedRows = problem ? [] : monitoredSeedlingRows(nurseries, { from, to, agentId: agent || undefined });
  const comm = problem ? [] : commissionSummary(trees, nurseries, { from, to });
  const run = (kind: 'seedlings' | 'commission') => {
    try {
      if (kind === 'seedlings') {
        downloadCsv(`monitored-seedlings-${from}-to-${to}.csv`,
          [t('land.nursery'), t('col.number'), t('col.community'), t('col.agent'), t('land.monitoringPeriod'), t('land.visitDate'), t('land.monitoredBy'), t('land.batch'), t('land.species'), t('land.polyBags'), t('land.potted'), t('land.germinated'), t('land.alive'), t('land.dead'), t('land.newGerminations'), t('land.recordedOn')],
          seedRows.map((r) => [r.nursery.name, r.nursery.code, lk.community(r.nursery.communityId), lk.agent(r.nursery.agentId), r.round.kind === 'PRIMARY' ? t('land.round.PRIMARY') : t('land.round.SECONDARY', { n: r.round.seq }), r.round.doneAt!.slice(0, 10), lk.user(r.round.by ?? ''), r.batch.number, ll.speciesName(r.batch.speciesId), r.values.polyBags ?? '', r.values.potted ?? '', r.values.germinated ?? '', r.values.alive ?? '', r.values.dead ?? '', r.values.newGerminations ?? '', r.round.device ?? '']));
        toast.success(t('land.toast.exported', { count: seedRows.length }));
      } else {
        downloadCsv(`monitoring-commission-${from}-to-${to}.csv`, [t('land.monitoredBy'), t('land.exp.treeVisits'), t('land.state.ALIVE'), t('land.state.DEAD'), t('land.exp.nurseryRounds')], comm.map((r) => [lk.user(r.userId), r.treeVisits, r.alive, r.dead, r.nurseryRounds]));
        toast.success(t('land.toast.exported', { count: comm.length }));
      }
    } catch { toast.error(t('land.exportFailed')); }
  };
  return (
    <section className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-soft">
      <div><h3 className="text-[15px] font-semibold text-ink">{t('land.exp.title')}</h3><p className="mt-1 text-[13px] text-muted">{t('land.exp.hint', { days: settings.land.exportMaxDays })}</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('land.visitedFrom')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('land.visitedFrom')} /></Field>
        <Field label={t('land.visitedTo')} error={problem && problem !== 'rangeRequired' ? t(`land.error.${problem}`, { days: settings.land.exportMaxDays }) : undefined}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('land.visitedTo')} /></Field>
        <Field label={t('col.agent')}><select value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t('col.agent')} className={select}><option value="">{t('land.allAgents')}</option>{[...new Set(nurseries.map((n) => n.agentId).filter(Boolean) as string[])].map((id) => <option key={id} value={id}>{lk.agent(id)}</option>)}</select></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {([['seedlings', seedRows.length], ['commission', comm.length]] as const).map(([k, n]) => (
          <div key={k} className="flex items-center justify-between gap-3 rounded-ctl border border-line px-4 py-3">
            <span><span className="block text-[14px] font-medium text-ink">{t(`land.exp.${k}`)}</span><span className={cn('text-[13px]', n ? 'text-muted' : 'text-warning')} aria-live="polite">{problem ? '—' : n ? t('land.exp.rows', { count: n, n: f.number(n) }) : t('land.exportNone')}</span></span>
            <PermissionGate permission="seedlings.export"><Button size="sm" variant="secondary" disabled={!!problem || !n} onClick={() => run(k)}><Download /> {t('common.export')}</Button></PermissionGate>
          </div>
        ))}
      </div>
    </section>
  );
}

