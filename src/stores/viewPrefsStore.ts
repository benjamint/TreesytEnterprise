import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storageKey } from './persistence';

/**
 * Each person's view choices for this browser: which table columns show, which summary cards a page shows,
 * and whether a page's insights section is open. Keys are `${userId}:${tableOrPageId}`.
 */
interface ViewPrefs {
  columns: Record<string, Record<string, boolean>>;
  cards: Record<string, string[]>;
  insights: Record<string, boolean>;
  setColumns: (key: string, visibility: Record<string, boolean>) => void;
  resetColumns: (key: string) => void;
  setCards: (key: string, ids: string[]) => void;
  resetCards: (key: string) => void;
  setInsights: (key: string, open: boolean) => void;
}

const without = <V,>(rec: Record<string, V>, key: string) => {
  const next = { ...rec };
  delete next[key];
  return next;
};

export const useViewPrefsStore = create<ViewPrefs>()(
  persist(
    (set) => ({
      columns: {},
      cards: {},
      insights: {},
      setColumns: (key, visibility) => set((s) => ({ columns: { ...s.columns, [key]: visibility } })),
      resetColumns: (key) => set((s) => ({ columns: without(s.columns, key) })),
      setCards: (key, ids) => set((s) => ({ cards: { ...s.cards, [key]: ids } })),
      resetCards: (key) => set((s) => ({ cards: without(s.cards, key) })),
      setInsights: (key, open) => set((s) => ({ insights: { ...s.insights, [key]: open } })),
    }),
    { name: storageKey('viewPrefs'), storage: createJSONStorage(() => localStorage) },
  ),
);
