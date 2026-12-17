import type {
  CcrDetails, Nursery, NurseryActivity, NurseryActivityType, NurseryEvidence, OrgSettings, SeedlingAllocation, SeedlingBuyer, SeedlingLot, SeedlingMovement,
  SeedlingMovementKind, SeedlingPayment, Tree, TreeState,
} from '@/types';
import { makeEvent } from '@/engines/activity';
import { uid } from '@/lib/utils';
import { useAccessStore } from '@/stores/accessStore';
import { useActivityStore } from '@/stores/activityStore';
import { useCommunityStore } from '@/stores/communityStore';
import { useFarmerStore } from '@/stores/farmerStore';
import { useLandStore } from '@/stores/landStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { lotAvailable, nurseryTotals } from './landService';

/**
 * Green Tracker enhancements (Conservation sprint, Dec 2026): accurate tree and nursery monitoring
 * filters, test-data review and removal, nursery activity history and seedling traceability,
 * assignment changes (adjust, return, recall, damage, unassign, move), buyer assignments with proof
 * of payment, CCR details on the web, nursery management records, and monitoring exports.
 */

const L = () => useLandStore.getState();
const now = () => new Date().toISOString();
const DAY = 86_400_000;
type Device = 'web' | 'mobile';
const settingsOf = (orgId: string): OrgSettings => useSettingsStore.getState().settings[orgId]!;
const log = (orgId: string, entity: string, id: string, key: string, params: Record<string, unknown>, actorId: string, device: Device = 'web') =>
  useActivityStore.getState().log(makeEvent(orgId, entity, id, key, params, actorId, { device }));

// ================================================================ Monitoring periods (change 1)

/**
 * Tree monitoring periods: round 1 is the primary monitoring, later rounds are secondary 1…N.
 * Each period opens a set number of days after planting (company setting).
 */
export function treePeriod(round: number): { kind: 'PLANTING' | 'PRIMARY' | 'SECONDARY'; seq: number } {
  if (round <= 0) return { kind: 'PLANTING', seq: 0 };
  return round === 1 ? { kind: 'PRIMARY', seq: 1 } : { kind: 'SECONDARY', seq: round - 1 };
}

/** The window of a period, in days after planting: from its due day to the next period's (open-ended for the last). */
export function periodWindow(settings: OrgSettings, round: number): { fromDay: number; toDay?: number } {
  const days = settings.land.treeRoundDays;
  return { fromDay: days[round - 1] ?? 0, toDay: days[round] };
}

export interface MonitoringFilter { from?: string; to?: string; agentUserId?: string; speciesId?: string; round?: number }

const inRange = (iso: string | undefined, f: Pick<MonitoringFilter, 'from' | 'to'>) => !!iso && (!f.from || iso.slice(0, 10) >= f.from) && (!f.to || iso.slice(0, 10) <= f.to);

/**
 * Monitoring summary that follows the filters exactly. Visits are filtered by their own date, agent and
 * period — not by the tree's latest round — so the second and third periods return what was recorded
 * then (the old round filter matched only a tree's latest visit, which emptied earlier periods). Trees
 * keep their current state, so dead and not-found trees count alongside living ones.
 */
export function monitoringSummary(trees: Tree[], settings: OrgSettings, f: MonitoringFilter) {
  const bySpecies = f.speciesId ? trees.filter((t) => t.speciesId === f.speciesId) : trees;
  const visitOk = (v: Tree['visits'][number]) => (!f.agentUserId || v.by === f.agentUserId) && (f.round == null || v.round === f.round) && ((!f.from && !f.to) || inRange(v.at, f));
  const visits = bySpecies.flatMap((t) => t.visits.filter(visitOk).map((v) => ({ tree: t, v })));
  const anyFilter = !!(f.from || f.to || f.agentUserId || f.round != null);
  // Trees in scope: planted in the range by the agent, or visited in the range / period by the agent.
  const planted = bySpecies.filter((t) => (!f.agentUserId || t.createdBy === f.agentUserId) && ((!f.from && !f.to) || inRange(t.plantedAt, f)) && f.round == null);
  const scope = anyFilter ? [...new Map([...planted, ...visits.map((x) => x.tree)].map((t) => [t.id, t])).values()] : bySpecies;
  const count = (s: TreeState) => scope.filter((t) => t.state === s).length;
  const rounds = settings.land.treeRoundDays.map((_, i) => i + 1);
  const periods = rounds.map((round) => {
    const vs = visits.filter((x) => x.v.round === round);
    const dates = vs.map((x) => x.v.at).sort();
    // Trees that have reached this period (planted long enough ago) but have no visit for it.
    const reached = bySpecies.filter((t) => t.visits.some((v) => v.round === round) || (t.state === 'ALIVE' && t.round < round && Date.now() >= new Date(t.plantedAt).getTime() + (settings.land.treeRoundDays[round - 1] ?? 0) * DAY));
    return {
      round, ...treePeriod(round), ...periodWindow(settings, round),
      visits: vs.length, alive: vs.filter((x) => x.v.state === 'ALIVE').length, dead: vs.filter((x) => x.v.state === 'DEAD').length, notFound: vs.filter((x) => x.v.state === 'NOT_FOUND').length,
      firstAt: dates[0], lastAt: dates.at(-1), awaiting: f.round == null || f.round === round ? Math.max(0, reached.length - bySpecies.filter((t) => t.visits.some((v) => v.round === round)).length) : 0,
    };
  });
  return {
    trees: scope.length, alive: count('ALIVE'), dead: count('DEAD'), notFound: count('NOT_FOUND'), visits: visits.length,
    alivePct: scope.length ? Math.round((count('ALIVE') / scope.length) * 1000) / 10 : 0,
    periods, rows: visits,
  };
}

// ================================================================ Nursery filters and rates (change 2)

export interface NurseryFilter { from?: string; to?: string; agentId?: string }

/** Dates a nursery did something: registration, sowing, rounds, management records, CCR updates, seedlings sourced from it. */
export function nurseryActivityDates(n: Nursery, lots = L().lots): string[] {
  return [
    n.createdAt, ...n.batches.map((b) => b.sownAt), ...n.rounds.filter((r) => r.doneAt).map((r) => r.doneAt!),
    ...(n.activities ?? []).map((a) => a.date), ...(n.ccrHistory ?? []).map((h) => h.at), ...(n.agreement ? [n.agreement.at] : []),
    ...lots.filter((l) => l.nurseryId === n.id).map((l) => l.receivedAt),
  ];
}

/**
 * A nursery belongs to a period when it was registered then OR did anything then — a nursery registered
 * last year that germinated seedlings this year is part of this year (the old filter used only the
 * registration date, so the current year returned zero nurseries).
 */
export function nurseryInPeriod(n: Nursery, f: NurseryFilter, lots = L().lots) {
  if (f.agentId && n.agentId !== f.agentId) return false;
  if (!f.from && !f.to) return true;
  return nurseryActivityDates(n, lots).some((d) => inRange(d, f));
}

/**
 * One calculation for every nursery view: germination % = germinated ÷ potted, survival % = alive ÷ germinated,
 * pooled over the batches (never an average of per-nursery percentages, which is how 50% and 48% appeared).
 */
export function nurseryRates(nurseries: Pick<Nursery, 'batches'>[]) {
  return nurseryTotals({ batches: nurseries.flatMap((n) => n.batches) });
}

// ================================================================ Nursery activity history (change 4)

export type NurseryEventKind = 'REGISTERED' | 'BATCH' | 'ROUND' | 'ACTIVITY' | 'CCR' | 'AGREEMENT' | 'SOURCED' | 'RETURNED';
export interface NurseryEvent { id: string; at: string; kind: NurseryEventKind; by?: string; device?: Device; ref?: string; detail?: Record<string, unknown> }

/** Everything recorded for a nursery, newest first; the first entry is the latest activity. */
export function nurseryTimeline(n: Nursery, lots: SeedlingLot[] = L().lots, movements: SeedlingMovement[] = L().movements): NurseryEvent[] {
  const ev: NurseryEvent[] = [
    { id: `${n.id}_reg`, at: n.createdAt, kind: 'REGISTERED', by: n.createdBy, device: n.device },
    ...n.batches.map((b) => ({ id: `${b.id}_sown`, at: b.sownAt, kind: 'BATCH' as const, ref: b.number, detail: { quantity: b.quantity, speciesId: b.speciesId } })),
    ...n.rounds.filter((r) => r.doneAt).map((r) => ({ id: r.id, at: r.doneAt!, kind: 'ROUND' as const, by: r.by, device: r.device, ref: r.id, detail: { kind: r.kind, seq: r.seq } })),
    ...(n.activities ?? []).map((a) => ({ id: a.id, at: a.date.length === 10 ? `${a.date}T12:00:00.000Z` : a.date, kind: 'ACTIVITY' as const, by: a.by, device: a.device, ref: a.id, detail: { type: a.type } })),
    ...(n.ccrHistory ?? []).map((h, i) => ({ id: `${n.id}_ccr${i}`, at: h.at, kind: 'CCR' as const, by: h.by, device: h.device, detail: { first: !h.before } })),
    ...(n.agreement ? [{ id: `${n.id}_agr`, at: n.agreement.at, kind: 'AGREEMENT' as const, by: n.agreement.by }] : []),
    ...lots.filter((l) => l.nurseryId === n.id).map((l) => ({ id: l.id, at: l.createdAt, kind: 'SOURCED' as const, by: l.createdBy, ref: l.number, detail: { quantity: l.quantity } })),
    ...movements.filter((m) => m.nurseryId === n.id && m.kind === 'RETURNED').map((m) => ({ id: m.id, at: m.at, kind: 'RETURNED' as const, by: m.by, device: m.device, detail: { quantity: m.quantity } })),
  ];
  return ev.sort((a, b) => b.at.localeCompare(a.at));
}

export const latestNurseryEvent = (n: Nursery, lots?: SeedlingLot[], movements?: SeedlingMovement[]) => nurseryTimeline(n, lots, movements)[0];

// ================================================================ Test data (change 3)

const TEST_WORDS = /\b(test|dummy|demo|sample|trial|qa)\b/i;

/** Why a tree looks like test data (empty when it looks genuine). */
export function testDataReasons(t: Tree): string[] {
  const out: string[] = [];
  if (TEST_WORDS.test(t.code) || /TEST|DUMMY/i.test(t.code)) out.push('code');
  const f = useFarmerStore.getState().farmers.find((x) => x.id === t.farmerId);
  if (!f) out.push('noFarmer');
  else if (TEST_WORDS.test(`${f.firstName} ${f.lastName}`)) out.push('farmerName');
  const u = useAccessStore.getState().users.find((x) => x.id === t.createdBy);
  if (u && (TEST_WORDS.test(u.name) || /(^|[._+-])(test|qa|demo)([._+@-]|$)/i.test(u.email))) out.push('testAccount');
  const c = useCommunityStore.getState().communities.find((x) => x.id === t.communityId);
  if (c) {
    const km = Math.hypot((t.gps.lat - c.gps.lat) * 111, (t.gps.lng - c.gps.lng) * 111 * Math.cos((c.gps.lat * Math.PI) / 180));
    if (km > 25) out.push('farFromCommunity');
  }
  return out;
}

/** Scan the company's trees and flag the ones that look like test data. Verified-genuine trees are left alone. */
export function scanForTestData(orgId: string, actorId: string) {
  const at = now();
  let flagged = 0;
  useLandStore.setState((st) => ({
    trees: st.trees.map((t) => {
      if (t.orgId !== orgId || t.review?.status === 'GENUINE') return t;
      const reasons = testDataReasons(t);
      if (!reasons.length) return t.review?.status === 'SUSPECTED' ? { ...t, review: undefined } : t;
      flagged++;
      return { ...t, review: { status: 'SUSPECTED' as const, reasons, at, by: actorId } };
    }),
  }));
  return flagged;
}

/** Confirmed test records leave every production view (map, lists, dashboards); they stay restorable. */
export function removeTestTrees(orgId: string, ids: string[], reason: string, actorId: string) {
  if (!reason.trim()) throw new Error('reasonRequired');
  const mine = L().trees.filter((t) => t.orgId === orgId && ids.includes(t.id));
  if (mine.some((t) => t.review?.status !== 'SUSPECTED')) throw new Error('notFlagged');
  L().removeTrees(mine.map((t) => t.id), { at: now(), by: actorId, reason: reason.trim() });
  for (const t of mine) log(orgId, 'tree', t.id, 'tree.removedTest', { code: t.code }, actorId);
  return mine.length;
}

export function markGenuine(orgId: string, ids: string[], actorId: string) {
  const at = now();
  useLandStore.setState((st) => ({ trees: st.trees.map((t) => (t.orgId === orgId && ids.includes(t.id) ? { ...t, review: { status: 'GENUINE' as const, reasons: t.review?.reasons ?? [], at, by: actorId } } : t)) }));
  for (const id of ids) log(orgId, 'tree', id, 'tree.verifiedGenuine', {}, actorId);
}

export function restoreRemovedTrees(orgId: string, ids: string[], actorId: string) {
  L().restoreTrees(ids);
  for (const id of ids) log(orgId, 'tree', id, 'tree.restored', {}, actorId);
}

// ================================================================ Seedling movements (changes 4–5)

/** Codes an assignment still holds: given to the agent or buyer and not yet passed on to a farmer. */
export function heldCodes(a: SeedlingAllocation, allocations = L().allocations): string[] {
  if (a.kind !== 'TO_AGENT' && a.kind !== 'TO_BUYER') return [];
  if (a.kind === 'TO_BUYER') return a.codes;
  const given = new Set(allocations.filter((x) => x.orgId === a.orgId && x.kind === 'TO_FARMER' && x.agentId === a.agentId).flatMap((x) => x.codes));
  return a.codes.filter((c) => !given.has(c));
}

const move = (m: Omit<SeedlingMovement, 'id' | 'at'>) => {
  const x: SeedlingMovement = { id: uid('mv'), at: now(), ...m };
  L().addMovement(x);
  return x;
};

const allocationOf = (id: string) => {
  const a = L().allocations.find((x) => x.id === id);
  if (!a) throw new Error('notFound');
  return a;
};

/**
 * Change the quantity on an agent or buyer assignment. More: free codes from the same lot are added.
 * Fewer: codes the agent still holds go back to the lot. The previous and new quantity are kept.
 * Inventory rule (interim, to be confirmed): an assignment can't go below what was already passed to farmers.
 */
export function adjustAssignment(id: string, to: number, reason: string, actorId: string) {
  const a = allocationOf(id);
  if (a.kind !== 'TO_AGENT' && a.kind !== 'TO_BUYER') throw new Error('notAdjustable');
  if (!Number.isInteger(to) || to < 0) throw new Error('quantity');
  if (to === a.quantity) throw new Error('sameQuantity');
  const held = heldCodes(a);
  const passedOn = a.quantity - held.length;
  let codes = a.codes;
  if (to > a.quantity) {
    const lot = L().lots.find((l) => l.id === a.lotId);
    const free = lot ? lotAvailable(lot) : [];
    const extra = to - a.quantity;
    if (extra > free.length) throw new Error('notEnough');
    codes = [...a.codes, ...free.slice(0, extra)];
  } else {
    if (to < passedOn) throw new Error('belowDistributed');
    const release = new Set(held.slice(held.length - (a.quantity - to)));
    codes = a.codes.filter((c) => !release.has(c));
  }
  const at = now();
  L().updateAllocation(id, { quantity: to, codes, history: [...(a.history ?? []), { at, by: actorId, from: a.quantity, to, reason: reason.trim() || undefined }] });
  move({ orgId: a.orgId, by: actorId, kind: 'ADJUSTED', speciesId: a.speciesId, quantity: Math.abs(to - a.quantity), codes: [], allocationId: id, lotId: a.lotId, nurseryId: lotNursery(a.lotId), agentId: a.agentId, buyerName: a.buyer?.name, from: a.quantity, to, reason: reason.trim() || undefined, device: 'web' });
  log(a.orgId, 'seedlingLot', a.lotId ?? id, 'seedling.adjusted', { from: a.quantity, to }, actorId);
  return allocationOf(id);
}

const lotNursery = (lotId?: string) => L().lots.find((l) => l.id === lotId)?.nurseryId;

export type ReleaseKind = Extract<SeedlingMovementKind, 'RETURNED' | 'RECALLED' | 'DAMAGED' | 'UNASSIGNED'>;

/**
 * Seedlings leave an assignment. Interim inventory rules (open decision in the PRD, shown on screen):
 * - RETURNED: back to the nursery they came from (its stock goes up); from an outside supplier, back to the lot.
 * - RECALLED: the company takes them back into the lot's unassigned stock (reason required).
 * - DAMAGED: written off — they leave the assignment and are never available again.
 * - UNASSIGNED: the whole remaining assignment goes back to the lot.
 */
export function releaseSeedlings(id: string, kind: ReleaseKind, quantity: number, reason: string, actorId: string, device: Device = 'web') {
  const a = allocationOf(id);
  const held = heldCodes(a);
  const qty = kind === 'UNASSIGNED' ? held.length : quantity;
  if (!Number.isInteger(qty) || qty <= 0) throw new Error('quantity');
  if (qty > held.length) throw new Error('moreThanHeld');
  if ((kind === 'RECALLED' || kind === 'DAMAGED') && !reason.trim()) throw new Error('reasonRequired');
  const out = held.slice(held.length - qty);
  const outSet = new Set(out);
  const lot = L().lots.find((l) => l.id === a.lotId);
  const at = now();
  L().updateAllocation(id, { quantity: a.quantity - qty, codes: a.codes.filter((c) => !outSet.has(c)), history: [...(a.history ?? []), { at, by: actorId, from: a.quantity, to: a.quantity - qty, reason: `${kind}${reason.trim() ? `: ${reason.trim()}` : ''}` }] });
  let nurseryId: string | undefined;
  if (lot && kind === 'DAMAGED') L().updateLot(lot.id, { writtenOff: [...(lot.writtenOff ?? []), ...out] });
  if (lot && kind === 'RETURNED' && lot.source === 'NURSERY' && lot.nurseryId && lot.batchId) {
    // Back in the nursery: out of the lot, the batch has them in stock again.
    nurseryId = lot.nurseryId;
    L().updateLot(lot.id, { returned: [...(lot.returned ?? []), ...out] });
    const n = L().nurseries.find((x) => x.id === lot.nurseryId);
    if (n) L().updateNursery(n.id, { batches: n.batches.map((b) => (b.id === lot.batchId ? { ...b, disbursed: Math.max(0, b.disbursed - qty) } : b)) });
  }
  const m = move({ orgId: a.orgId, by: actorId, kind, speciesId: a.speciesId, quantity: qty, codes: out, allocationId: id, lotId: a.lotId, nurseryId: nurseryId ?? lot?.nurseryId, batchId: lot?.batchId, agentId: a.agentId, buyerName: a.buyer?.name, reason: reason.trim() || undefined, device });
  log(a.orgId, 'seedlingLot', a.lotId ?? id, `seedling.${kind.toLowerCase()}`, { quantity: qty }, actorId, device);
  if (nurseryId) log(a.orgId, 'nursery', nurseryId, 'seedling.returned', { quantity: qty }, actorId, device);
  return m;
}

/** Move seedlings an agent holds to another agent (a new assignment from the same lot). */
export function moveToAgent(id: string, toAgentId: string, quantity: number, reason: string, actorId: string) {
  const a = allocationOf(id);
  if (a.kind !== 'TO_AGENT') throw new Error('notAdjustable');
  if (toAgentId === a.agentId) throw new Error('sameAgent');
  const held = heldCodes(a);
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity');
  if (quantity > held.length) throw new Error('moreThanHeld');
  const out = held.slice(held.length - quantity);
  const outSet = new Set(out);
  const at = now();
  L().updateAllocation(id, { quantity: a.quantity - quantity, codes: a.codes.filter((c) => !outSet.has(c)), history: [...(a.history ?? []), { at, by: actorId, from: a.quantity, to: a.quantity - quantity, reason: `MOVED${reason.trim() ? `: ${reason.trim()}` : ''}` }] });
  const next: SeedlingAllocation = { id: uid('al'), orgId: a.orgId, createdAt: at, updatedAt: at, createdBy: actorId, kind: 'TO_AGENT', speciesId: a.speciesId, quantity, codes: out, lotId: a.lotId, agentId: toAgentId, device: 'web' };
  L().saveAllocation(next);
  move({ orgId: a.orgId, by: actorId, kind: 'MOVED', speciesId: a.speciesId, quantity, codes: out, allocationId: id, lotId: a.lotId, nurseryId: lotNursery(a.lotId), agentId: a.agentId, toAgentId, reason: reason.trim() || undefined, device: 'web' });
  log(a.orgId, 'seedlingLot', a.lotId ?? id, 'seedling.moved', { quantity }, actorId);
  return next;
}

// ================================================================ Buyers and proof of payment (change 6)

export interface BuyerInput { lotId: string; buyer: SeedlingBuyer; quantity: number; payment?: Omit<SeedlingPayment, 'proof'> & { proofName?: string }; actorId: string }

/** Proof is required unless the company has turned the rule off (open decision: default is required). */
export const buyerProofRequired = (orgId: string) => settingsOf(orgId).land.buyerProofRequired !== false;

export function assignToBuyer(input: BuyerInput): SeedlingAllocation {
  const lot = L().lots.find((l) => l.id === input.lotId);
  if (!lot) throw new Error('notFound');
  if (!input.buyer.name.trim()) throw new Error('buyerRequired');
  if (input.buyer.phone && !/^\+?[\d\s-]{7,}$/.test(input.buyer.phone)) throw new Error('phone');
  const free = lotAvailable(lot);
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) throw new Error('quantity');
  if (input.quantity > free.length) throw new Error('notEnough');
  if (buyerProofRequired(lot.orgId) && !input.payment?.proofName) throw new Error('proofRequired');
  if (input.payment && !(input.payment.amountMinor > 0)) throw new Error('amount');
  const at = now();
  const a: SeedlingAllocation = {
    id: uid('al'), orgId: lot.orgId, createdAt: at, updatedAt: at, createdBy: input.actorId, kind: 'TO_BUYER', speciesId: lot.speciesId, quantity: input.quantity, codes: free.slice(0, input.quantity), lotId: lot.id,
    buyer: { ...input.buyer, name: input.buyer.name.trim() },
    payment: input.payment ? { amountMinor: input.payment.amountMinor, currency: input.payment.currency, method: input.payment.method, reference: input.payment.reference, paidAt: input.payment.paidAt, proof: input.payment.proofName ? { name: input.payment.proofName, at, by: input.actorId } : undefined } : undefined,
    device: 'web',
  };
  L().saveAllocation(a);
  move({ orgId: lot.orgId, by: input.actorId, kind: 'ASSIGNED', speciesId: lot.speciesId, quantity: a.quantity, codes: a.codes, allocationId: a.id, lotId: lot.id, nurseryId: lot.nurseryId, buyerName: a.buyer!.name, device: 'web' });
  log(lot.orgId, 'seedlingLot', lot.id, 'seedling.toBuyer', { quantity: a.quantity, name: a.buyer!.name }, input.actorId);
  return a;
}

/** Add or replace the payment and its proof on a buyer assignment saved without it. */
export function attachPayment(id: string, payment: Omit<SeedlingPayment, 'proof'> & { proofName: string }, actorId: string) {
  const a = allocationOf(id);
  if (a.kind !== 'TO_BUYER') throw new Error('notBuyer');
  if (!payment.proofName) throw new Error('proofRequired');
  if (!(payment.amountMinor > 0)) throw new Error('amount');
  const at = now();
  L().updateAllocation(id, { payment: { amountMinor: payment.amountMinor, currency: payment.currency, method: payment.method, reference: payment.reference, paidAt: payment.paidAt, proof: { name: payment.proofName, at, by: actorId } } });
  log(a.orgId, 'seedlingLot', a.lotId ?? id, 'seedling.paymentProof', { name: a.buyer?.name ?? '' }, actorId);
}

// ================================================================ Traceability (change 4)

export interface TraceStep { at: string; kind: 'RECEIVED' | 'TO_AGENT' | 'TO_FARMER' | 'TO_BUYER' | 'TO_COMPANY' | SeedlingMovementKind | 'VISIT'; by?: string; detail: Record<string, unknown> }

/** Where a seedling came from and everything that happened to it, oldest first. */
export function traceSeedling(orgId: string, code: string) {
  const c = code.trim().toUpperCase();
  const lot = L().lots.find((l) => l.orgId === orgId && l.codes.some((x) => x.toUpperCase() === c));
  if (!lot) return undefined;
  const real = lot.codes.find((x) => x.toUpperCase() === c)!;
  const nursery = lot.nurseryId ? L().nurseries.find((n) => n.id === lot.nurseryId) : undefined;
  const batch = nursery?.batches.find((b) => b.id === lot.batchId);
  const steps: TraceStep[] = [{ at: lot.createdAt, kind: 'RECEIVED', by: lot.createdBy, detail: { lot: lot.number, source: lot.source, supplier: lot.supplierName ?? '' } }];
  for (const a of L().allocations.filter((x) => x.orgId === orgId && x.codes.includes(real))) {
    steps.push({ at: a.createdAt, kind: a.kind, by: a.createdBy, detail: { agentId: a.agentId ?? '', farmerId: a.farmerId ?? '', buyer: a.buyer?.name ?? '' } });
  }
  for (const m of L().movements.filter((x) => x.orgId === orgId && x.codes.includes(real))) steps.push({ at: m.at, kind: m.kind, by: m.by, detail: { agentId: m.agentId ?? '', toAgentId: m.toAgentId ?? '', reason: m.reason ?? '' } });
  const tree = L().trees.find((t) => t.orgId === orgId && t.code === real);
  for (const v of tree?.visits ?? []) steps.push({ at: v.at, kind: 'VISIT', by: v.by, detail: { round: v.round, state: v.state } });
  steps.sort((a, b) => a.at.localeCompare(b.at));
  const status = tree ? 'PLANTED' as const : lot.writtenOff?.includes(real) ? 'DAMAGED' as const : lot.returned?.includes(real) ? 'RETURNED' as const
    : L().allocations.some((a) => a.orgId === orgId && (a.kind === 'TO_AGENT' || a.kind === 'TO_BUYER' || a.kind === 'TO_COMPANY') && a.codes.includes(real)) ? 'ASSIGNED' as const : 'IN_STOCK' as const;
  return { code: real, lot, nursery, batch, originKnown: lot.source === 'NURSERY' ? !!nursery : !!lot.supplierName, tree, steps, status };
}

/** A lot's own story: received, assignments and every later movement, newest first, with the running balance. */
export function lotHistory(lot: SeedlingLot) {
  const allocs = L().allocations.filter((a) => a.lotId === lot.id && a.kind !== 'TO_FARMER');
  const movements = L().movements.filter((m) => m.lotId === lot.id);
  const assigned = allocs.reduce((s, a) => s + a.quantity, 0);
  return {
    available: lotAvailable(lot).length, assigned, damaged: lot.writtenOff?.length ?? 0, returned: lot.returned?.length ?? 0,
    allocations: allocs, movements: [...movements].sort((a, b) => b.at.localeCompare(a.at)),
  };
}

// ================================================================ CCR on the web (change 7)

export type CcrInput = Omit<CcrDetails, 'updatedAt' | 'updatedBy' | 'device'>;

/** Add or correct the nursery's CCR details. The previous values are kept; mobile capture is unchanged. */
export function saveCcr(nurseryId: string, input: CcrInput, actorId: string, device: Device = 'web') {
  const n = L().nurseries.find((x) => x.id === nurseryId);
  if (!n) throw new Error('notFound');
  if (!input.name.trim()) throw new Error('nameRequired');
  if (!/^\+?[\d\s-]{7,}$/.test(input.phone.trim())) throw new Error('phone');
  if (input.since && input.since > now().slice(0, 10)) throw new Error('futureDate');
  const at = now();
  const next: CcrDetails = { ...input, name: input.name.trim(), phone: input.phone.trim(), updatedAt: at, updatedBy: actorId, device };
  L().updateNursery(nurseryId, { ccr: next, ccrHistory: [...(n.ccrHistory ?? []), { at, by: actorId, device, before: n.ccr }] });
  log(n.orgId, 'nursery', nurseryId, n.ccr ? 'nursery.ccrUpdated' : 'nursery.ccrAdded', { name: next.name }, actorId, device);
  return L().nurseries.find((x) => x.id === nurseryId)!;
}

// ================================================================ Nursery management records (change 8)

/** Evidence each activity needs before it can be saved (defaults; the company can change them). */
export const DEFAULT_EVIDENCE: Record<NurseryActivityType, boolean> = { TRAINING: true, PEST_CONTROL: true, CLEANING: false, GRAFTING: false, OTHER: false };
export const evidenceRequired = (orgId: string, type: NurseryActivityType) => settingsOf(orgId).land.activityEvidence?.[type] ?? DEFAULT_EVIDENCE[type];

export type ActivityInput = Omit<NurseryActivity, 'id' | 'at' | 'by' | 'device' | 'evidence' | 'edits'> & { evidence: Pick<NurseryEvidence, 'kind' | 'name'>[] };

/** The fields that make an activity complete, per type. Returns the first problem, or nothing. */
export function activityProblem(orgId: string, a: ActivityInput): string | undefined {
  if (!a.date) return 'dateRequired';
  if (a.date > now().slice(0, 10)) return 'futureDate';
  if (a.type === 'TRAINING') {
    if (!a.topic?.trim()) return 'topicRequired';
    if (!a.attendees || a.attendees.women + a.attendees.men <= 0) return 'attendeesRequired';
  }
  if (a.type === 'PEST_CONTROL' && (!a.pest?.trim() || !a.treatment?.trim())) return 'pestRequired';
  if (a.type === 'CLEANING' && !a.area?.trim()) return 'areaRequired';
  if (a.type === 'GRAFTING' && (!a.material || !a.movement || !(Number(a.quantity) > 0))) return 'graftingRequired';
  if (a.type === 'OTHER' && !a.notes?.trim()) return 'notesRequired';
  if (evidenceRequired(orgId, a.type) && !a.evidence.length) return 'evidenceRequired';
  if (a.type === 'TRAINING' && evidenceRequired(orgId, a.type) && !a.evidence.some((e) => e.kind === 'ATTENDANCE')) return 'attendanceRequired';
  return undefined;
}

export function recordNurseryActivity(nurseryId: string, input: ActivityInput, actorId: string, device: Device = 'web'): NurseryActivity {
  const n = L().nurseries.find((x) => x.id === nurseryId);
  if (!n) throw new Error('notFound');
  if (input.type === 'GRAFTING' && input.movement === 'USED' && input.material && (input.quantity ?? 0) > graftingStock(n)[input.material]) throw new Error('moreThanInStock');
  const problem = activityProblem(n.orgId, input);
  if (problem) throw new Error(problem);
  const at = now();
  const a: NurseryActivity = { ...input, id: uid('nact'), at, by: actorId, device, evidence: input.evidence.map((e) => ({ id: uid('ev'), ...e, at, by: actorId })) };
  L().updateNursery(nurseryId, { activities: [...(n.activities ?? []), a] });
  log(n.orgId, 'nursery', nurseryId, 'nursery.activity', { type: input.type }, actorId, device);
  return a;
}

/** Correct an activity: the record before the change is kept with who changed it and when. */
export function editNurseryActivity(nurseryId: string, activityId: string, patch: ActivityInput, actorId: string) {
  const n = L().nurseries.find((x) => x.id === nurseryId)!;
  const cur = (n.activities ?? []).find((x) => x.id === activityId);
  if (!cur) throw new Error('notFound');
  const merged = { ...patch, evidence: patch.evidence };
  const problem = activityProblem(n.orgId, merged);
  if (problem) throw new Error(problem);
  const at = now();
  const { edits, ...before } = cur;
  const keep = new Map(cur.evidence.map((e) => [`${e.kind}|${e.name}`, e]));
  const next: NurseryActivity = { ...cur, ...patch, evidence: patch.evidence.map((e) => keep.get(`${e.kind}|${e.name}`) ?? { id: uid('ev'), ...e, at, by: actorId }), edits: [...(edits ?? []), { at, by: actorId, before }] };
  L().updateNursery(nurseryId, { activities: (n.activities ?? []).map((x) => (x.id === activityId ? next : x)) });
  log(n.orgId, 'nursery', nurseryId, 'nursery.activityEdited', { type: next.type }, actorId);
  return next;
}

/** Scions and rootstock in hand: received minus used. */
export function graftingStock(n: Pick<Nursery, 'activities'>) {
  const out = { SCION: 0, ROOTSTOCK: 0 };
  for (const a of n.activities ?? []) if (a.type === 'GRAFTING' && a.material) out[a.material] += (a.movement === 'USED' ? -1 : 1) * (a.quantity ?? 0);
  return out;
}

// ================================================================ Monitoring exports (change 9)

/**
 * Monitored trees: one row per monitoring visit in the range, following the screen's filters, for
 * internal and commission reporting. The range is limited by the company setting (366 days by
 * default), not 30 days.
 */
export function exportRangeProblem(orgId: string, from: string, to: string): string | undefined {
  if (!from || !to) return 'rangeRequired';
  if (to < from) return 'rangeOrder';
  const days = Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY) + 1;
  return days > settingsOf(orgId).land.exportMaxDays ? 'rangeTooLong' : undefined;
}

export function monitoredTreeRows(trees: Tree[], settings: OrgSettings, f: MonitoringFilter) {
  return monitoringSummary(trees, settings, f).rows.sort((a, b) => a.v.at.localeCompare(b.v.at));
}

/** Monitored seedlings: one row per batch per nursery monitoring round done in the range. */
export function monitoredSeedlingRows(nurseries: Nursery[], f: NurseryFilter) {
  const out: { nursery: Nursery; round: Nursery['rounds'][number]; batch: Nursery['batches'][number]; values: Nursery['rounds'][number]['values'][number] }[] = [];
  for (const n of nurseries) {
    if (f.agentId && n.agentId !== f.agentId) continue;
    for (const r of n.rounds) {
      if (!r.doneAt || !inRange(r.doneAt, f)) continue;
      for (const v of r.values) { const b = n.batches.find((x) => x.id === v.batchId); if (b) out.push({ nursery: n, round: r, batch: b, values: v }); }
    }
  }
  return out.sort((a, b) => a.round.doneAt!.localeCompare(b.round.doneAt!));
}

/** Per agent: monitoring work done in the range (for commission-related calculations). */
export function commissionSummary(trees: Tree[], nurseries: Nursery[], f: { from: string; to: string }) {
  const m = new Map<string, { treeVisits: number; alive: number; dead: number; nurseryRounds: number }>();
  const get = (id: string) => m.get(id) ?? { treeVisits: 0, alive: 0, dead: 0, nurseryRounds: 0 };
  for (const t of trees) for (const v of t.visits) if (inRange(v.at, f)) { const x = get(v.by); x.treeVisits++; if (v.state === 'ALIVE') x.alive++; if (v.state === 'DEAD') x.dead++; m.set(v.by, x); }
  for (const n of nurseries) for (const r of n.rounds) if (r.doneAt && r.by && inRange(r.doneAt, f)) { const x = get(r.by); x.nurseryRounds++; m.set(r.by, x); }
  return [...m.entries()].map(([userId, x]) => ({ userId, ...x }));
}
