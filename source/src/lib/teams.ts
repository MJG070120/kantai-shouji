import type { AppState, Match, Team, TeamAlias } from '../types';
import { newId, normalizeName, nowIso } from './utils';

export interface ResolvedTeam {
  team: Team;
  matchedBy: 'name' | 'alias';
  alias?: TeamAlias;
}

/**
 * 先在球队当前名称中精确匹配，再在曾用名中匹配。
 * 所有比较都使用同名归一化规则，避免大小写、空白差异造成重复球队。
 */
export function findTeamByNameOrAlias(
  teams: Team[],
  aliases: TeamAlias[],
  name: string,
): ResolvedTeam | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;
  const byName = teams.find((team) => normalizeName(team.name) === key);
  if (byName) return { team: byName, matchedBy: 'name' };
  const byAlias = aliases.find((alias) => normalizeName(alias.alias) === key);
  if (!byAlias) return undefined;
  const team = teams.find((item) => item.id === byAlias.teamId);
  return team ? { team, matchedBy: 'alias', alias: byAlias } : undefined;
}

export function resolveExistingTeam(state: AppState, name: string): ResolvedTeam | undefined {
  return findTeamByNameOrAlias(state.teams, state.teamAliases, name);
}

export function teamAliasesFor(state: AppState, teamId: string): TeamAlias[] {
  return state.teamAliases
    .filter((alias) => alias.teamId === teamId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.alias.localeCompare(b.alias, 'zh-CN'));
}

function canonicalName(state: AppState, teamId: string | undefined): string {
  if (!teamId) return '未知球队';
  return state.teams.find((team) => team.id === teamId)?.name || '未知球队';
}

/** 界面展示使用比赛记录时的队名快照；快照不存在时回退到球队当前名称。 */
export function homeTeamDisplayName(state: AppState, match: Match): string {
  return match.homeTeamName?.trim() || canonicalName(state, match.homeTeamId);
}

export function awayTeamDisplayName(state: AppState, match: Match): string {
  return match.awayTeamName?.trim() || canonicalName(state, match.awayTeamId);
}

export function supportedTeamDisplayName(state: AppState, match: Match): string | undefined {
  if (!match.supportedTeamId) return undefined;
  if (match.supportedTeamId === match.homeTeamId) return homeTeamDisplayName(state, match);
  if (match.supportedTeamId === match.awayTeamId) return awayTeamDisplayName(state, match);
  return canonicalName(state, match.supportedTeamId);
}

export interface MatchTeamIdentity {
  side: 'home' | 'away';
  teamId: string;
  team?: Team;
  alias?: TeamAlias;
  canonicalName: string;
  displayName: string;
  /** 当前队名使用球队队徽；曾用名优先使用曾用队徽，没有时沿用当前队徽。 */
  crestId?: string;
}

export function getMatchTeamIdentity(
  state: AppState,
  match: Match,
  side: 'home' | 'away',
): MatchTeamIdentity {
  const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId;
  const team = state.teams.find((item) => item.id === teamId);
  const snapshot = side === 'home' ? match.homeTeamName : match.awayTeamName;
  const alias = team
    ? state.teamAliases.find(
        (item) =>
          item.teamId === team.id &&
          normalizeName(item.alias) === normalizeName(snapshot?.trim() || team.name),
      )
    : undefined;
  const displayName = snapshot?.trim() || team?.name || (side === 'home' ? '主队' : '客队');
  return {
    side,
    teamId,
    team,
    alias,
    canonicalName: team?.name || displayName,
    displayName,
    crestId: alias?.crestId || team?.crestId,
  };
}

export function collectCrestIds(state: AppState): Set<string> {
  const ids = new Set<string>();
  for (const team of state.teams) {
    if (team.crestId) ids.add(team.crestId);
  }
  for (const alias of state.teamAliases) {
    if (alias.crestId) ids.add(alias.crestId);
  }
  return ids;
}

/** 现有记录第一次加载到新版本时，把当前队名固化为历史快照。 */
export function backfillTeamNameSnapshots(state: AppState): AppState {
  const teams = new Map(state.teams.map((team) => [team.id, team]));
  let changed = false;
  const matches = state.matches.map((match) => {
    const homeFallback = teams.get(match.homeTeamId)?.name;
    const awayFallback = teams.get(match.awayTeamId)?.name;
    const homeTeamName = match.homeTeamName?.trim() || homeFallback;
    const awayTeamName = match.awayTeamName?.trim() || awayFallback;
    if (
      homeTeamName === match.homeTeamName &&
      awayTeamName === match.awayTeamName
    ) {
      return match;
    }
    changed = true;
    return {
      ...match,
      ...(homeTeamName ? { homeTeamName } : {}),
      ...(awayTeamName ? { awayTeamName } : {}),
    };
  });
  return changed ? { ...state, matches } : state;
}

export function validateNewTeamAlias(state: AppState, teamId: string, alias: string): string | null {
  const trimmed = alias.trim();
  const team = state.teams.find((item) => item.id === teamId);
  if (!team) return '球队不存在';
  if (!trimmed) return '请输入曾用名';
  if (trimmed.length > 100) return '曾用名不能超过 100 个字';
  const key = normalizeName(trimmed);
  if (key === normalizeName(team.name)) return '曾用名不能与球队当前名称相同';
  if (state.teams.some((item) => normalizeName(item.name) === key)) {
    return '这个名称已经是另一支球队的当前名称，请使用“合并球队”';
  }
  const existingAlias = state.teamAliases.find((item) => normalizeName(item.alias) === key);
  if (existingAlias) {
    const owner = state.teams.find((item) => item.id === existingAlias.teamId);
    return owner
      ? `这个名称已经是「${owner.name}」的曾用名`
      : '这个曾用名已经存在';
  }
  const historicalOwner = state.matches.find(
    (match) =>
      (match.homeTeamId !== teamId &&
        match.homeTeamName &&
        normalizeName(match.homeTeamName) === key) ||
      (match.awayTeamId !== teamId &&
        match.awayTeamName &&
        normalizeName(match.awayTeamName) === key),
  );
  if (historicalOwner) {
    return '这个名称曾作为另一支球队的历史队名出现在比赛中，请使用“合并球队”把这些比赛并入同一支球队';
  }
  return null;
}

export function addTeamAlias(state: AppState, teamId: string, alias: string): AppState {
  return {
    ...state,
    teamAliases: [
      ...state.teamAliases,
      { id: newId(), teamId, alias: alias.trim(), createdAt: nowIso() },
    ],
  };
}

export function removeTeamAlias(state: AppState, aliasId: string): AppState {
  return {
    ...state,
    teamAliases: state.teamAliases.filter((alias) => alias.id !== aliasId),
  };
}

export function validateTeamMerge(state: AppState, sourceId: string, targetId: string): string | null {
  if (!sourceId || !targetId) return '请选择两支球队';
  if (sourceId === targetId) return '请选择两支不同的球队';
  const source = state.teams.find((team) => team.id === sourceId);
  const target = state.teams.find((team) => team.id === targetId);
  if (!source || !target) return '所选球队不存在';
  const conflictingMatches = state.matches.filter(
    (match) =>
      (match.homeTeamId === sourceId && match.awayTeamId === targetId) ||
      (match.homeTeamId === targetId && match.awayTeamId === sourceId),
  );
  if (conflictingMatches.length > 0) {
    const examples = conflictingMatches
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3)
      .map((match) => match.date)
      .join('、');
    return `有 ${conflictingMatches.length} 场比赛把「${source.name}」和「${target.name}」记录为对手（${examples}${conflictingMatches.length > 3 ? ' 等' : ''}），合并后会出现同一支球队对阵自己。请先检查这些比赛。`;
  }
  return null;
}

/**
 * 把 source 合并进 target：
 *  - 所有引用 source 的比赛改指向 target；
 *  - 没有队名快照的历史比赛写入 source 的原名称；
 *  - source 的原名称及其曾用名成为 target 的曾用名；
 *  - source 从球队列表移除。
 */
export function mergeTeams(state: AppState, sourceId: string, targetId: string): AppState {
  const error = validateTeamMerge(state, sourceId, targetId);
  if (error) throw new Error(error);
  const source = state.teams.find((team) => team.id === sourceId) as Team;
  const target = state.teams.find((team) => team.id === targetId) as Team;
  const finalTeams = state.teams.filter((team) => team.id !== sourceId);
  const reservedTeamNames = new Set(finalTeams.map((team) => normalizeName(team.name)));

  const matches = state.matches.map((match) => {
    const patch: Partial<Match> = {};
    if (match.homeTeamId === sourceId) {
      patch.homeTeamId = targetId;
      if (!match.homeTeamName?.trim()) patch.homeTeamName = source.name;
    }
    if (match.awayTeamId === sourceId) {
      patch.awayTeamId = targetId;
      if (!match.awayTeamName?.trim()) patch.awayTeamName = source.name;
    }
    if (match.supportedTeamId === sourceId) patch.supportedTeamId = targetId;
    return Object.keys(patch).length > 0 ? { ...match, ...patch } : match;
  });

  const nextAliases: TeamAlias[] = [];
  const seenAliasKeys = new Set<string>();
  for (const original of state.teamAliases) {
    const alias = original.teamId === sourceId ? { ...original, teamId: targetId } : original;
    if (!finalTeams.some((team) => team.id === alias.teamId)) continue;
    const key = normalizeName(alias.alias);
    if (!key || reservedTeamNames.has(key) || seenAliasKeys.has(key)) continue;
    nextAliases.push(alias);
    seenAliasKeys.add(key);
  }

  const sourceNameKey = normalizeName(source.name);
  if (
    source.name.trim() &&
    sourceNameKey !== normalizeName(target.name) &&
    !reservedTeamNames.has(sourceNameKey) &&
    !seenAliasKeys.has(sourceNameKey)
  ) {
    nextAliases.push({
      id: newId(),
      teamId: targetId,
      alias: source.name,
      ...(source.crestId ? { crestId: source.crestId } : {}),
      createdAt: nowIso(),
    });
    seenAliasKeys.add(sourceNameKey);
  }

  return {
    ...state,
    teams: finalTeams,
    teamAliases: nextAliases,
    matches,
  };
}

export function teamMatchCount(state: AppState, teamId: string): number {
  return state.matches.filter(
    (match) => match.homeTeamId === teamId || match.awayTeamId === teamId,
  ).length;
}

/** 设置或清除球队当前队徽；传入 undefined 表示移除。 */
export function setTeamCrest(state: AppState, teamId: string, crestId: string | undefined): AppState {
  return {
    ...state,
    teams: state.teams.map((team) => {
      if (team.id !== teamId) return team;
      const { crestId: _removed, ...rest } = team;
      return crestId ? { ...rest, crestId } : rest;
    }),
  };
}

/** 设置或清除曾用名的曾用队徽；传入 undefined 表示移除。 */
export function setTeamAliasCrest(
  state: AppState,
  aliasId: string,
  crestId: string | undefined,
): AppState {
  return {
    ...state,
    teamAliases: state.teamAliases.map((alias) => {
      if (alias.id !== aliasId) return alias;
      const { crestId: _removed, ...rest } = alias;
      return crestId ? { ...rest, crestId } : rest;
    }),
  };
}
