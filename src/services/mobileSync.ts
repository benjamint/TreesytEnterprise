import { latency, uid } from '@/lib/utils';
import { announce } from '@/stores/persistence';
import { useAccessStore } from '@/stores/accessStore';
import { useMobileSessionStore } from '@/stores/mobileSessionStore';
import { useOutboxStore, type OutboxItem, type OutboxType } from '@/stores/outboxStore';
import { logBlockedSync, logSync, syncBlock } from './systemService';

/**
 * Mobile offline layer (PRD 4.3, M2): every save on the phone goes through `saveOrQueue`. Online it
 * is written to the shared stores at once; offline it waits in the outbox until Sync. Each item type
 * registers how it is applied and, for edits, how a newer server version (a conflict) is detected.
 */

export interface SyncHandler {
  apply: (item: OutboxItem) => unknown;
  /**
   * The parts a record is sent with (photos, farmer lists). A record is only written once every part
   * has arrived: if one fails, nothing is written and the whole item stays on the phone (Green Tracker change 10).
   */
  parts?: (item: OutboxItem) => { photos?: number; farmers?: number };
  /** The server's current `updatedAt` for an edit's record (conflict when newer than the base). */
  serverVersion?: (item: OutboxItem) => string | undefined;
}
const handlers = new Map<OutboxType, SyncHandler>();
export function registerSyncHandler(type: OutboxType, h: SyncHandler) { handlers.set(type, h); }

export interface QueueInput { orgId: string; userId: string; type: OutboxType; label: string; payload: unknown; base?: OutboxItem['base'] }

/** Monitoring saves that must not be submitted twice without the agent knowing. */
const GUARDED: OutboxType[] = ['treeVisit', 'nurseryRound', 'nursery', 'seedlingAllocation'];
const REPEAT_WINDOW_MS = 10 * 60_000;
const recent = new Map<string, number>();

const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v as object).sort().map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v) ?? '');
export const fingerprintOf = (input: Pick<QueueInput, 'userId' | 'type' | 'payload'>) => `${input.userId}|${input.type}|${stable(input.payload)}`;

/** Test hook: forget the recent saves (the repeat window). */
export function resetRepeatGuard() { recent.clear(); }

/**
 * Save now when online, or keep on the phone until Sync. Returns whether it was queued. A monitoring
 * save identical to one already waiting, or saved in the last few minutes, is not saved again:
 * `duplicate` tells the screen to say so instead of creating a second record.
 */
export async function saveOrQueue<R = unknown>(input: QueueInput): Promise<{ queued: boolean; result?: R; duplicate?: boolean }> {
  const fingerprint = GUARDED.includes(input.type) ? fingerprintOf(input) : undefined;
  if (fingerprint) {
    const waiting = useOutboxStore.getState().items.some((i) => i.fingerprint === fingerprint);
    if (waiting) return { queued: true, duplicate: true };
    const at = recent.get(fingerprint);
    if (at && Date.now() - at < REPEAT_WINDOW_MS) return { queued: false, duplicate: true };
  }
  const item: OutboxItem = { id: uid('ob'), createdAt: new Date().toISOString(), ...input, fingerprint };
  if (!useMobileSessionStore.getState().online) {
    useOutboxStore.getState().add(item);
    return { queued: true };
  }
  const result = (await handlers.get(item.type)?.apply(item)) as R | undefined;
  if (fingerprint) recent.set(fingerprint, Date.now());
  announce('mobileSaved', { label: item.label, name: nameOf(item.userId) });
  return { queued: false, result };
}

/** What a queued item carries besides the record itself (shown on the Sync screen). */
export const partsOf = (item: OutboxItem) => handlers.get(item.type)?.parts?.(item) ?? {};

/** Demo of a weak signal: the next sync's photo and farmer-list uploads fail (records with them stay on the phone). */
let failAttachments = false;
export function simulateWeakSignal(on: boolean) { failAttachments = on; }
export const weakSignal = () => failAttachments;

export interface SyncResult { id: string; label: string; type: OutboxType; outcome: 'synced' | 'conflict' | 'error'; error?: string; photos?: number; farmers?: number; attempts?: number }

const nameOf = (userId: string) => useAccessStore.getState().users.find((u) => u.id === userId)?.name ?? '';

/** When the office last changed the record behind an edit (for the conflict message). */
export const serverVersionOf = (item: OutboxItem) => (item.base ? handlers.get(item.type)?.serverVersion?.(item) : undefined);

const isConflict = (item: OutboxItem) => {
  const server = serverVersionOf(item);
  return !!(server && item.base && server > item.base.updatedAt);
};

/** Sync the user's outbox item by item, oldest first. Conflicts stay on the phone for a decision. */
export async function syncOutbox(userId: string, onResult?: (r: SyncResult) => void): Promise<SyncResult[]> {
  const items = useOutboxStore.getState().items.filter((i) => i.userId === userId);
  const out: SyncResult[] = [];
  const orgId = useMobileSessionStore.getState().orgId ?? items[0]?.orgId ?? '';
  // The office can sign a phone out or require an update (PRD K3): nothing syncs until then.
  const block = syncBlock(userId, orgId);
  if (block) {
    logBlockedSync(userId, orgId, block, items.length);
    throw new Error(block);
  }
  const started = performance.now();
  for (const item of items) {
    await latency(250, 500);
    let r: SyncResult;
    const parts = partsOf(item);
    const attempts = (item.attempts ?? 0) + 1;
    const base = { id: item.id, label: item.label, type: item.type, attempts, ...parts };
    if (isConflict(item)) {
      useOutboxStore.getState().update(item.id, { status: 'conflict', attempts, lastTriedAt: new Date().toISOString() });
      r = { ...base, outcome: 'conflict' };
    } else {
      try {
        // All or nothing: the photos and farmer lists go up first; the record is written only when they all arrived.
        if (failAttachments && ((parts.photos ?? 0) > 0 || (parts.farmers ?? 0) > 0)) throw new Error((parts.photos ?? 0) > 0 ? 'photosFailed' : 'farmersFailed');
        await handlers.get(item.type)?.apply(item);
        useOutboxStore.getState().remove([item.id]);
        if (item.fingerprint) recent.set(item.fingerprint, Date.now());
        r = { ...base, outcome: 'synced' };
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        useOutboxStore.getState().update(item.id, { status: 'error', error, attempts, lastTriedAt: new Date().toISOString() });
        r = { ...base, outcome: 'error', error };
      }
    }
    out.push(r);
    onResult?.(r);
  }
  useMobileSessionStore.getState().markSynced();
  logSync(userId, orgId, items, out, Math.round(performance.now() - started));
  const synced = out.filter((r) => r.outcome === 'synced').length;
  if (synced) announce('mobileSynced', { count: synced, name: nameOf(userId) });
  return out;
}

/** Keep mine: apply the phone's version over the server's. Keep server: drop the phone's change. */
export async function resolveConflict(id: string, choice: 'mine' | 'server') {
  const item = useOutboxStore.getState().items.find((i) => i.id === id);
  if (!item) return;
  if (choice === 'mine') await handlers.get(item.type)?.apply(item);
  useOutboxStore.getState().remove([id]);
}

/** Rough size of what the phone sends, for the data-usage line on the Sync screen. */
export function payloadKb(items: OutboxItem[]) {
  return Math.max(1, Math.round(items.reduce((s, i) => s + JSON.stringify(i.payload ?? {}).length, 0) / 1024));
}
