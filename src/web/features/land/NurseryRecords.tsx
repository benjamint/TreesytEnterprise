import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { Nursery, NurseryActivity, NurseryActivityType, NurseryEvidence } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PermissionGate } from '@/components/shared/Gates';
import { FilePick } from '@/components/shared/FilePick';
import { Field } from '@/components/shared/Field';
import { Facts, TabEmpty } from '@/components/shared/ListKit';
import { activityProblem, editNurseryActivity, evidenceRequired, graftingStock, lotHistory, nurseryTimeline, recordNurseryActivity, saveCcr, type ActivityInput, type NurseryEvent } from '@/services/greenTracker';
import { cn } from '@/lib/utils';
import { useLandStore } from '@/stores/landStore';
import { useActor, useFormat, useOrgRows, useT } from '@/stores/hooks';
import { useLookups } from '@/web/features/people/shared';
import { mono } from '@/web/features/buying/common';
import { useLandLookups } from './shared';

const today = () => new Date().toISOString().slice(0, 10);
const TYPES: NurseryActivityType[] = ['TRAINING', 'PEST_CONTROL', 'CLEANING', 'GRAFTING', 'OTHER'];
const select = 'h-ctl w-full rounded-ctl border border-line bg-surface px-3 text-[14px] text-ink';

const EVENT_TONE: Record<NurseryEvent['kind'], 'brand' | 'info' | 'success' | 'neutral' | 'teal' | 'warning'> = {
  REGISTERED: 'neutral', BATCH: 'info', ROUND: 'success', ACTIVITY: 'teal', CCR: 'brand', AGREEMENT: 'neutral', SOURCED: 'info', RETURNED: 'warning',
};

/** Change 4: everything that happened at the nursery, newest first; the latest entry is marked. */
export function NurseryHistory({ nursery: n }: { nursery: Nursery }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const lots = useLandStore((s) => s.lots);
  const movements = useLandStore((s) => s.movements);
  const [kind, setKind] = useState('');
  const events = nurseryTimeline(n, lots, movements);
  const shown = kind ? events.filter((e) => e.kind === kind) : events;
  const what = (e: NurseryEvent) => {
    const d = e.detail ?? {};
    switch (e.kind) {
      case 'BATCH': return t('land.ev.BATCH', { number: e.ref, quantity: f.number(Number(d.quantity)), species: ll.speciesName(String(d.speciesId)) });
      case 'ROUND': return t('land.ev.ROUND', { round: d.kind === 'PRIMARY' ? t('land.round.PRIMARY') : t('land.round.SECONDARY', { n: d.seq }) });
      case 'ACTIVITY': return t('land.ev.ACTIVITY', { type: t(`land.act.${String(d.type)}`) });
      case 'CCR': return t(d.first ? 'land.ev.CCR_ADDED' : 'land.ev.CCR_UPDATED');
      case 'SOURCED': return t('land.ev.SOURCED', { number: e.ref, quantity: f.number(Number(d.quantity)) });
      case 'RETURNED': return t('land.ev.RETURNED', { quantity: f.number(Number(d.quantity)) });
      default: return t(`land.ev.${e.kind}`);
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted">{events[0] ? t('land.latestActivity', { what: what(events[0]), date: f.dateTime(events[0].at) }) : t('land.noHistory')}</p>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t('land.eventType')} className="h-9 rounded-ctl border border-line bg-surface px-2 text-[13px]">
          <option value="">{t('land.allEvents')}</option>
          {(Object.keys(EVENT_TONE) as NurseryEvent['kind'][]).map((k) => <option key={k} value={k}>{t(`land.evKind.${k}`)}</option>)}
        </select>
      </div>
      {shown.length ? (
        <ol className="relative space-y-0 border-l border-line pl-4">
          {shown.map((e) => (
            <li key={e.id} className="relative pb-4 last:pb-0">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand" aria-hidden />
              <div className="flex flex-wrap items-center gap-2 text-[14px]">
                <Badge tone={EVENT_TONE[e.kind]}>{t(`land.evKind.${e.kind}`)}</Badge>
                <span className="text-ink">{what(e)}</span>
                {e.id === events[0]?.id && <Badge tone="brand">{t('land.latest')}</Badge>}
              </div>
              <div className="mt-0.5 text-[12px] text-muted">{[f.dateTime(e.at), e.by ? lk.user(e.by) : '', e.device ? t(`people.device.${e.device}`) : ''].filter(Boolean).join(' · ')}</div>
            </li>
          ))}
        </ol>
      ) : <TabEmpty>{t('land.noHistory')}</TabEmpty>}
    </div>
  );
}

/** Change 7: add or correct the CCR details on the web. Mobile capture keeps working; every change keeps the previous values. */
export function CcrTab({ nursery: n }: { nursery: Nursery }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const [editing, setEditing] = useState(false);
  const c = n.ccr;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-lg text-[13px] text-muted">{t('land.ccr.hint')}</p>
        <PermissionGate permission="nurseries.edit"><Button size="sm" variant={c ? 'secondary' : 'primary'} onClick={() => setEditing(true)}>{c ? <><Pencil /> {t('land.ccr.edit')}</> : <><Plus /> {t('land.ccr.add')}</>}</Button></PermissionGate>
      </div>
      {c ? (
        <>
          <Facts items={[
            [t('land.ccr.name'), c.name], [t('land.ccr.phone'), c.phone],
            [t('land.ccr.gender'), c.gender ? t(`gender.${c.gender}`) : '—'], [t('land.ccr.idNumber'), c.idNumber || '—'],
            [t('land.ccr.role'), c.role || '—'], [t('land.ccr.since'), c.since ? f.date(c.since) : '—'],
            [t('land.ccr.notes'), c.notes || '—'], [t('land.ccr.updated'), `${lk.user(c.updatedBy)} · ${f.dateTime(c.updatedAt)} · ${t(`people.device.${c.device}`)}`],
          ]} />
          {(n.ccrHistory?.length ?? 0) > 0 && (
            <section>
              <h4 className="mb-2 text-[13px] font-semibold text-ink">{t('land.ccr.history')}</h4>
              <ul className="divide-y divide-line rounded-ctl border border-line text-[13px]">
                {[...n.ccrHistory!].reverse().map((h, i) => (
                  <li key={i} className="px-3 py-2">
                    <div className="text-ink">{h.before ? t('land.ccr.changedFrom', { name: h.before.name, phone: h.before.phone }) : t('land.ccr.firstCaptured')}</div>
                    <div className="text-[12px] text-muted">{`${f.dateTime(h.at)} · ${lk.user(h.by)} · ${t(`people.device.${h.device}`)}`}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : <TabEmpty>{t('land.ccr.none')}</TabEmpty>}
      {editing && <CcrDialog nursery={n} onClose={() => setEditing(false)} />}
    </div>
  );
}

function CcrDialog({ nursery: n, onClose }: { nursery: Nursery; onClose: () => void }) {
  const { t } = useT();
  const { userId } = useActor();
  const c = n.ccr;
  const [v, setV] = useState({ name: c?.name ?? '', phone: c?.phone ?? '', gender: c?.gender ?? '', idNumber: c?.idNumber ?? '', role: c?.role ?? '', since: c?.since ?? '', notes: c?.notes ?? '' });
  const [error, setError] = useState<string>();
  const set = (p: Partial<typeof v>) => { setV({ ...v, ...p }); setError(undefined); };
  const save = () => {
    try {
      saveCcr(n.id, { name: v.name, phone: v.phone, gender: (v.gender || undefined) as 'M' | 'F' | undefined, idNumber: v.idNumber.trim() || undefined, role: v.role.trim() || undefined, since: v.since || undefined, notes: v.notes.trim() || undefined }, userId ?? 'system');
      toast.success(t(c ? 'land.ccr.updatedToast' : 'land.ccr.addedToast', { name: n.name }));
      onClose();
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{c ? t('land.ccr.edit') : t('land.ccr.add')}</DialogTitle><DialogDescription>{n.name}</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('land.ccr.name')} error={error === 'nameRequired' ? t('land.error.nameRequired') : undefined}><Input value={v.name} onChange={(e) => set({ name: e.target.value })} aria-label={t('land.ccr.name')} /></Field>
          <Field label={t('land.ccr.phone')} error={error === 'phone' ? t('land.error.phone') : undefined}><Input value={v.phone} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} aria-label={t('land.ccr.phone')} /></Field>
          <Field label={t('land.ccr.gender')}><select value={v.gender} onChange={(e) => set({ gender: e.target.value })} aria-label={t('land.ccr.gender')} className={select}><option value="">{'—'}</option><option value="F">{t('gender.F')}</option><option value="M">{t('gender.M')}</option></select></Field>
          <Field label={t('land.ccr.idNumber')}><Input value={v.idNumber} onChange={(e) => set({ idNumber: e.target.value })} aria-label={t('land.ccr.idNumber')} /></Field>
          <Field label={t('land.ccr.role')}><Input value={v.role} onChange={(e) => set({ role: e.target.value })} aria-label={t('land.ccr.role')} /></Field>
          <Field label={t('land.ccr.since')} error={error === 'futureDate' ? t('land.error.futureDate') : undefined}><Input type="date" max={today()} value={v.since} onChange={(e) => set({ since: e.target.value })} aria-label={t('land.ccr.since')} /></Field>
          <div className="sm:col-span-2"><Field label={t('land.ccr.notes')}><Input value={v.notes} onChange={(e) => set({ notes: e.target.value })} aria-label={t('land.ccr.notes')} /></Field></div>
        </div>
        {c && <p className="text-[12px] text-muted">{t('land.ccr.keepsHistory')}</p>}
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button onClick={save}>{t('common.save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change 8: training, pest and disease control, cleaning and grafting materials, with evidence. */
export function ManagementTab({ nursery: n }: { nursery: Nursery }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const [type, setType] = useState('');
  const [editing, setEditing] = useState<NurseryActivity | 'new' | null>(null);
  const list = [...(n.activities ?? [])].filter((a) => !type || a.type === type).sort((a, b) => b.date.localeCompare(a.date));
  const stock = graftingStock(n);
  const summary = (a: NurseryActivity) => {
    switch (a.type) {
      case 'TRAINING': return t('land.actSum.TRAINING', { topic: a.topic ?? '', women: a.attendees?.women ?? 0, men: a.attendees?.men ?? 0 });
      case 'PEST_CONTROL': return t('land.actSum.PEST_CONTROL', { pest: a.pest ?? '', treatment: a.treatment ?? '' });
      case 'CLEANING': return a.area ?? '';
      case 'GRAFTING': return t(`land.actSum.GRAFTING_${a.movement === 'USED' ? 'USED' : a.materialSource ? 'RECEIVED_FROM' : 'RECEIVED'}`, { quantity: f.number(a.quantity ?? 0), material: t(`land.graftMaterial.${a.material ?? 'SCION'}`), source: a.materialSource ?? '' });
      default: return a.notes ?? '';
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t('land.actType')} className="h-9 rounded-ctl border border-line bg-surface px-2 text-[13px]"><option value="">{t('land.allActivities')}</option>{TYPES.map((x) => <option key={x} value={x}>{t(`land.act.${x}`)}</option>)}</select>
        <PermissionGate permission="nurseries.edit"><Button size="sm" onClick={() => setEditing('new')}><Plus /> {t('land.recordActivity')}</Button></PermissionGate>
      </div>
      {(stock.SCION !== 0 || stock.ROOTSTOCK !== 0) && (
        <div className="grid grid-cols-2 gap-2">
          {(['SCION', 'ROOTSTOCK'] as const).map((m) => <div key={m} className="rounded-ctl border border-line px-3 py-2.5"><div className="text-[12px] text-muted">{t('land.inStockOf', { material: t(`land.graftMaterial.${m}`) })}</div><div className="tnum text-[16px] font-semibold text-ink">{f.number(stock[m])}</div></div>)}
        </div>
      )}
      {list.length ? (
        <ul className="space-y-2">
          {list.map((a) => (
            <li key={a.id} className="rounded-ctl border border-line px-3 py-2.5 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2"><Badge tone="teal">{t(`land.act.${a.type}`)}</Badge><span className="font-medium text-ink">{f.date(a.date)}</span>{a.edits?.length ? <Badge tone="neutral">{t('land.editedN', { count: a.edits.length })}</Badge> : null}</span>
                <PermissionGate permission="nurseries.edit"><Button size="sm" variant="ghost" onClick={() => setEditing(a)} aria-label={t('land.editActivity')}><Pencil /></Button></PermissionGate>
              </div>
              <div className="mt-1 text-body">{summary(a)}</div>
              {(a.lead || a.notes) && a.type !== 'OTHER' && <div className="mt-0.5 text-muted">{[a.lead ? t('land.ledBy', { name: a.lead }) : '', a.notes ?? ''].filter(Boolean).join(' · ')}</div>}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {a.evidence.length ? a.evidence.map((e) => <Badge key={e.id} tone="neutral">{`${t(`land.evidence.${e.kind}`)}: ${e.name}`}</Badge>) : <Badge tone="warningOutline">{t('land.noEvidence')}</Badge>}
              </div>
              <div className="mt-1 text-[12px] text-muted">{t('land.recordedBy', { name: lk.user(a.by), date: f.dateTime(a.at), device: t(`people.device.${a.device}`) })}</div>
            </li>
          ))}
        </ul>
      ) : <TabEmpty>{t('land.noActivities')}</TabEmpty>}
      {editing && <ActivityDialog nursery={n} activity={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ActivityDialog({ nursery: n, activity: cur, onClose }: { nursery: Nursery; activity?: NurseryActivity; onClose: () => void }) {
  const { t } = useT();
  const ll = useLandLookups();
  const { orgId, userId } = useActor();
  const [type, setType] = useState<NurseryActivityType>(cur?.type ?? 'TRAINING');
  const [v, setV] = useState({
    date: cur?.date ?? today(), lead: cur?.lead ?? '', notes: cur?.notes ?? '', topic: cur?.topic ?? '', women: String(cur?.attendees?.women ?? ''), men: String(cur?.attendees?.men ?? ''),
    pest: cur?.pest ?? '', treatment: cur?.treatment ?? '', batchIds: cur?.batchIds ?? [] as string[], area: cur?.area ?? '',
    material: cur?.material ?? 'SCION', movement: cur?.movement ?? 'RECEIVED', quantity: String(cur?.quantity ?? ''), materialSource: cur?.materialSource ?? '',
  });
  const [evidence, setEvidence] = useState<Pick<NurseryEvidence, 'kind' | 'name'>[]>(cur?.evidence.map((e) => ({ kind: e.kind, name: e.name })) ?? []);
  const [pick, setPick] = useState<string>();
  const [pickKind, setPickKind] = useState<NurseryEvidence['kind']>('PHOTO');
  const [tried, setTried] = useState(false);
  const set = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const input: ActivityInput = {
    type, date: v.date, lead: v.lead.trim() || undefined, notes: v.notes.trim() || undefined, evidence,
    ...(type === 'TRAINING' ? { topic: v.topic, attendees: { women: Number(v.women) || 0, men: Number(v.men) || 0 } } : {}),
    ...(type === 'PEST_CONTROL' ? { pest: v.pest, treatment: v.treatment, batchIds: v.batchIds } : {}),
    ...(type === 'CLEANING' ? { area: v.area } : {}),
    ...(type === 'GRAFTING' ? { material: v.material as 'SCION' | 'ROOTSTOCK', movement: v.movement as 'RECEIVED' | 'USED', quantity: Number(v.quantity), materialSource: v.materialSource.trim() || undefined } : {}),
  };
  const problem = activityProblem(orgId, input);
  const needsEvidence = evidenceRequired(orgId, type);
  const save = () => {
    setTried(true);
    if (problem) return;
    try {
      if (cur) editNurseryActivity(n.id, cur.id, input, userId ?? 'system');
      else recordNurseryActivity(n.id, input, userId ?? 'system');
      toast.success(t(cur ? 'land.toast.activityEdited' : 'land.toast.activity', { type: t(`land.act.${type}`), name: n.name }));
      onClose();
    } catch (e) { toast.error(t(`land.error.${(e as Error).message}`, { defaultValue: (e as Error).message })); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{cur ? t('land.editActivity') : t('land.recordActivity')}</DialogTitle><DialogDescription>{n.name}</DialogDescription></DialogHeader>
        <div className="max-h-[62vh] space-y-3 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('land.actType')}><select value={type} disabled={!!cur} onChange={(e) => setType(e.target.value as NurseryActivityType)} aria-label={t('land.actType')} className={select}>{TYPES.map((x) => <option key={x} value={x}>{t(`land.act.${x}`)}</option>)}</select></Field>
            <Field label={t('land.actDate')}><Input type="date" max={today()} value={v.date} onChange={(e) => set({ date: e.target.value })} aria-label={t('land.actDate')} /></Field>
          </div>
          {type === 'TRAINING' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3"><Field label={t('land.topic')}><Input value={v.topic} onChange={(e) => set({ topic: e.target.value })} aria-label={t('land.topic')} /></Field></div>
              <Field label={t('land.women')}><Input type="number" min={0} value={v.women} onChange={(e) => set({ women: e.target.value })} aria-label={t('land.women')} /></Field>
              <Field label={t('land.men')}><Input type="number" min={0} value={v.men} onChange={(e) => set({ men: e.target.value })} aria-label={t('land.men')} /></Field>
              <Field label={t('land.trainer')}><Input value={v.lead} onChange={(e) => set({ lead: e.target.value })} aria-label={t('land.trainer')} /></Field>
            </div>
          )}
          {type === 'PEST_CONTROL' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('land.pest')}><Input value={v.pest} onChange={(e) => set({ pest: e.target.value })} aria-label={t('land.pest')} /></Field>
                <Field label={t('land.treatment')}><Input value={v.treatment} onChange={(e) => set({ treatment: e.target.value })} aria-label={t('land.treatment')} /></Field>
              </div>
              {n.batches.length > 0 && <fieldset><legend className="mb-1.5 text-[13px] font-semibold text-label">{t('land.batchesTreated')}</legend><div className="flex flex-wrap gap-1.5">{n.batches.map((b) => { const on = v.batchIds.includes(b.id); return <button key={b.id} type="button" aria-pressed={on} onClick={() => set({ batchIds: on ? v.batchIds.filter((x) => x !== b.id) : [...v.batchIds, b.id] })} className={cn('rounded-chip border px-2.5 py-1 text-[12px]', on ? 'border-brand bg-brand-soft text-ink' : 'border-line text-body')}>{`${b.number} · ${ll.speciesName(b.speciesId)}`}</button>; })}</div></fieldset>}
            </>
          )}
          {type === 'CLEANING' && <Field label={t('land.areaCleaned')}><Input value={v.area} onChange={(e) => set({ area: e.target.value })} placeholder={t('land.areaPlaceholder')} aria-label={t('land.areaCleaned')} /></Field>}
          {type === 'GRAFTING' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('land.materialKind')}><select value={v.material} onChange={(e) => set({ material: e.target.value as 'SCION' | 'ROOTSTOCK' })} aria-label={t('land.materialKind')} className={select}>{(['SCION', 'ROOTSTOCK'] as const).map((m) => <option key={m} value={m}>{t(`land.graftMaterial.${m}`)}</option>)}</select></Field>
              <Field label={t('land.movementKind')}><select value={v.movement} onChange={(e) => set({ movement: e.target.value as 'RECEIVED' | 'USED' })} aria-label={t('land.movementKind')} className={select}>{(['RECEIVED', 'USED'] as const).map((m) => <option key={m} value={m}>{t(`land.graft.${m}`)}</option>)}</select></Field>
              <Field label={t('land.quantity')}><Input type="number" min={1} value={v.quantity} onChange={(e) => set({ quantity: e.target.value })} aria-label={t('land.quantity')} /></Field>
              <Field label={t('land.materialSource')}><Input value={v.materialSource} onChange={(e) => set({ materialSource: e.target.value })} aria-label={t('land.materialSource')} /></Field>
            </div>
          )}
          {type !== 'TRAINING' && <Field label={t('land.ledByLabel')}><Input value={v.lead} onChange={(e) => set({ lead: e.target.value })} aria-label={t('land.ledByLabel')} /></Field>}
          <Field label={type === 'OTHER' ? t('land.whatWasDone') : t('land.ccr.notes')}><Input value={v.notes} onChange={(e) => set({ notes: e.target.value })} aria-label={type === 'OTHER' ? t('land.whatWasDone') : t('land.ccr.notes')} /></Field>
          <fieldset className="rounded-ctl border border-line p-3">
            <legend className="px-1 text-[13px] font-semibold text-label">{needsEvidence ? t('land.evidenceRequired') : t('land.evidenceOptional')}</legend>
            {evidence.length > 0 && <ul className="mb-2 flex flex-wrap gap-1.5">{evidence.map((e, i) => <li key={i}><Badge tone="neutral">{`${t(`land.evidence.${e.kind}`)}: ${e.name}`} <button type="button" className="ml-1 text-muted hover:text-ink" aria-label={t('common.remove')} onClick={() => setEvidence(evidence.filter((_, j) => j !== i))}>{'×'}</button></Badge></li>)}</ul>}
            <div className="grid items-end gap-2 sm:grid-cols-[140px_1fr_auto]">
              <select value={pickKind} onChange={(e) => setPickKind(e.target.value as NurseryEvidence['kind'])} aria-label={t('land.evidenceKind')} className={select}>{(['PHOTO', 'ATTENDANCE', 'DOCUMENT'] as const).map((k) => <option key={k} value={k}>{t(`land.evidence.${k}`)}</option>)}</select>
              <FilePick label={t('land.evidenceFile')} value={pick} onChange={setPick} sample={pickKind === 'ATTENDANCE' ? 'attendance-sheet.jpg' : pickKind === 'DOCUMENT' ? 'report.pdf' : 'nursery-photo.jpg'} />
              <Button size="sm" variant="secondary" disabled={!pick} onClick={() => { setEvidence([...evidence, { kind: pickKind, name: pick! }]); setPick(undefined); }}>{t('land.addEvidence')}</Button>
            </div>
          </fieldset>
          {tried && problem && <p role="alert" className="text-[13px] font-medium text-danger">{t(`land.error.${problem}`)}</p>}
          {cur && <p className="text-[12px] text-muted">{t('land.editKeepsHistory')}</p>}
        </div>
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button onClick={save}>{t('common.save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change 4: seedlings that came out of this nursery, where they went, and what came back. */
export function NurserySeedlingsTab({ nursery: n }: { nursery: Nursery }) {
  const { t } = useT();
  const f = useFormat();
  const lk = useLookups();
  const ll = useLandLookups();
  const lots = useOrgRows(useLandStore((s) => s.lots)).filter((l) => l.nurseryId === n.id);
  useLandStore((s) => s.movements);
  useLandStore((s) => s.allocations);
  if (!lots.length) return <TabEmpty>{t('land.noLotsFromNursery')}</TabEmpty>;
  return (
    <div className="space-y-4">
      {lots.map((l) => {
        const h = lotHistory(l);
        return (
          <section key={l.id} className="rounded-ctl border border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5 text-[13px]">
              <span className="flex items-center gap-2">{mono(l.number)}<span className="text-body">{`${ll.speciesName(l.speciesId)} · ${n.batches.find((b) => b.id === l.batchId)?.number ?? t('land.sourceUnavailable')}`}</span></span>
              <span className="text-muted">{f.date(l.receivedAt)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 px-3 py-2.5 sm:grid-cols-5">
              {([[t('land.received'), l.quantity], [t('land.assigned'), h.assigned], [t('land.inStockShort'), h.available], [t('land.returned'), h.returned], [t('land.damaged'), h.damaged]] as [string, number][]).map(([k, v]) => <div key={k}><div className="text-[11px] text-muted">{k}</div><div className="tnum text-[14px] font-semibold text-ink">{f.number(v)}</div></div>)}
            </div>
            {h.movements.length > 0 && (
              <ul className="divide-y divide-line border-t border-line text-[12px]">
                {h.movements.slice(0, 6).map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"><span><Badge tone={m.kind === 'DAMAGED' ? 'danger' : m.kind === 'RETURNED' ? 'warning' : 'neutral'}>{t(`land.mv.${m.kind}`)}</Badge> <span className="text-body">{`${f.number(m.quantity)} · ${m.agentId ? lk.agent(m.agentId) : m.buyerName ?? ''}`}</span></span><span className="text-muted">{f.date(m.at)}</span></li>)}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
