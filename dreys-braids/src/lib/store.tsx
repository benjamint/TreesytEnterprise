'use client';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createStore, useStore as useZustand, type StoreApi } from 'zustand';
import { fetchCatalog, fetchTaken, type Catalog } from './api';
import { nowIn, type Now } from './engine';
import type { Taken } from './types';

/** What every screen reads. The studio adds the owner's data and actions on top; see studio-store.tsx. */
export type State = Catalog & {
  /** Times that are no longer free. */
  taken: Taken[];
  /** False until `taken` is loaded, so nothing shows a free time by mistake. */
  ready: boolean;
  refresh: () => Promise<void>;
};

export const StoreContext = createContext<StoreApi<State> | null>(null);

export function useStore(): State;
export function useStore<T>(pick: (s: State) => T): T;
export function useStore<T>(pick?: (s: State) => T) {
  const store = useContext(StoreContext);
  if (!store) throw new Error('No store here');
  return useZustand(store, pick ?? ((s) => s as unknown as T));
}

/** Loads now, when the visitor comes back to the tab, and once a minute. Tries again sooner after a failure. */
export function useKeepFresh(refresh: (() => Promise<void>) | null) {
  useEffect(() => {
    if (!refresh) return;
    let timer: ReturnType<typeof setTimeout>, on = true;
    const run = async () => {
      clearTimeout(timer);
      let wait = 60_000;
      if (document.visibilityState === 'visible') try { await refresh(); } catch { wait = 5_000; }
      clearTimeout(timer);
      if (on) timer = setTimeout(run, wait);
    };
    const back = () => { if (document.visibilityState === 'visible') void run(); };
    void run();
    document.addEventListener('visibilitychange', back);
    return () => { on = false; clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, [refresh]);
}

/** The public site. The server sends the catalog with the page; free times are always read fresh. */
export function SiteStore({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [store] = useState(() => createStore<State>()((set) => ({
    ...catalog, taken: [], ready: false,
    refresh: async () => {
      const [fresh, taken] = await Promise.all([fetchCatalog({ cache: 'no-store' }), fetchTaken()]);
      set({ ...fresh, taken, ready: true });
    },
  })));
  useKeepFresh(store.getState().refresh);
  return <StoreContext value={store}>{children}</StoreContext>;
}

export const useReady = () => useStore((s) => s.ready);

const minute = () => Math.floor(Date.now() / 60_000);
const everyMinute = (cb: () => void) => { const t = setInterval(cb, 15_000); return () => clearInterval(t); };

export function useNow(): Now {
  const tick = useSyncExternalStore(everyMinute, minute, () => 0);
  const tz = useStore((s) => s.settings.timeZone);
  return useMemo(() => nowIn(tz, new Date(tick * 60_000)), [tick, tz]);
}

const noop = () => () => {};
export const useOrigin = () => useSyncExternalStore(noop, () => window.location.origin, () => '');
