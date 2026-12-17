import { beforeEach, describe, expect, it } from 'vitest';
import type { CarbonProject, Tree } from '@/types';
import { projectStats } from '@/services/landService';
import { useViewPrefsStore } from './viewPrefsStore';

describe('view choices', () => {
  beforeEach(() => useViewPrefsStore.setState({ columns: {}, cards: {}, insights: {} }));

  it('keeps each person’s columns, cards and insights apart, and resets to defaults', () => {
    const s = useViewPrefsStore.getState();
    s.setColumns('u1:land.trees', { agent: true, height: false });
    s.setColumns('u2:land.trees', { agent: false });
    s.setCards('u1:land.trees', ['alive', 'due']);
    s.setInsights('u1:land.plots:insights', true);
    let st = useViewPrefsStore.getState();
    expect(st.columns['u1:land.trees']).toEqual({ agent: true, height: false });
    expect(st.columns['u2:land.trees']).toEqual({ agent: false });
    expect(st.cards['u1:land.trees']).toEqual(['alive', 'due']);
    expect(st.insights['u1:land.plots:insights']).toBe(true);
    st.resetColumns('u1:land.trees');
    st.resetCards('u1:land.trees');
    st = useViewPrefsStore.getState();
    expect(st.columns['u1:land.trees']).toBeUndefined();
    expect(st.columns['u2:land.trees']).toEqual({ agent: false });
    expect(st.cards['u1:land.trees']).toBeUndefined();
  });
});

describe('carbon estimate (as explained on the Carbon page)', () => {
  it('counts alive trees only: factor per year, and factor × years since planting to date', () => {
    const yearsAgo = (n: number) => new Date(Date.now() - n * 365 * 86_400_000).toISOString();
    const tree = (id: string, speciesId: string, state: Tree['state'], plantedAt: string) => ({ id, projectId: 'p1', speciesId, state, plantedAt }) as Tree;
    const project = { id: 'p1', co2Factors: { mango: 22, shea: 12 }, speciesTargets: [] } as unknown as CarbonProject;
    const trees = [
      ...Array.from({ length: 500 }, (_, i) => tree(`m${i}`, 'mango', 'ALIVE', yearsAgo(2))),
      tree('s1', 'shea', 'ALIVE', yearsAgo(1)),
      tree('d1', 'mango', 'DEAD', yearsAgo(2)),
      tree('n1', 'shea', 'NOT_FOUND', yearsAgo(2)),
    ];
    const s = projectStats(project, trees);
    // 500 × 22 + 1 × 12 = 11,012 kg → 11.0 t a year; to date 500 × 22 × 2 + 12 × 1 = 22,012 kg → 22.0 t.
    expect(s.tPerYear).toBe(11);
    expect(s.tToDate).toBe(22);
    expect(s.alive).toBe(501);
    expect(s.trees).toBe(503);
    expect(s.survivalPct).toBe(99.6);
  });
});
