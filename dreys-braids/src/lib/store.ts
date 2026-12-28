'use client';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dayState, nowIn, uniqueSlug, type Now } from './engine';
import { sampleBookings, seedAddOns, seedAvailability, seedCategories, seedSettings, seedStyles } from './seed';
import type { Availability, Booking, BookingStatus, Category, Option, Settings, Style } from './types';

/**
 * The only place the UI reads or writes data. It keeps everything in this browser for now;
 * each action below maps to one Supabase call when the back end is connected.
 */
type State = {
  settings: Settings;
  categories: Category[];
  styles: Style[];
  addOns: Option[];
  availability: Availability;
  bookings: Booking[];
  started: boolean;
  saveSettings: (s: Settings) => void;
  saveCategories: (c: Category[]) => void;
  saveAddOns: (a: Option[]) => void;
  saveAvailability: (a: Availability) => void;
  /** Creates or updates; returns the final slug. */
  saveStyle: (s: Style) => string;
  deleteStyle: (id: string) => void;
  moveStyle: (id: string, by: -1 | 1) => void;
  /** Returns null when the time was taken in the meantime. */
  addBooking: (b: Omit<Booking, 'id' | 'ref' | 'status' | 'createdAt'>) => Booking | null;
  reschedule: (id: string, date: string, start: number) => boolean;
  setStatus: (id: string, status: BookingStatus) => void;
  clearSamples: () => void;
};

/** Gives sample items saved before Hungarian existed their translation, unless they were renamed. */
const withHu = <T extends { id: string; name: string; hu?: unknown }>(list: T[], seed: T[]): T[] =>
  list.map((x) => (x.hu ? x : { ...x, hu: seed.find((y) => y.id === x.id && y.name === x.name)?.hu }));

let warned = false;
const storage = {
  getItem: (k: string) => localStorage.getItem(k),
  removeItem: (k: string) => localStorage.removeItem(k),
  setItem: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
      warned = false;
    } catch {
      if (!warned) toast.error('This browser is out of space, so the last change will be lost on reload. Remove a few photos and try again.');
      warned = true;
    }
  },
};

const REF = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newRef = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => REF[n % REF.length]).join('');
export const newId = () => crypto.randomUUID();

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      settings: seedSettings,
      categories: seedCategories,
      styles: seedStyles,
      addOns: seedAddOns,
      availability: seedAvailability,
      bookings: [],
      started: false,

      saveSettings: (settings) => set({ settings }),
      saveCategories: (categories) => set({ categories }),
      saveAddOns: (addOns) => set((s) => ({
        addOns, styles: s.styles.map((x) => ({ ...x, addOnIds: x.addOnIds.filter((id) => addOns.some((a) => a.id === id)) })),
      })),
      saveAvailability: (availability) => set({ availability }),

      saveStyle: (style) => {
        const all = get().styles;
        const old = all.find((s) => s.id === style.id);
        // Keep the address of an existing style so links already shared keep working.
        const saved = { ...style, slug: old?.slug ?? uniqueSlug(style.name, all.map((s) => s.slug)) };
        set({ styles: old ? all.map((s) => (s.id === style.id ? saved : s)) : [saved, ...all] });
        return saved.slug;
      },
      deleteStyle: (id) => set((s) => ({ styles: s.styles.filter((x) => x.id !== id) })),
      moveStyle: (id, by) => set((s) => {
        const styles = [...s.styles];
        const from = styles.findIndex((x) => x.id === id);
        const to = from + by;
        if (from < 0 || to < 0 || to >= styles.length) return s;
        [styles[from], styles[to]] = [styles[to], styles[from]];
        return { styles };
      }),

      addBooking: (b) => {
        const { availability, bookings, settings } = get();
        const { slots } = dayState({ date: b.date, minutes: b.minutes, availability, bookings, now: nowIn(settings.timeZone) });
        if (!slots.includes(b.start)) return null;
        const booking: Booking = {
          ...b, id: newId(), ref: newRef(), status: settings.autoConfirm ? 'confirmed' : 'pending', createdAt: new Date().toISOString(),
        };
        set({ bookings: [...bookings, booking] });
        return booking;
      },
      reschedule: (id, date, start) => {
        const { availability, bookings, settings } = get();
        const b = bookings.find((x) => x.id === id);
        if (!b) return false;
        const { slots } = dayState({ date, minutes: b.minutes, availability, bookings, now: nowIn(settings.timeZone), ignoreId: id });
        if (!slots.includes(start)) return false;
        const status = settings.autoConfirm ? 'confirmed' : 'pending';
        set({ bookings: bookings.map((x) => (x.id === id ? { ...x, date, start, status } : x)) });
        return true;
      },
      setStatus: (id, status) => set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, status } : b)) })),
      clearSamples: () => set((s) => ({ bookings: s.bookings.filter((b) => !b.sample) })),
    }),
    { name: 'dreys-braids-hu', version: 2,
      // Version 2 added sample photos: give them to sample styles saved without any.
      migrate: (saved, version) => {
        const s = saved as State;
        if (version < 2 && s.styles) s.styles = s.styles.map((x) => (x.photos.length ? x : { ...x, photos: seedStyles.find((y) => y.id === x.id)?.photos ?? [] }));
        return s;
      },
      // Settings added in later releases fall back to their defaults.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<State>;
        const settings = { ...current.settings, ...s.settings };
        return {
          ...current, ...s,
          settings: { ...settings, policies: settings.policies.map((p) => ({ hu: seedSettings.policies.find((x) => x.title === p.title && x.body === p.body)?.hu, ...p })) },
          categories: withHu(s.categories ?? current.categories, seedCategories),
          addOns: withHu(s.addOns ?? current.addOns, seedAddOns),
          styles: withHu(s.styles ?? current.styles, seedStyles).map((x) => {
            const seed = seedStyles.find((y) => y.id === x.id);
            return seed ? { ...x, sizes: withHu(x.sizes, seed.sizes), lengths: withHu(x.lengths, seed.lengths) } : x;
          }),
        };
      },
      storage: createJSONStorage(() => storage), skipHydration: true },
  ),
);

/** Mounted once. Loads saved data after the first paint and keeps open tabs in step. */
export function useStoreSync() {
  useEffect(() => {
    const load = async () => {
      await useStore.persist.rehydrate();
      const s = useStore.getState();
      if (!s.started) useStore.setState({ started: true, bookings: [...s.bookings, ...sampleBookings(nowIn(s.settings.timeZone))] });
    };
    void load();
    const onStorage = (e: StorageEvent) => { if (e.key === 'dreys-braids-hu') void useStore.persist.rehydrate(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
}

/** False on the server and until this browser's saved data is loaded. */
export const useReady = () => useStore((s) => s.started);

const minute = () => Math.floor(Date.now() / 60_000);
const everyMinute = (cb: () => void) => { const t = setInterval(cb, 15_000); return () => clearInterval(t); };

export function useNow(): Now {
  const tick = useSyncExternalStore(everyMinute, minute, () => 0);
  const tz = useStore((s) => s.settings.timeZone);
  return useMemo(() => nowIn(tz, new Date(tick * 60_000)), [tick, tz]);
}

const noop = () => () => {};
export const useOrigin = () => useSyncExternalStore(noop, () => window.location.origin, () => '');
