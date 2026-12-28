'use client';
import { createClient, type Session } from '@supabase/supabase-js';
import { useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { createStore, useStore as useZustand, type StoreApi } from 'zustand';
import { SUPABASE_KEY, SUPABASE_URL, fromRow, toRow } from './api';
import { uniqueSlug } from './engine';
import { seedAvailability, seedSettings } from './seed';
import { StoreContext, useKeepFresh, type State } from './store';
import type { Availability, Booking, BookingStatus, Category, Option, Settings, Style } from './types';

export type NewBooking = Omit<Booking, 'id' | 'ref' | 'photo' | 'status' | 'createdAt' | 'address'>;

export type StudioState = State & {
  bookings: Booking[];
  saveSettings: (s: Settings) => Promise<void>;
  saveAvailability: (a: Availability) => Promise<void>;
  saveCategories: (c: Category[]) => Promise<void>;
  saveAddOns: (a: Option[]) => Promise<void>;
  /** Creates or updates. New photos are uploaded first. */
  saveStyle: (s: Style) => Promise<void>;
  slugOf: (id: string) => string | undefined;
  deleteStyle: (id: string) => Promise<void>;
  moveStyle: (id: string, by: -1 | 1) => Promise<void>;
  /** False when the time is no longer free. */
  moveBooking: (id: string, date: string, start: number) => Promise<boolean>;
  /** Removes the person from these bookings, photos included. */
  eraseClients: (list: Booking[]) => Promise<void>;
  setStatus: (id: string, status: BookingStatus) => Promise<void>;
  /** Adds a confirmed booking and returns its id, or null when the time is taken. */
  addBooking: (b: NewBooking) => Promise<string | null>;
  /** Only to undo adding one; anything else is cancelled, so it stays on record. */
  deleteBooking: (id: string) => Promise<void>;
};

/** Links in invitation and password emails say what they are for in the address, which signing in then clears. */
const fromEmail = typeof window !== 'undefined' && /type=(recovery|invite)/.test(window.location.hash);
const db = createClient(SUPABASE_URL, SUPABASE_KEY);
export const auth = db.auth;

/** Every query goes through this, so a refused or failed one always throws. */
async function ok<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}
/** Runs a save and tells the owner if it didn't work. */
export async function attempt(work: () => Promise<unknown>): Promise<boolean> {
  try { await work(); return true; } catch (e) {
    console.error(e);
    toast.error('That didn’t save. Check your internet connection and try again.');
    return false;
  }
}

const PHOTOS = `${SUPABASE_URL}/storage/v1/object/public/styles/`;
const uploaded = (photos: string[]) => photos.filter((p) => p.startsWith(PHOTOS)).map((p) => p.slice(PHOTOS.length));

async function upload(photo: string) {
  if (!photo.startsWith('data:')) return photo;
  const name = `${crypto.randomUUID()}.jpg`;
  await ok(db.storage.from('styles').upload(name, await (await fetch(photo)).blob(), { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return PHOTOS + name;
}
const removePhotos = async (names: string[]) => { if (names.length) await db.storage.from('styles').remove(names); };

/** A link to a client's inspiration photo that works for an hour. */
export const inspirationUrl = async (name: string) => (await ok(db.storage.from('inspiration').createSignedUrl(name, 3600))).signedUrl;

type Row = Record<string, unknown>;
const toBooking = ({ client_name, client_phone, client_email, ...row }: Row) =>
  ({ styleId: '', photo: null, ...fromRow<Partial<Booking>>(row), client: { name: client_name, phone: client_phone, email: client_email } }) as Booking;

/** Replaces a whole short list, such as categories, keeping its order. */
async function saveList(table: 'categories' | 'add_ons', before: { id: string }[], after: { id: string }[]) {
  const gone = before.filter((x) => !after.some((y) => y.id === x.id)).map((x) => x.id);
  if (gone.length) await ok(db.from(table).delete().in('id', gone).select('id'));
  if (after.length) await ok(db.from(table).upsert(after.map((x, position) => ({ ...toRow(x), position }))).select('id'));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Keeps the old object wherever nothing changed, so a refresh never makes an open form look edited. */
const keep = <T,>(old: T, next: T): T => (same(old, next) ? old : next);
const keepList = <T extends { id: string }>(old: T[], next: T[]) => {
  const list = next.map((n) => { const o = old.find((x) => x.id === n.id); return o ? keep(o, n) : n; });
  return list.length === old.length && list.every((x, i) => x === old[i]) ? old : list;
};

const createStudio = () => createStore<StudioState>()((write, get) => {
  /** Counts changes made here, so a refresh that started before one can't undo it. */
  let edits = 0;
  const set: typeof write = (next) => { edits += 1; write(next); };
  return {
  settings: seedSettings, availability: seedAvailability, categories: [], addOns: [], styles: [], bookings: [], taken: [], ready: false,

  refresh: async () => {
    const before = edits;
    const [studio, categories, addOns, styles, bookings] = await Promise.all([
      ok(db.from('studio').select('settings, availability').single()),
      ok(db.from('categories').select().order('position').order('id')),
      ok(db.from('add_ons').select().order('position').order('id')),
      ok(db.from('styles').select().order('position').order('id')),
      ok(db.from('bookings').select().order('date', { ascending: false }).limit(1000)),
    ]);
    if (edits !== before) return;
    write((s) => {
      const list = keepList(s.bookings, (bookings as Row[]).map(toBooking));
      return {
        settings: keep(s.settings, studio.settings as Settings), availability: keep(s.availability, studio.availability as Availability),
        categories: keepList(s.categories, (categories as Row[]).map(fromRow<Category>)), addOns: keepList(s.addOns, (addOns as Row[]).map(fromRow<Option>)),
        styles: keepList(s.styles, (styles as Row[]).map(fromRow<Style>)), bookings: list, taken: list, ready: true,
      };
    });
  },

  saveSettings: async (settings) => { await ok(db.from('studio').update({ settings }).eq('id', true).select('id').single()); set({ settings }); },
  saveAvailability: async (availability) => { await ok(db.from('studio').update({ availability }).eq('id', true).select('id').single()); set({ availability }); },
  saveCategories: async (categories) => { await saveList('categories', get().categories, categories); set({ categories }); },
  saveAddOns: async (addOns) => { await saveList('add_ons', get().addOns, addOns); set({ addOns }); },

  saveStyle: async (style) => {
    const all = get().styles;
    const old = all.find((s) => s.id === style.id);
    const photos = await Promise.all(style.photos.map(upload));
    // Keep the address of an existing style so links already shared keep working.
    const saved: Style = {
      ...style, photos, slug: old?.slug ?? uniqueSlug(style.name, all.map((s) => s.slug)),
      position: old?.position ?? Math.min(0, ...all.map((s) => s.position ?? 0)) - 1,
    };
    await ok(db.from('styles').upsert(toRow(saved)).select('id').single());
    set((s) => ({ styles: old ? s.styles.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...s.styles] }));
    await removePhotos(uploaded(old?.photos ?? []).filter((n) => !uploaded(photos).includes(n)));
  },
  slugOf: (id) => get().styles.find((s) => s.id === id)?.slug,
  deleteStyle: async (id) => {
    const old = get().styles.find((s) => s.id === id);
    await ok(db.from('styles').delete().eq('id', id).select('id').single());
    set((s) => ({ styles: s.styles.filter((x) => x.id !== id) }));
    await removePhotos(uploaded(old?.photos ?? []));
  },
  moveStyle: async (id, by) => {
    const styles = [...get().styles];
    const from = styles.findIndex((x) => x.id === id), to = from + by;
    if (from < 0 || !styles[to]) return;
    const [a, b] = [styles[from], styles[to]];
    [styles[from], styles[to]] = [{ ...b, position: a.position }, { ...a, position: b.position }];
    await ok(db.from('styles').upsert([styles[from], styles[to]].map(toRow)).select('id'));
    set({ styles });
  },

  moveBooking: async (id, date, start) => {
    const { error } = await db.rpc('move_booking', { booking_id: id, on_date: date, start_at: start });
    if (error?.message === 'taken') { await get().refresh(); return false; }
    if (error) throw new Error(error.message);
    await get().refresh();
    return true;
  },
  addBooking: async ({ client, ...b }) => {
    const { data, error } = await db.rpc('add_booking', { booking: toRow({ ...b, clientName: client.name, clientPhone: client.phone, clientEmail: client.email }) });
    if (error?.message === 'taken') { await get().refresh(); return null; }
    if (error) throw new Error(error.message);
    // It is saved by now, so a failed refresh must not look like a failed booking.
    await get().refresh().catch(() => {});
    return data as string;
  },
  deleteBooking: async (id) => {
    await ok(db.from('bookings').delete().eq('id', id).select('id').single());
    set((s) => { const bookings = s.bookings.filter((b) => b.id !== id); return { bookings, taken: bookings }; });
  },
  eraseClients: async (list) => {
    await ok(db.rpc('erase_clients', { booking_ids: list.map((b) => b.id) }).select());
    // If this fails, the nightly clean-up deletes them.
    const photos = list.flatMap((b) => b.photo ?? []);
    if (photos.length) await db.storage.from('inspiration').remove(photos).catch(() => {});
    await get().refresh().catch(() => {});
  },
  setStatus: async (id, status) => {
    await ok(db.from('bookings').update({ status }).eq('id', id).select('id').single());
    set((s) => { const bookings = s.bookings.map((b) => (b.id === id ? { ...b, status } : b)); return { bookings, taken: bookings }; });
  },
  };
});

export function useStudio(): StudioState;
export function useStudio<T>(pick: (s: StudioState) => T): T;
export function useStudio<T>(pick?: (s: StudioState) => T) {
  const store = useContext(StoreContext) as StoreApi<StudioState> | null;
  if (!store) throw new Error('No studio here');
  return useZustand(store, pick ?? ((s) => s as unknown as T));
}

/** `stranger`: signed in, but not as the owner. `recovery`: followed the link in a password email. */
export type Access = 'checking' | 'out' | 'in' | 'stranger' | 'recovery';

export function StudioStore({ children }: { children: (access: Access, done: () => void) => React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(fromEmail);
  const [owner, setOwner] = useState<{ user: string; yes: boolean } | null>(null);
  const user = session?.user.id;
  // A new store for each account, so nothing stays behind after signing out.
  const [{ store, of }, setStore] = useState(() => ({ store: createStudio(), of: undefined as string | undefined }));
  if (of !== user) setStore({ store: createStudio(), of: user });

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event, s) => { setSession(s); if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user) return;
    let on = true, timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      // Only the owner can read this row; anyone else gets nothing.
      const { data, error } = await db.from('studio').select('id');
      if (!on) return;
      if (error) timer = setTimeout(check, 5_000); else setOwner({ user, yes: data.length > 0 });
    };
    void check();
    return () => { on = false; clearTimeout(timer); };
  }, [user]);

  const known = owner && owner.user === user;
  const access: Access = session === undefined ? 'checking' : !session ? 'out' : recovery ? 'recovery' : !known ? 'checking' : owner.yes ? 'in' : 'stranger';
  useKeepFresh(access === 'in' ? store.getState().refresh : null);
  return <StoreContext value={store as unknown as StoreApi<State>}>{children(access, () => setRecovery(false))}</StoreContext>;
}
