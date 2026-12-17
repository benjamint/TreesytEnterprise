import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSeed, ORG } from '@/data/seed';
import { useAccessStore } from '@/stores/accessStore';
import { useActivityStore } from '@/stores/activityStore';
import { useAgentStore } from '@/stores/agentStore';
import { useCommunityStore } from '@/stores/communityStore';
import { useFarmerStore } from '@/stores/farmerStore';
import { useLandStore } from '@/stores/landStore';
import { useMobileSessionStore } from '@/stores/mobileSessionStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useOutboxStore } from '@/stores/outboxStore';
import { usePlatformStore } from '@/stores/platformStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { assignToAgent, lotAvailable, nurseryTotals, seedlingStock } from './landService';
import {
  activityProblem, adjustAssignment, assignToBuyer, attachPayment, editNurseryActivity, exportRangeProblem, graftingStock, heldCodes, markGenuine, monitoringSummary,
  moveToAgent, nurseryInPeriod, nurseryRates, nurseryTimeline, recordNurseryActivity, releaseSeedlings, removeTestTrees, restoreRemovedTrees, saveCcr, scanForTestData,
  testDataReasons, traceSeedling, treePeriod,
} from './greenTracker';
import { resetRepeatGuard, saveOrQueue, simulateWeakSignal, syncOutbox } from './mobileSync';
import './mobileHandlers';

vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), latency: async () => {} }));

const ACTOR = 'u_test';
const L = () => useLandStore.getState();
const settings = () => useSettingsStore.getState().settings[ORG.vitara]!;

function load() {
  const s = buildSeed(new Date('2026-10-18T10:00:00Z'));
  useSettingsStore.setState({ settings: s.settings, sequences: s.sequences, seeded: true });
  usePlatformStore.setState({ orgs: s.orgs, plans: s.plans, grants: s.grants, seeded: true });
  useAccessStore.setState({ users: s.users, memberships: s.memberships, roles: s.roles, seeded: true });
  useAgentStore.setState({ agents: s.agents, seeded: true } as never);
  useCommunityStore.setState({ communities: s.communities, seeded: true } as never);
  useFarmerStore.setState({ farmers: s.farmers, seeded: true });
  useLandStore.setState({ plots: s.plots, trees: s.trees, nurseries: s.nurseries, lots: s.seedlingLots, allocations: s.seedlingAllocations, movements: s.seedlingMovements, removedTrees: [], lossZones: s.lossZones, eudrLots: s.eudrLots, statements: s.statements, projects: s.carbonProjects, seeded: true });
  useActivityStore.setState({ audit: [], activity: [], seeded: true });
  useNotificationStore.setState({ notifications: [], outbox: [], seeded: true });
  useOutboxStore.setState({ items: [] });
  return s;
}

const trees = () => L().trees.filter((t) => t.orgId === ORG.vitara);
const nurseries = () => L().nurseries.filter((n) => n.orgId === ORG.vitara);

beforeEach(() => { load(); });

describe('Change 1: tree monitoring periods', () => {
  it('names each round: planting, primary, secondary n', () => {
    expect(treePeriod(0).kind).toBe('PLANTING');
    expect(treePeriod(1).kind).toBe('PRIMARY');
    expect(treePeriod(3)).toEqual({ kind: 'SECONDARY', seq: 2 });
  });

  it('counts every period from its own visits, so later periods are not empty', () => {
    const s = monitoringSummary(trees(), settings(), {});
    const withVisits = s.periods.filter((p) => p.visits > 0);
    expect(withVisits.length).toBeGreaterThanOrEqual(2);
    // Each period's figures add up and carry the dates they come from.
    for (const p of withVisits) {
      expect(p.alive + p.dead + p.notFound).toBe(p.visits);
      expect(p.firstAt! <= p.lastAt!).toBe(true);
    }
    // The second period is counted from its own visits even though trees have moved on.
    const second = s.periods.find((p) => p.round === 2);
    if (second && second.visits) expect(monitoringSummary(trees(), settings(), { round: 2 }).visits).toBe(second.visits);
  });

  it('shows dead trees and filters by agent and date range', () => {
    const all = monitoringSummary(trees(), settings(), {});
    expect(all.dead).toBeGreaterThan(0);
    const anyVisit = all.rows[0]!;
    const byAgent = monitoringSummary(trees(), settings(), { agentUserId: anyVisit.v.by });
    expect(byAgent.rows.every((r) => r.v.by === anyVisit.v.by)).toBe(true);
    const none = monitoringSummary(trees(), settings(), { from: '2099-01-01' });
    expect(none.trees).toBe(0);
    expect(none.visits).toBe(0);
  });
});

describe('Change 2: nursery filtering and consistent rates', () => {
  it('includes a nursery registered earlier when it had activity in the period', () => {
    const n = nurseries().find((x) => (x.activities ?? []).length > 0)!;
    const act = n.activities![0]!;
    expect(n.createdAt.slice(0, 10) < act.date).toBe(true);
    expect(nurseryInPeriod(n, { from: act.date, to: act.date })).toBe(true);
    expect(nurseryInPeriod(n, { from: '2099-01-01', to: '2099-12-31' })).toBe(false);
  });

  it('uses one rate everywhere: germinated over potted, alive over germinated', () => {
    const all = nurseries();
    const pooled = nurseryRates(all);
    const potted = all.flatMap((n) => n.batches).reduce((s, b) => s + b.potted, 0);
    const germ = all.flatMap((n) => n.batches).reduce((s, b) => s + b.germinated, 0);
    expect(pooled.germinationPct).toBe(Math.round((germ / potted) * 1000) / 10);
    for (const n of all) expect(nurseryRates([n])).toEqual(nurseryTotals(n));
  });
});

describe('Change 3: test data on the production map', () => {
  it('flags test-looking records but leaves genuine ones alone', () => {
    const flagged = trees().filter((t) => t.review?.status === 'SUSPECTED');
    expect(flagged.length).toBeGreaterThan(0);
    expect(testDataReasons(flagged[0]!)).toContain('code');
    const genuine = trees().find((t) => !t.review)!;
    expect(testDataReasons(genuine)).toEqual([]);
  });

  it('removes only flagged records, with a reason, and can restore them', () => {
    const flagged = trees().filter((t) => t.review?.status === 'SUSPECTED').map((t) => t.id);
    const genuine = trees().find((t) => !t.review)!;
    expect(() => removeTestTrees(ORG.vitara, flagged, '  ', ACTOR)).toThrow('reasonRequired');
    expect(() => removeTestTrees(ORG.vitara, [genuine.id], 'test', ACTOR)).toThrow();
    const before = trees().length;
    expect(removeTestTrees(ORG.vitara, flagged.slice(0, 2), 'Confirmed training test', ACTOR)).toBe(2);
    expect(trees().length).toBe(before - 2);
    expect(L().removedTrees.map((t) => t.removalReason)).toEqual(['Confirmed training test', 'Confirmed training test']);
    restoreRemovedTrees(ORG.vitara, [flagged[0]!], ACTOR);
    expect(trees().find((t) => t.id === flagged[0])?.review?.status).toBe('GENUINE');
  });

  it('marking genuine clears the flag and a re-scan does not flag it again', () => {
    const id = trees().find((t) => t.review?.status === 'SUSPECTED')!.id;
    markGenuine(ORG.vitara, [id], ACTOR);
    scanForTestData(ORG.vitara, ACTOR);
    expect(trees().find((t) => t.id === id)?.review?.status).toBe('GENUINE');
  });
});

describe('Change 4: nursery history and seedling traceability', () => {
  it('lists nursery events newest first', () => {
    const n = nurseries().find((x) => (x.activities ?? []).length > 0)!;
    const ev = nurseryTimeline(n);
    expect(ev.length).toBeGreaterThan(2);
    for (let i = 1; i < ev.length; i++) expect(ev[i - 1]!.at >= ev[i]!.at).toBe(true);
  });

  it('traces a code back to its nursery, and says when the source is unknown', () => {
    const lot = L().lots.find((l) => l.orgId === ORG.vitara && l.source === 'NURSERY')!;
    const r = traceSeedling(ORG.vitara, lot.codes[0]!.toLowerCase())!;
    expect(r.nursery?.id).toBe(lot.nurseryId);
    expect(r.originKnown).toBe(true);
    useLandStore.setState({ nurseries: L().nurseries.filter((n) => n.id !== lot.nurseryId) });
    expect(traceSeedling(ORG.vitara, lot.codes[0]!)!.originKnown).toBe(false);
    expect(traceSeedling(ORG.vitara, 'NOPE-000')).toBeUndefined();
  });
});

describe('Change 5: assignment quantities and movements', () => {
  const freshAgentAssignment = () => {
    const lot = L().lots.find((l) => l.orgId === ORG.vitara && lotAvailable(l).length >= 60)!;
    expect(lot).toBeTruthy();
    const agent = useAgentStore.getState().agents.find((a) => a.orgId === ORG.vitara)!;
    assignToAgent(lot.id, agent.id, 40, ACTOR);
    return L().allocations.filter((a) => a.kind === 'TO_AGENT' && a.lotId === lot.id).at(-1)!;
  };

  it('keeps the previous and new quantity when an assignment changes', () => {
    const a = freshAgentAssignment();
    adjustAssignment(a.id, 50, 'More land ready', ACTOR);
    adjustAssignment(a.id, 30, '', ACTOR);
    const now = L().allocations.find((x) => x.id === a.id)!;
    expect(now.quantity).toBe(30);
    expect(now.codes).toHaveLength(30);
    expect(now.history?.map((h) => [h.from, h.to])).toEqual([[40, 50], [50, 30]]);
    expect(() => adjustAssignment(a.id, 30, '', ACTOR)).toThrow('sameQuantity');
  });

  it('follows the meeting example: 2,000 picked, 1,500 given, 100 died, 400 returned', () => {
    // Scaled to the seed: picked 40, 25 given to farmers, 5 damaged, 10 returned.
    const a = freshAgentAssignment();
    useLandStore.setState({ allocations: [...L().allocations, { ...a, id: 'al_farm', kind: 'TO_FARMER', quantity: 25, codes: a.codes.slice(0, 25), farmerId: 'f_x' }] });
    expect(heldCodes(L().allocations.find((x) => x.id === a.id)!)).toHaveLength(15);
    releaseSeedlings(a.id, 'DAMAGED', 5, 'Dried out in transport', ACTOR);
    releaseSeedlings(a.id, 'RETURNED', 10, '', ACTOR);
    const now = L().allocations.find((x) => x.id === a.id)!;
    expect(heldCodes(now)).toHaveLength(0);
    expect(() => releaseSeedlings(a.id, 'RETURNED', 1, '', ACTOR)).toThrow('moreThanHeld');
    expect(() => releaseSeedlings(a.id, 'DAMAGED', 0, '', ACTOR)).toThrow();
    const kinds = L().movements.filter((m) => m.allocationId === a.id).map((m) => [m.kind, m.quantity]);
    expect(kinds).toEqual(expect.arrayContaining([['DAMAGED', 5], ['RETURNED', 10]]));
    expect(kinds).toHaveLength(2);
    // Damaged seedlings never come back into stock.
    const lot = L().lots.find((l) => l.id === a.lotId)!;
    expect(lotAvailable(lot).some((c) => lot.writtenOff?.includes(c))).toBe(false);
  });

  it('recall needs a reason; move creates a new assignment for the other agent', () => {
    const a = freshAgentAssignment();
    expect(() => releaseSeedlings(a.id, 'RECALLED', 5, '', ACTOR)).toThrow('reasonRequired');
    const other = useAgentStore.getState().agents.find((x) => x.orgId === ORG.vitara && x.id !== a.agentId)!;
    const moved = moveToAgent(a.id, other.id, 10, 'Covering the next village', ACTOR);
    expect(moved.agentId).toBe(other.id);
    expect(moved.quantity).toBe(10);
    expect(L().allocations.find((x) => x.id === a.id)!.quantity).toBe(30);
  });

  it('stock shows buyers, returned and damaged', () => {
    const row = seedlingStock(ORG.vitara).find((r) => r.damaged > 0 || r.returned > 0 || r.withBuyers > 0);
    expect(row).toBeTruthy();
  });
});

describe('Change 6: buyers with proof of payment', () => {
  const lot = () => L().lots.find((l) => l.orgId === ORG.vitara && lotAvailable(l).length >= 20)!;
  const pay = { amountMinor: 50_000, currency: 'GHS', method: 'MOBILE_MONEY' as const, paidAt: '2026-10-01' };

  it('requires proof by default', () => {
    expect(() => assignToBuyer({ lotId: lot().id, buyer: { name: 'Green Ridge Farms', kind: 'ORGANISATION' }, quantity: 10, payment: pay, actorId: ACTOR })).toThrow('proofRequired');
    const a = assignToBuyer({ lotId: lot().id, buyer: { name: 'Green Ridge Farms', kind: 'ORGANISATION' }, quantity: 10, payment: { ...pay, proofName: 'momo.jpg' }, actorId: ACTOR });
    expect(a.payment?.proof?.name).toBe('momo.jpg');
    expect(a.codes).toHaveLength(10);
  });

  it('can be saved without proof when the company allows it, and the proof attached later', () => {
    const s = settings();
    useSettingsStore.setState({ settings: { ...useSettingsStore.getState().settings, [ORG.vitara]: { ...s, land: { ...s.land, buyerProofRequired: false } } } });
    const a = assignToBuyer({ lotId: lot().id, buyer: { name: 'Yaa Owusu', kind: 'INDIVIDUAL' }, quantity: 5, actorId: ACTOR });
    expect(a.payment).toBeUndefined();
    attachPayment(a.id, { ...pay, proofName: 'receipt.jpg' }, ACTOR);
    expect(L().allocations.find((x) => x.id === a.id)?.payment?.proof?.name).toBe('receipt.jpg');
  });
});

describe('Changes 7 and 8: CCR and management records', () => {
  it('adds and corrects CCR details, keeping the previous values', () => {
    const n = nurseries().find((x) => !x.ccr)!;
    expect(() => saveCcr(n.id, { name: ' ', phone: '0244000000' }, ACTOR)).toThrow('nameRequired');
    saveCcr(n.id, { name: 'Abena Darko', phone: '0244000000' }, ACTOR);
    saveCcr(n.id, { name: 'Abena Darko', phone: '0201111111' }, ACTOR);
    const now = L().nurseries.find((x) => x.id === n.id)!;
    expect(now.ccr?.phone).toBe('0201111111');
    expect(now.ccrHistory).toHaveLength(2);
    expect(now.ccrHistory![1]!.before?.phone).toBe('0244000000');
  });

  it('checks the fields and evidence each activity needs', () => {
    const base = { date: '2026-10-01', evidence: [] };
    expect(activityProblem(ORG.vitara, { ...base, type: 'TRAINING', topic: 'Watering', attendees: { women: 3, men: 2 } })).toBe('evidenceRequired');
    expect(activityProblem(ORG.vitara, { ...base, type: 'TRAINING', topic: 'Watering', attendees: { women: 3, men: 2 }, evidence: [{ kind: 'PHOTO', name: 'a.jpg' }] })).toBe('attendanceRequired');
    expect(activityProblem(ORG.vitara, { ...base, type: 'CLEANING', area: 'Beds' })).toBeUndefined();
    expect(activityProblem(ORG.vitara, { ...base, type: 'GRAFTING', material: 'SCION', movement: 'RECEIVED' })).toBe('graftingRequired');
    expect(activityProblem(ORG.vitara, { ...base, date: '2999-01-01', type: 'CLEANING', area: 'Beds' })).toBe('futureDate');
  });

  it('tracks grafting stock and keeps the record before an edit', () => {
    const n = nurseries()[0]!;
    const start = graftingStock(L().nurseries.find((x) => x.id === n.id)!);
    const a = recordNurseryActivity(n.id, { type: 'GRAFTING', date: '2026-10-02', material: 'ROOTSTOCK', movement: 'RECEIVED', quantity: 40, evidence: [] }, ACTOR);
    expect(() => recordNurseryActivity(n.id, { type: 'GRAFTING', date: '2026-10-03', material: 'ROOTSTOCK', movement: 'USED', quantity: start.ROOTSTOCK + 41, evidence: [] }, ACTOR)).toThrow('moreThanInStock');
    editNurseryActivity(n.id, a.id, { type: 'GRAFTING', date: '2026-10-02', material: 'ROOTSTOCK', movement: 'RECEIVED', quantity: 30, evidence: [] }, ACTOR);
    const now = L().nurseries.find((x) => x.id === n.id)!;
    expect(graftingStock(now).ROOTSTOCK).toBe(start.ROOTSTOCK + 30);
    expect(now.activities!.find((x) => x.id === a.id)!.edits![0]!.before.quantity).toBe(40);
  });
});

describe('Change 9: export range', () => {
  it('allows a year, not just 30 days, and rejects bad ranges', () => {
    expect(exportRangeProblem(ORG.vitara, '2026-01-01', '2026-12-31')).toBeUndefined();
    expect(exportRangeProblem(ORG.vitara, '2026-02-01', '2026-01-01')).toBe('rangeOrder');
    expect(exportRangeProblem(ORG.vitara, '2024-01-01', '2026-01-01')).toBe('rangeTooLong');
    expect(exportRangeProblem(ORG.vitara, '', '2026-01-01')).toBe('rangeRequired');
  });
});

describe('Change 10: reliable sync of monitoring', () => {
  const visit = () => {
    const tree = trees().find((t) => t.state === 'ALIVE' && !t.review)!;
    return { orgId: ORG.vitara, userId: 'u_kwame', type: 'treeVisit' as const, label: tree.code, payload: { treeId: tree.id, state: 'ALIVE', heightM: 1.2, rating: 4, issues: [], photos: ['tree.jpg'], answers: {} } };
  };

  it('does not save the same monitoring entry twice', async () => {
    resetRepeatGuard();
    useMobileSessionStore.setState({ online: false });
    const v = visit();
    expect((await saveOrQueue(v)).duplicate).toBeUndefined();
    expect((await saveOrQueue(v)).duplicate).toBe(true);
    expect(useOutboxStore.getState().items).toHaveLength(1);
  });

  it('keeps a record and its photos together: nothing is written until the photos arrive', async () => {
    resetRepeatGuard();
    useMobileSessionStore.setState({ online: false, orgId: ORG.vitara });
    const v = visit();
    await saveOrQueue(v);
    const before = trees().find((t) => t.id === v.payload.treeId)!.visits.length;
    useMobileSessionStore.setState({ online: true });
    simulateWeakSignal(true);
    const [r] = await syncOutbox('u_kwame');
    expect(r).toMatchObject({ outcome: 'error', error: 'photosFailed', photos: 1, attempts: 1 });
    expect(trees().find((t) => t.id === v.payload.treeId)!.visits.length).toBe(before);
    expect(useOutboxStore.getState().items[0]).toMatchObject({ status: 'error', attempts: 1 });
    simulateWeakSignal(false);
    const [r2] = await syncOutbox('u_kwame');
    expect(r2!.outcome).toBe('synced');
    expect(trees().find((t) => t.id === v.payload.treeId)!.visits.length).toBe(before + 1);
    expect(useOutboxStore.getState().items).toHaveLength(0);
    // Saving it again right after is caught as a repeat.
    expect((await saveOrQueue(v)).duplicate).toBe(true);
  });
});
