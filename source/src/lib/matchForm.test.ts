import { describe, expect, it } from 'vitest';
import {
  formValuesFromMatch,
  removeMatch,
  saveMatchFromForm,
} from './matchForm';
import { emptyFormValues } from './validation';
import { ids, makeMatch, makeState } from '../test/fixtures';
import type { MatchFormValues } from '../types';

function values(overrides: Partial<MatchFormValues>): MatchFormValues {
  return {
    ...emptyFormValues('CNY'),
    date: '2025-06-01',
    homeTeamName: '北岸联',
    awayTeamName: '松林竞技',
    ...overrides,
  };
}

describe('saveMatchFromForm with team aliases', () => {
  const northOld = {
    id: 'alias-north-old',
    teamId: ids.north,
    alias: '北岸旧称',
    createdAt: '2024-01-02T00:00:00.000Z',
  };
  const base = makeState({
    teamAliases: [northOld],
    matches: [
      makeMatch({
        id: 'existing',
        date: '2025-01-01',
        homeTeamId: ids.north,
        awayTeamId: ids.pine,
        homeTeamName: '北岸旧称',
        awayTeamName: '松林竞技',
      }),
    ],
  });

  it('stores the historical name snapshot while linking to the canonical team', () => {
    const result = saveMatchFromForm(
      base,
      values({ homeTeamName: '北岸旧称', awayTeamName: '新对手', homeScore: '2', awayScore: '1' }),
    );
    const match = result.state.matches.find((item) => item.id === result.matchId);
    expect(match).toBeDefined();
    expect(match?.homeTeamId).toBe(ids.north);
    expect(match?.homeTeamName).toBe('北岸旧称');
    expect(match?.awayTeamName).toBe('新对手');
    expect(result.state.teamAliases).toEqual([northOld]);
    expect(result.state.teams.filter((team) => team.name === '北岸旧称')).toHaveLength(0);
    expect(result.state.teams.some((team) => team.name === '新对手')).toBe(true);
  });

  it('rejects different names that resolve to the same existing team', () => {
    expect(() =>
      saveMatchFromForm(
        base,
        values({ homeTeamName: '北岸旧称', awayTeamName: '北岸联' }),
      ),
    ).toThrow('表单校验未通过');
  });

  it('keeps the existing team relation when editing a match whose old snapshot alias was removed', () => {
    const state = makeState({
      matches: [
        makeMatch({
          id: 'existing',
          date: '2025-01-01',
          homeTeamId: ids.north,
          awayTeamId: ids.pine,
          homeTeamName: '已移除的旧名',
          awayTeamName: '松林竞技',
        }),
      ],
    });
    const match = state.matches[0];
    const form = formValuesFromMatch(state, match);
    expect(form.homeTeamName).toBe('已移除的旧名');
    const result = saveMatchFromForm(
      state,
      { ...form, notes: '编辑备注但未改队名' },
      match,
    );
    const saved = result.state.matches[0];
    expect(saved.homeTeamId).toBe(ids.north);
    expect(saved.homeTeamName).toBe('已移除的旧名');
    expect(saved.notes).toBe('编辑备注但未改队名');
    expect(result.state.teams.some((team) => team.name === '已移除的旧名')).toBe(false);
  });

  it('cleans aliases when their team has no matches left', () => {
    const state = makeState({
      teamAliases: [northOld],
      matches: [
        makeMatch({
          id: 'only',
          homeTeamId: ids.north,
          awayTeamId: ids.pine,
          homeTeamName: '北岸旧称',
          awayTeamName: '松林竞技',
        }),
      ],
    });
    const removed = removeMatch(state, 'only');
    expect(removed.matches).toHaveLength(0);
    expect(removed.teamAliases).toHaveLength(0);
    expect(removed.teams).toHaveLength(0);
  });
});
