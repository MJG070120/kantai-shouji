import { describe, expect, it } from 'vitest';
import type { BackupBundle, Match, Team } from '../types';
import {
  buildBackupBundle,
  buildCsv,
  mergeBackup,
  mergePreviewCounts,
  parseBackupText,
  replaceFromBackup,
  validateBackupObject,
} from './backup';
import { ids, makeEvent, makeMatch, makeState } from '../test/fixtures';

const CREST_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeBundle(overrides: Partial<BackupBundle['data']> = {}): BackupBundle {
  const state = makeState({
    matches: [
      makeMatch({
        id: 'match-export-1',
        date: '2025-04-12',
        notes: '备注 "甲"，换行\n第二行',
        events: [
          makeEvent({ id: 'event-1', minute: 23, description: '禁区外远射' }),
          makeEvent({ id: 'event-2', side: 'away', type: 'yellow', minute: 44 }),
        ],
      }),
    ],
  });
  return {
    app: 'kantai-notes',
    version: 1,
    exportedAt: '2025-04-13T00:00:00.000Z',
    data: {
      teams: state.teams,
      teamAliases: state.teamAliases,
      competitions: state.competitions,
      venues: state.venues,
      matches: state.matches,
      settings: state.settings,
      ...overrides,
    },
    photoFiles: [],
    crestFiles: [],
  };
}

describe('backup validation', () => {
  it('accepts a complete bundle and parses JSON text', () => {
    const bundle = makeBundle();
    const result = validateBackupObject(bundle);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.counts).toMatchObject({ matches: 1, photos: 0, photoFiles: 0 });
    const parsed = parseBackupText(JSON.stringify(bundle));
    expect(parsed.bundle?.data.matches[0].id).toBe('match-export-1');
    expect(parseBackupText('{broken').errors[0]).toContain('JSON 解析失败');
  });

  it('rejects conflicting references, invalid scores and non-manual records', () => {
    const bundle = makeBundle();
    const match = structuredClone(bundle.data.matches[0]);
    match.awayTeamId = match.homeTeamId;
    match.homeScore = -1;
    match.homeHalfScore = 5;
    match.awayHalfScore = 0;
    bundle.data.matches = [match];
    const result = validateBackupObject(bundle);
    expect(result.bundle).toBeNull();
    expect(result.errors.some((error) => error.includes('主队与客队不能相同'))).toBe(true);
    expect(result.errors.some((error) => error.includes('不能为负数'))).toBe(true);
    expect(result.errors.some((error) => error.includes('不能大于全场比分'))).toBe(true);

    const other = makeBundle();
    const otherMatch = structuredClone(other.data.matches[0]) as unknown as Record<string, unknown>;
    otherMatch.verificationStatus = 'draft';
    otherMatch.sourceType = 'api';
    other.data.matches = [otherMatch as unknown as Match];
    const otherResult = validateBackupObject(other);
    expect(otherResult.errors.some((error) => error.includes('confirmed'))).toBe(true);
    expect(otherResult.errors.some((error) => error.includes('manual'))).toBe(true);
  });

  it('requires photoFiles data for every photo metadata entry', () => {
    const bundle = makeBundle();
    bundle.data.matches[0].photos = [
      {
        id: 'photo-1',
        name: 'photo.jpg',
        type: 'image/jpeg',
        width: 800,
        height: 600,
        size: 1000,
        createdAt: '2025-04-12T12:00:00.000Z',
      },
    ];
    const result = validateBackupObject(bundle);
    expect(result.bundle).toBeNull();
    expect(result.errors.some((error) => error.includes('缺少对应的照片数据'))).toBe(true);
  });

  it('rejects the wrong app or version and unknown references', () => {
    const wrongApp = { ...makeBundle(), app: 'other-app' };
    expect(validateBackupObject(wrongApp).errors.some((error) => error.includes('不是“看台手记”'))).toBe(true);
    const wrongVersion = { ...makeBundle(), version: 2 };
    expect(validateBackupObject(wrongVersion).errors.some((error) => error.includes('仅支持版本 1'))).toBe(true);

    const badRef = makeBundle();
    badRef.data.matches[0].venueId = 'missing-venue';
    expect(validateBackupObject(badRef).errors.some((error) => error.includes('球场不存在'))).toBe(true);
  });

  it('validates team aliases and accepts older backups without alias data', () => {
    const bundle = makeBundle();
    bundle.data.teamAliases = [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    bundle.data.matches[0].homeTeamName = '北岸旧称';
    bundle.data.matches[0].awayTeamName = '松林竞技';
    const valid = validateBackupObject(bundle);
    expect(valid.errors).toEqual([]);
    expect(valid.bundle?.data.teamAliases).toHaveLength(1);
    expect(valid.bundle?.data.matches[0].homeTeamName).toBe('北岸旧称');

    const duplicate = structuredClone(bundle);
    duplicate.data.teamAliases.push({
      id: 'alias-north-old-2',
      teamId: ids.north,
      alias: ' 北岸旧称 ',
      createdAt: '2024-01-03T00:00:00.000Z',
    });
    expect(validateBackupObject(duplicate).errors.some((error) => error.includes('曾用名重复'))).toBe(true);

    const canonicalCollision = structuredClone(bundle);
    canonicalCollision.data.teamAliases[0].alias = '松林竞技';
    expect(
      validateBackupObject(canonicalCollision).errors.some((error) =>
        error.includes('不能与任何球队的当前名称相同'),
      ),
    ).toBe(true);

    const missingTeam = structuredClone(bundle);
    missingTeam.data.teamAliases[0].teamId = 'missing-team';
    expect(validateBackupObject(missingTeam).errors.some((error) => error.includes('球队不存在'))).toBe(true);

    const snapshotConflict = structuredClone(bundle);
    snapshotConflict.data.matches[0].awayTeamName = '北岸旧称';
    expect(
      validateBackupObject(snapshotConflict).errors.some((error) =>
        error.includes('比赛历史队名'),
      ),
    ).toBe(true);

    const legacy = structuredClone(bundle) as unknown as { data: Record<string, unknown> };
    delete legacy.data.teamAliases;
    const legacyResult = validateBackupObject(legacy);
    expect(legacyResult.errors).toEqual([]);
    expect(legacyResult.bundle?.data.teamAliases).toEqual([]);
  });

  it('validates current and historical crest references and accepts backups without crest data', () => {
    const bundle = makeBundle();
    bundle.data.teams = bundle.data.teams.map((team, index) =>
      index === 0 ? { ...team, crestId: 'crest-current' } : team,
    );
    bundle.data.teamAliases = [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        crestId: 'crest-old',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    bundle.crestFiles = [
      { id: 'crest-current', dataUrl: CREST_DATA_URL },
      { id: 'crest-old', dataUrl: CREST_DATA_URL },
    ];
    const valid = validateBackupObject(bundle);
    expect(valid.errors).toEqual([]);
    expect(valid.warnings).toEqual([]);
    expect(valid.counts).toMatchObject({ crestFiles: 2 });
    expect(valid.bundle?.data.teams[0].crestId).toBe('crest-current');
    expect(valid.bundle?.data.teamAliases[0].crestId).toBe('crest-old');
    expect(valid.bundle?.crestFiles).toHaveLength(2);

    const missingCurrent = structuredClone(bundle);
    missingCurrent.crestFiles = missingCurrent.crestFiles.filter((file) => file.id !== 'crest-current');
    expect(
      validateBackupObject(missingCurrent).errors.some((error) => error.includes('缺少对应的队徽数据')),
    ).toBe(true);

    const missingAlias = structuredClone(bundle);
    missingAlias.crestFiles = missingAlias.crestFiles.filter((file) => file.id !== 'crest-old');
    expect(
      validateBackupObject(missingAlias).errors.some((error) => error.includes('缺少对应的曾用队徽数据')),
    ).toBe(true);

    const duplicate = structuredClone(bundle);
    duplicate.crestFiles.push({ ...duplicate.crestFiles[0] });
    expect(validateBackupObject(duplicate).errors.some((error) => error.includes('队徽数据 ID 重复'))).toBe(true);

    const unused = structuredClone(bundle);
    unused.crestFiles.push({ id: 'crest-unused', dataUrl: CREST_DATA_URL });
    const unusedResult = validateBackupObject(unused);
    expect(unusedResult.errors).toEqual([]);
    expect(unusedResult.warnings.some((warning) => warning.includes('未被使用的队徽数据'))).toBe(true);

    const legacy = structuredClone(bundle) as unknown as {
      crestFiles?: unknown;
      data: { teams: Record<string, unknown>[]; teamAliases: Record<string, unknown>[] };
    };
    delete legacy.crestFiles;
    for (const team of legacy.data.teams) delete team.crestId;
    for (const alias of legacy.data.teamAliases) delete alias.crestId;
    const legacyResult = validateBackupObject(legacy);
    expect(legacyResult.errors).toEqual([]);
    expect(legacyResult.bundle?.crestFiles).toEqual([]);
    expect(legacyResult.bundle?.data.teams[0].crestId).toBeUndefined();
  });
});

describe('mergeBackup', () => {
  it('reuses current teams, competitions and venues by normalized name and remaps match ids', () => {
    const currentMatch = makeMatch({ id: 'existing', date: '2025-01-15' });
    const current = makeState({
      teams: [makeState().teams[0], makeState().teams[1]],
      competitions: [makeState().competitions[0]],
      venues: [makeState().venues[0]],
      matches: [currentMatch],
    });
    const importedMatch: Match = {
      ...makeMatch({ id: 'imported-match', date: '2025-03-01' }),
      homeTeamId: 'incoming-north',
      awayTeamId: 'incoming-pine',
      supportedTeamId: 'incoming-north',
      competitionId: 'incoming-league',
      venueId: 'incoming-venue',
    };
    const incoming: BackupBundle = {
      app: 'kantai-notes',
      version: 1,
      exportedAt: '2025-03-02T00:00:00.000Z',
      data: {
        teams: [
          { id: 'incoming-north', name: '北岸联', createdAt: '2024-01-01T00:00:00.000Z' },
          { id: 'incoming-pine', name: '松林竞技', createdAt: '2024-01-01T00:00:00.000Z' },
        ],
        teamAliases: [
          {
            id: 'incoming-alias-north',
            teamId: 'incoming-north',
            alias: '北岸旧称',
            createdAt: '2024-01-02T00:00:00.000Z',
          },
          {
            id: 'incoming-alias-pine',
            teamId: 'incoming-pine',
            alias: '松林旧称',
            createdAt: '2024-01-02T00:00:00.000Z',
          },
        ],
        competitions: [
          { id: 'incoming-league', name: '城市联赛', createdAt: '2024-01-01T00:00:00.000Z' },
        ],
        venues: [
          {
            id: 'incoming-venue',
            name: '江湾体育场',
            city: '上海',
            country: '中国',
            createdAt: '2024-01-01T00:00:00.000Z',
          },
        ],
        matches: [importedMatch],
        settings: current.settings,
      },
      photoFiles: [],
      crestFiles: [],
    };
    const preview = mergePreviewCounts(current, incoming);
    expect(preview).toMatchObject({ newMatches: 1, existingMatches: 0, newTeams: 0, newVenues: 0, newCompetitions: 0 });

    const outcome = mergeBackup(current, incoming);
    expect(outcome.addedMatches).toBe(1);
    expect(outcome.skippedMatches).toBe(0);
    expect(outcome.state.teams).toHaveLength(2);
    expect(outcome.state.competitions).toHaveLength(1);
    expect(outcome.state.venues).toHaveLength(1);
    expect(outcome.state.matches).toHaveLength(2);
    const merged = outcome.state.matches.find((match) => match.id === 'imported-match');
    expect(merged).toBeDefined();
    expect(merged?.homeTeamId).toBe(ids.north);
    expect(merged?.awayTeamId).toBe(ids.pine);
    expect(merged?.supportedTeamId).toBe(ids.north);
    expect(merged?.competitionId).toBe(ids.league);
    expect(merged?.venueId).toBe(ids.jiangwan);
    expect(
      outcome.state.teamAliases
        .filter((alias) => alias.teamId === ids.north)
        .map((alias) => alias.alias),
    ).toEqual(['北岸旧称']);
    expect(
      outcome.state.teamAliases.find((alias) => alias.id === 'incoming-alias-pine')?.teamId,
    ).toBe(ids.pine);
  });

  it('does not overwrite an existing entity when the same id means a different team', () => {
    const current = makeState({
      teams: [makeState().teams[0], makeState().teams[1]],
      competitions: [makeState().competitions[0]],
      venues: [makeState().venues[0]],
      matches: [makeMatch({ id: 'existing', date: '2025-01-15' })],
    });
    const conflictingTeam: Team = {
      id: ids.north,
      name: '名称完全不同的球队',
      createdAt: '2024-02-01T00:00:00.000Z',
    };
    const pineTeam = current.teams.find((team) => team.id === ids.pine)!;
    const incomingMatch = makeMatch({
      id: 'conflict-match',
      date: '2025-02-01',
      homeTeamId: ids.north,
      awayTeamId: ids.pine,
      supportedTeamId: ids.north,
    });
    const incoming: BackupBundle = {
      app: 'kantai-notes',
      version: 1,
      exportedAt: '2025-03-02T00:00:00.000Z',
      data: {
        teams: [conflictingTeam, pineTeam],
        teamAliases: [],
        competitions: current.competitions,
        venues: current.venues,
        matches: [incomingMatch],
        settings: current.settings,
      },
      photoFiles: [],
      crestFiles: [],
    };
    const outcome = mergeBackup(current, incoming);
    expect(outcome.state.teams.find((team) => team.id === ids.north)?.name).toBe('北岸联');
    expect(outcome.state.teams.some((team) => team.name === '名称完全不同的球队')).toBe(true);
    expect(outcome.warnings.some((warning) => warning.includes('球队 ID 冲突'))).toBe(true);
    const newTeam = outcome.state.teams.find((team) => team.name === '名称完全不同的球队');
    expect(newTeam?.id).not.toBe(ids.north);
    expect(outcome.state.matches.find((match) => match.id === 'conflict-match')?.homeTeamId).toBe(newTeam?.id);
  });

  it('maps an imported team onto a matching local alias', () => {
    const current = makeState({
      teamAliases: [
        {
          id: 'alias-north-old',
          teamId: ids.north,
          alias: '北岸旧称',
          createdAt: '2024-01-02T00:00:00.000Z',
        },
      ],
      matches: [makeMatch({ id: 'existing', date: '2025-01-15' })],
    });
    const oldNameTeam: Team = {
      id: 'imported-old-name',
      name: '北岸旧称',
      createdAt: '2024-01-01T00:00:00.000Z',
    };
    const incoming: BackupBundle = {
      app: 'kantai-notes',
      version: 1,
      exportedAt: '2025-03-02T00:00:00.000Z',
      data: {
        teams: [oldNameTeam, current.teams.find((team) => team.id === ids.pine)!],
        teamAliases: [],
        competitions: current.competitions,
        venues: current.venues,
        matches: [
          makeMatch({
            id: 'alias-import',
            date: '2025-03-01',
            homeTeamId: 'imported-old-name',
            awayTeamId: ids.pine,
            supportedTeamId: 'imported-old-name',
            homeTeamName: '北岸旧称',
            awayTeamName: '松林竞技',
          }),
        ],
        settings: current.settings,
      },
      photoFiles: [],
      crestFiles: [],
    };
    const preview = mergePreviewCounts(current, incoming);
    expect(preview.newTeams).toBe(0);
    const outcome = mergeBackup(current, incoming);
    const imported = outcome.state.matches.find((match) => match.id === 'alias-import');
    expect(imported?.homeTeamId).toBe(ids.north);
    expect(imported?.supportedTeamId).toBe(ids.north);
    expect(outcome.state.teams.some((team) => team.id === 'imported-old-name')).toBe(false);
    expect(outcome.state.teams.find((team) => team.id === ids.north)?.name).toBe('北岸联');
    expect(imported?.homeTeamName).toBe('北岸旧称');
    expect(outcome.warnings.some((warning) => warning.includes('命中本机曾用名'))).toBe(true);
  });

  it('stores imported crest files under fresh ids for new teams and aliases', () => {
    const current = makeState();
    const incoming = makeBundle();
    incoming.data.teams = incoming.data.teams.map((team) =>
      team.id === ids.north ? { ...team, name: '新北岸联', crestId: 'incoming-crest' } : team,
    );
    incoming.data.teamAliases = [
      {
        id: 'incoming-alias-new',
        teamId: ids.north,
        alias: '新北岸旧称',
        crestId: 'incoming-alias-crest',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    incoming.crestFiles = [
      { id: 'incoming-crest', dataUrl: CREST_DATA_URL },
      { id: 'incoming-alias-crest', dataUrl: CREST_DATA_URL },
    ];

    const outcome = mergeBackup(current, incoming);
    expect(outcome.warnings.some((warning) => warning.includes('球队 ID 冲突'))).toBe(true);
    const newTeam = outcome.state.teams.find((team) => team.name === '新北岸联');
    const newAlias = outcome.state.teamAliases.find((alias) => alias.alias === '新北岸旧称');
    expect(newTeam?.id).not.toBe(ids.north);
    expect(newTeam?.crestId).toBeTruthy();
    expect(newTeam?.crestId).not.toBe('incoming-crest');
    expect(newAlias?.teamId).toBe(newTeam?.id);
    expect(newAlias?.crestId).toBeTruthy();
    expect(newAlias?.crestId).not.toBe('incoming-alias-crest');
    expect(outcome.crestFiles.map((file) => file.id).sort()).toEqual(
      [newTeam!.crestId!, newAlias!.crestId!].sort(),
    );
    expect(outcome.crestFiles.every((file) => file.dataUrl === CREST_DATA_URL)).toBe(true);
    expect(outcome.state.matches.find((match) => match.id === 'match-export-1')?.homeTeamId).toBe(
      newTeam?.id,
    );
  });

  it('keeps an existing team crest when merging a matching imported team', () => {
    const base = makeState({
      matches: [makeMatch({ id: 'current', date: '2025-01-01' })],
    });
    const current = {
      ...base,
      teams: base.teams.map((team) =>
        team.id === ids.north ? { ...team, crestId: 'current-crest' } : team,
      ),
    };
    const incoming = makeBundle();
    incoming.data.teams = incoming.data.teams.map((team) =>
      team.id === ids.north ? { ...team, crestId: 'incoming-crest' } : team,
    );
    incoming.crestFiles = [{ id: 'incoming-crest', dataUrl: CREST_DATA_URL }];

    const outcome = mergeBackup(current, incoming);
    expect(outcome.state.teams.find((team) => team.id === ids.north)?.crestId).toBe('current-crest');
    expect(outcome.crestFiles).toEqual([]);
  });

  it('skips existing match ids and photo id conflicts', () => {
    const sharedPhoto = {
      id: 'shared-photo',
      name: 'x.jpg',
      type: 'image/jpeg',
      width: 1,
      height: 1,
      size: 1,
      createdAt: '2025-05-01T00:00:00.000Z',
    };
    const existingMatch = makeMatch({ id: 'existing', photos: [{ ...sharedPhoto }] });
    const current = makeState({ matches: [existingMatch] });
    const incoming = makeBundle();
    incoming.data.teams = current.teams;
    incoming.data.competitions = current.competitions;
    incoming.data.venues = current.venues;
    incoming.data.matches = [
      structuredClone(existingMatch),
      makeMatch({
        id: 'new-one',
        date: '2025-05-01',
        photos: [{ ...sharedPhoto }],
      }),
    ];
    const outcome = mergeBackup(current, incoming);
    expect(outcome.addedMatches).toBe(0);
    expect(outcome.skippedMatches).toBe(2);
    expect(outcome.state.matches).toHaveLength(1);
  });
});

describe('replaceFromBackup and export', () => {
  it('replaces the state and settings from the bundle', () => {
    const aliases = [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    const bundle = makeBundle({
      teamAliases: aliases,
      settings: {
        defaultView: 'table',
        defaultCurrency: 'JPY',
        backupReminderDays: 14,
        lastBackupAt: '2025-04-01T00:00:00.000Z',
      },
    });
    const state = replaceFromBackup(bundle);
    expect(state.matches).toHaveLength(1);
    expect(state.teamAliases).toEqual(aliases);
    expect(state.settings.defaultView).toBe('table');
    expect(state.settings.backupReminderDays).toBe(14);
  });

  it('keeps team and alias crest references when replacing from a backup', () => {
    const bundle = makeBundle();
    bundle.data.teams = bundle.data.teams.map((team, index) =>
      index === 0 ? { ...team, crestId: 'crest-current' } : team,
    );
    bundle.data.teamAliases = [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        crestId: 'crest-old',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    bundle.crestFiles = [
      { id: 'crest-current', dataUrl: CREST_DATA_URL },
      { id: 'crest-old', dataUrl: CREST_DATA_URL },
    ];
    const state = replaceFromBackup(bundle);
    expect(state.teams.find((team) => team.id === ids.north)?.crestId).toBe('crest-current');
    expect(state.teamAliases[0].crestId).toBe('crest-old');
  });

  it('builds a self-contained bundle for matches without photos', async () => {
    const aliases = [
      {
        id: 'alias-north-old',
        teamId: ids.north,
        alias: '北岸旧称',
        createdAt: '2024-01-02T00:00:00.000Z',
      },
    ];
    const state = makeState({ teamAliases: aliases });
    const { bundle, missingPhotos, missingCrests } = await buildBackupBundle(state);
    expect(bundle.app).toBe('kantai-notes');
    expect(bundle.version).toBe(1);
    expect(bundle.photoFiles).toEqual([]);
    expect(bundle.crestFiles).toEqual([]);
    expect(bundle.data.teamAliases).toEqual(aliases);
    expect(missingPhotos).toBe(0);
    expect(missingCrests).toBe(0);
    expect(validateBackupObject(bundle).errors).toEqual([]);
  });
});

describe('buildCsv', () => {
  it('starts with a UTF-8 BOM, includes headers and escapes quotes and newlines', () => {
    const state = makeState({
      matches: [
        makeMatch({
          id: 'csv-match',
          date: '2025-04-12',
          notes: '备注 "甲"，换行\n第二行',
          homeScore: 2,
          awayScore: 1,
          events: [makeEvent({ minute: 23, description: '远射, 破门' })],
        }),
      ],
    });
    const csv = buildCsv(state);
    expect(csv.startsWith('\uFEFF比赛ID,日期,开球时间')).toBe(true);
    expect(csv).toContain('城市联赛');
    expect(csv).toContain('"备注 ""甲""，换行\n第二行"');
    expect(csv).toContain('23\'');
    expect(csv).toContain('2-1');
    // 一场比赛一行（注释中的换行被 CSV 引号包裹，不拆行）。
  });

  it('writes the historical team names from the match snapshot into CSV', () => {
    const state = makeState({
      teamAliases: [
        {
          id: 'alias-north-old',
          teamId: ids.north,
          alias: '北岸旧称',
          createdAt: '2024-01-02T00:00:00.000Z',
        },
      ],
      matches: [
        makeMatch({
          id: 'csv-snapshot',
          date: '2025-04-12',
          homeTeamName: '北岸旧称',
          awayTeamName: '松林竞技',
          supportedTeamId: ids.north,
        }),
      ],
    });
    const csv = buildCsv(state);
    expect(csv).toContain(',北岸旧称,松林竞技,2-1,');
    expect(csv).toContain('北岸旧称');
  });
});
