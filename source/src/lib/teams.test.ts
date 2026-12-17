import { describe, expect, it } from 'vitest';
import {
  addTeamAlias,
  awayTeamDisplayName,
  backfillTeamNameSnapshots,
  collectCrestIds,
  findTeamByNameOrAlias,
  getMatchTeamIdentity,
  homeTeamDisplayName,
  mergeTeams,
  removeTeamAlias,
  resolveExistingTeam,
  setTeamAliasCrest,
  setTeamCrest,
  supportedTeamDisplayName,
  teamAliasesFor,
  teamMatchCount,
  validateNewTeamAlias,
  validateTeamMerge,
} from './teams';
import { ids, makeMatch, makeState } from '../test/fixtures';

describe('team alias resolution', () => {
  const alias = {
    id: 'alias-north-old',
    teamId: ids.north,
    alias: '北岸旧称',
    createdAt: '2024-01-02T00:00:00.000Z',
  };
  const state = makeState({ teamAliases: [alias] });

  it('prefers the current name, then resolves aliases case-insensitively', () => {
    expect(findTeamByNameOrAlias(state.teams, state.teamAliases, '北岸联')).toMatchObject({
      team: { id: ids.north },
      matchedBy: 'name',
    });
    expect(findTeamByNameOrAlias(state.teams, state.teamAliases, '  北岸旧称 ')).toMatchObject({
      team: { id: ids.north },
      matchedBy: 'alias',
      alias: { id: 'alias-north-old' },
    });
    expect(resolveExistingTeam(state, '不存在的球队')).toBeUndefined();
    expect(teamAliasesFor(state, ids.north)).toEqual([alias]);
  });

  it('validates, adds and removes aliases without colliding with canonical names or other aliases', () => {
    expect(validateNewTeamAlias(state, ids.north, '北岸旧称')).toContain('已经是');
    expect(validateNewTeamAlias(state, ids.north, '北岸联')).toContain('不能与球队当前名称相同');
    expect(validateNewTeamAlias(state, ids.north, '松林竞技')).toContain('合并球队');
    expect(validateNewTeamAlias(state, ids.pine, '北岸旧称')).toContain('已经是');
    expect(validateNewTeamAlias(state, ids.pine, '松林旧称')).toBeNull();
    expect(validateNewTeamAlias(state, ids.pine, '   ')).toBeTruthy();
    expect(validateNewTeamAlias(state, 'missing', '任何名称')).toBeTruthy();

    const withAlias = addTeamAlias(state, ids.pine, ' 松林旧称 ');
    expect(withAlias.teamAliases.some((item) => item.teamId === ids.pine && item.alias === '松林旧称')).toBe(true);
    expect(withAlias.teamAliases).toHaveLength(2);
    const removed = removeTeamAlias(withAlias, 'alias-north-old');
    expect(removed.teamAliases).toHaveLength(1);
    expect(removed.teamAliases[0].alias).toBe('松林旧称');
  });

  it("does not let one team's alias hijack another team's historical match name", () => {
    const historicalState = makeState({
      matches: [
        makeMatch({
          id: 'historical',
          homeTeamId: ids.north,
          awayTeamId: ids.pine,
          homeTeamName: '北岸旧称',
          awayTeamName: '松林竞技',
        }),
      ],
    });
    expect(validateNewTeamAlias(historicalState, ids.pine, '北岸旧称')).toContain('合并球队');
    expect(validateNewTeamAlias(historicalState, ids.north, '北岸旧称')).toBeNull();
  });
});

describe('historical team names in matches', () => {
  const matchWithSnapshots = makeMatch({
    id: 'm1',
    homeTeamId: ids.north,
    awayTeamId: ids.pine,
    homeTeamName: '北岸旧称',
    awayTeamName: '松林竞技',
    supportedTeamId: ids.north,
  });
  const legacyMatch = makeMatch({
    id: 'm2',
    date: '2024-02-01',
    homeTeamId: ids.north,
    awayTeamId: ids.pine,
    homeTeamName: undefined,
    awayTeamName: undefined,
    supportedTeamId: ids.pine,
  });
  const state = makeState({
    teamAliases: [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ],
    matches: [matchWithSnapshots, legacyMatch],
  });

  it('uses the name recorded at the time, falling back to the canonical team name', () => {
    expect(homeTeamDisplayName(state, matchWithSnapshots)).toBe('北岸旧称');
    expect(awayTeamDisplayName(state, matchWithSnapshots)).toBe('松林竞技');
    expect(supportedTeamDisplayName(state, matchWithSnapshots)).toBe('北岸旧称');
    expect(supportedTeamDisplayName(state, legacyMatch)).toBe('松林竞技');
    expect(supportedTeamDisplayName(state, { ...legacyMatch, supportedTeamId: undefined })).toBeUndefined();
  });

  it('backfills missing snapshots from current names without overwriting existing snapshots', () => {
    const migrated = backfillTeamNameSnapshots(state);
    expect(migrated.matches.find((match) => match.id === 'm1')?.homeTeamName).toBe('北岸旧称');
    expect(migrated.matches.find((match) => match.id === 'm2')?.homeTeamName).toBe('北岸联');
    expect(migrated.matches.find((match) => match.id === 'm2')?.awayTeamName).toBe('松林竞技');
    expect(backfillTeamNameSnapshots(migrated)).toBe(migrated);
  });
});

describe('mergeTeams', () => {
  const baseAliases = [
    {
      id: 'alias-north-old',
      teamId: ids.north,
      alias: '北岸旧称',
      crestId: 'crest-alias-north-old',
      createdAt: '2024-01-02T00:00:00.000Z',
    },
    {
      id: 'alias-west-old',
      teamId: ids.west,
      alias: '西城旧名',
      crestId: 'crest-alias-west-old',
      createdAt: '2024-01-03T00:00:00.000Z',
    },
  ];
  const state = makeState({
    teamAliases: baseAliases,
    matches: [
      makeMatch({
        id: 'm1',
        homeTeamId: ids.north,
        awayTeamId: ids.pine,
        homeTeamName: '北岸旧称',
        awayTeamName: '松林竞技',
        supportedTeamId: ids.north,
      }),
      makeMatch({
        id: 'm2',
        date: '2025-01-02',
        homeTeamId: ids.west,
        awayTeamId: ids.pine,
        homeTeamName: undefined,
        awayTeamName: '松林竞技',
        supportedTeamId: ids.west,
      }),
      makeMatch({
        id: 'm3',
        date: '2025-01-03',
        homeTeamId: ids.west,
        awayTeamId: ids.pine,
        homeTeamName: '西城旧队',
        awayTeamName: '松林竞技',
        supportedTeamId: ids.pine,
      }),
    ],
  });

  it('blocks merging teams that were recorded as opponents', () => {
    const conflictState = makeState({
      matches: [makeMatch({ id: 'derby', homeTeamId: ids.north, awayTeamId: ids.west })],
    });
    expect(validateTeamMerge(conflictState, ids.west, ids.north)).toContain('记录为对手');
    expect(validateTeamMerge(conflictState, ids.north, ids.north)).toContain('不同的球队');
    expect(validateTeamMerge(conflictState, ids.north, 'missing')).toContain('不存在');
    expect(() => mergeTeams(conflictState, ids.west, ids.north)).toThrow('记录为对手');
  });

  it('moves matches and aliases to the target and preserves historical name snapshots', () => {
    const merged = mergeTeams(state, ids.west, ids.north);
    expect(merged.teams.map((team) => team.id)).toEqual([ids.north, ids.pine]);
    expect(merged.teamAliases.every((alias) => alias.teamId !== ids.west)).toBe(true);
    const northAliasNames = merged.teamAliases
      .filter((alias) => alias.teamId === ids.north)
      .map((alias) => alias.alias)
      .sort();
    expect(northAliasNames).toEqual(['北岸旧称', '西城旧名', '西城联'].sort());

    const m1 = merged.matches.find((match) => match.id === 'm1');
    expect(m1).toMatchObject({ homeTeamId: ids.north, homeTeamName: '北岸旧称', supportedTeamId: ids.north });
    const m2 = merged.matches.find((match) => match.id === 'm2');
    expect(m2).toMatchObject({
      homeTeamId: ids.north,
      homeTeamName: '西城联',
      awayTeamId: ids.pine,
      supportedTeamId: ids.north,
    });
    const m3 = merged.matches.find((match) => match.id === 'm3');
    expect(m3).toMatchObject({ homeTeamId: ids.north, homeTeamName: '西城旧队', supportedTeamId: ids.pine });
    expect(teamMatchCount(merged, ids.north)).toBe(3);
    expect(teamMatchCount(merged, ids.west)).toBe(0);
  });

  it('deduplicates aliases when the target already has an alias with the same name', () => {
    const withDuplicate = {
      ...state,
      teamAliases: [
        ...state.teamAliases,
        {
          id: 'alias-west-dup',
          teamId: ids.north,
          alias: '西城旧名',
          createdAt: '2024-01-04T00:00:00.000Z',
        },
      ],
    };
    const merged = mergeTeams(withDuplicate, ids.west, ids.north);
    const aliases = merged.teamAliases.filter((alias) => alias.alias === '西城旧名');
    expect(aliases).toHaveLength(1);
    expect(aliases[0].teamId).toBe(ids.north);
  });

  it('transfers the source team crest to its new alias and keeps alias crests', () => {
    const withCrests = setTeamCrest(
      setTeamCrest(state, ids.north, 'crest-north-current'),
      ids.west,
      'crest-west-current',
    );
    const merged = mergeTeams(withCrests, ids.west, ids.north);
    expect(merged.teams.find((team) => team.id === ids.north)?.crestId).toBe('crest-north-current');
    expect(merged.teamAliases.find((alias) => alias.alias === '西城联')?.crestId).toBe(
      'crest-west-current',
    );
    expect(merged.teamAliases.find((alias) => alias.alias === '西城旧名')?.crestId).toBe(
      'crest-alias-west-old',
    );
    expect(merged.teamAliases.find((alias) => alias.alias === '北岸旧称')?.crestId).toBe(
      'crest-alias-north-old',
    );
  });
});

describe('team crests', () => {
  it('shows an alias crest for a historical match name and falls back to the current crest', () => {
    let state = makeState({
      matches: [
        makeMatch({
          id: 'historical',
          date: '2025-01-01',
          homeTeamId: ids.north,
          awayTeamId: ids.pine,
          homeTeamName: '北岸旧称',
          awayTeamName: '松林竞技',
        }),
        makeMatch({
          id: 'current',
          date: '2025-02-01',
          homeTeamId: ids.north,
          awayTeamId: ids.pine,
          homeTeamName: '北岸联',
          awayTeamName: '松林竞技',
        }),
      ],
    });
    state = setTeamCrest(state, ids.north, 'crest-current');
    state = addTeamAlias(state, ids.north, '北岸旧称');
    const aliasId = state.teamAliases.find((alias) => alias.alias === '北岸旧称')!.id;
    state = setTeamAliasCrest(state, aliasId, 'crest-old');

    const historical = getMatchTeamIdentity(state, state.matches[0], 'home');
    expect(historical).toMatchObject({
      canonicalName: '北岸联',
      displayName: '北岸旧称',
      crestId: 'crest-old',
      alias: { id: aliasId },
    });
    const current = getMatchTeamIdentity(state, state.matches[1], 'home');
    expect(current.crestId).toBe('crest-current');
    expect(current.alias).toBeUndefined();

    const aliasWithoutCrest = setTeamAliasCrest(state, aliasId, undefined);
    expect(aliasWithoutCrest.teamAliases.find((alias) => alias.id === aliasId)?.crestId).toBeUndefined();
    expect(
      getMatchTeamIdentity(aliasWithoutCrest, aliasWithoutCrest.matches[0], 'home').crestId,
    ).toBe('crest-current');
  });

  it('sets and clears crest ids while collecting unique referenced crests', () => {
    let state = makeState({
      matches: [makeMatch({ id: 'm', homeTeamId: ids.north, awayTeamId: ids.pine })],
      teamAliases: [
        {
          id: 'alias-old',
          teamId: ids.north,
          alias: '北岸旧称',
          createdAt: '2024-01-02T00:00:00.000Z',
        },
      ],
    });
    state = setTeamCrest(state, ids.north, 'crest-team');
    state = setTeamAliasCrest(state, 'alias-old', 'crest-alias');
    expect(collectCrestIds(state)).toEqual(new Set(['crest-team', 'crest-alias']));
    const cleared = setTeamCrest(setTeamAliasCrest(state, 'alias-old', undefined), ids.north, undefined);
    expect(cleared.teams.find((team) => team.id === ids.north)?.crestId).toBeUndefined();
    expect(cleared.teamAliases.find((alias) => alias.id === 'alias-old')?.crestId).toBeUndefined();
    expect(collectCrestIds(cleared).size).toBe(0);
  });
});
