import type { AppState, Match } from '../types';
import { CNY_PER_CURRENCY } from './constants';
import {
  matchResult,
  scoreComplete,
  sortMatchesAscending,
  sortMatchesDescending,
} from './domain';
import { awayTeamDisplayName, homeTeamDisplayName } from './teams';
import { normalizeName } from './utils';

export interface TeamGoalEntry {
  teamId: string;
  name: string;
  goals: number;
  /** 参与统计的完整比分场次。 */
  scoredMatches: number;
}

export interface CleanSheetEntry {
  teamId: string;
  name: string;
  cleanSheets: number;
  scoredMatches: number;
}

export interface PlayerGoalEntry {
  player: string;
  goals: number;
}

export interface PlayerCardEntry {
  player: string;
  count: number;
}

export interface FixturePairEntry {
  key: string;
  label: string;
  count: number;
}

export interface MarginRecord {
  match: Match;
  margin: number;
  totalGoals: number;
}

export interface ScoringRecord {
  match: Match;
  totalGoals: number;
  margin: number;
}

export interface TicketRecord {
  match: Match;
  currency: string;
  /** 原币种的最小货币单位（分）。 */
  priceCents: number;
  /** 按内置参考汇率折算后的人民币分。 */
  cnyCents: number;
}

export interface StreakRecord {
  length: number;
  start: string;
  end: string;
}

export interface PhotoRecord {
  match: Match;
  count: number;
}

export interface FunStats {
  totalGoals: number;
  scoredMatches: number;
  averageGoalsPerScoredMatch: number | null;
  teamGoalRanking: TeamGoalEntry[];
  playerGoalRanking: PlayerGoalEntry[];
  cleanSheetRanking: CleanSheetEntry[];
  /** 按不区分主客场的两队组合统计观赛场次。 */
  fixtureRanking: FixturePairEntry[];
  redCards: {
    total: number;
    yellowTotal: number;
    byPlayer: PlayerCardEntry[];
    /** 没有填写球员姓名的红牌数量。 */
    unnamedTotal: number;
  };
  /** 最大分差并列的所有比赛，日期较近的在前。 */
  biggestMargins: MarginRecord[];
  /** 最多进球并列的所有比赛，日期较近的在前。 */
  highestScoringMatches: ScoringRecord[];
  /** 所有有票价的比赛，按折算人民币后从高到低排列。 */
  ticketRecords: TicketRecord[];
  /** 折算人民币后并列最贵的所有比赛。 */
  topTicketRecords: TicketRecord[];
  /** 所有可折算票价合计的人民币分。 */
  totalTicketCnyCents: number;
  /** 不在内置参考汇率表中的票价数量。 */
  unconvertedTicketCount: number;
  /** 照片数量并列最多的所有比赛。 */
  mostPhotosMatches: PhotoRecord[];
  /** 最长连胜并列的所有连续段。 */
  longestWinStreaks: StreakRecord[];
  /** 最长不败并列的所有连续段。 */
  longestUnbeatenStreaks: StreakRecord[];
}

/** 返回 1 单位指定货币折合多少人民币；不支持的货币返回 undefined。 */
export function cnyRateFor(currency: string): number | undefined {
  return CNY_PER_CURRENCY[currency.trim().toUpperCase()];
}

/** 把某币种票价（分）折算为人民币分；未知币种不参与统一排序。 */
export function convertTicketToCnyCents(priceCents: number, currency: string): number | null {
  const rate = cnyRateFor(currency);
  if (rate === undefined || !Number.isFinite(priceCents)) return null;
  return Math.round(priceCents * rate);
}

function addPlayerCount(map: Map<string, { player: string; count: number }>, rawName: string) {
  const name = rawName.trim();
  if (!name) return;
  const key = normalizeName(name);
  if (!key) return;
  const existing = map.get(key);
  if (existing) existing.count += 1;
  else map.set(key, { player: name, count: 1 });
}

function sortRecordsNewest<T extends { match: Match }>(records: T[]): T[] {
  return [...records].sort((a, b) => sortMatchesDescending(a.match, b.match));
}

function selectLongestStreaks(streaks: StreakRecord[]): StreakRecord[] {
  if (streaks.length === 0) return [];
  const max = Math.max(...streaks.map((streak) => streak.length));
  return streaks
    .filter((streak) => streak.length === max)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export function computeFunStats(state: AppState): FunStats {
  const matchesAscending = [...state.matches].sort(sortMatchesAscending);
  const teamNames = new Map(state.teams.map((team) => [team.id, team.name]));
  const teamGoalMap = new Map<string, TeamGoalEntry & { cleanSheets: number }>();
  const fixtureMap = new Map<string, FixturePairEntry>();
  const playerGoalMap = new Map<string, { player: string; count: number }>();
  const playerCardMap = new Map<string, { player: string; count: number }>();
  let totalGoals = 0;
  let scoredMatches = 0;
  let redCardsTotal = 0;
  let yellowCardsTotal = 0;
  const marginRecords: MarginRecord[] = [];
  const scoringRecords: ScoringRecord[] = [];
  const photoRecords: PhotoRecord[] = [];
  const ticketRecords: TicketRecord[] = [];
  let unconvertedTicketCount = 0;

  const addTeamGoals = (teamId: string, goals: number, fallbackName: string) => {
    let entry = teamGoalMap.get(teamId);
    if (!entry) {
      entry = {
        teamId,
        name: teamNames.get(teamId) || fallbackName || '未知球队',
        goals: 0,
        scoredMatches: 0,
        cleanSheets: 0,
      };
      teamGoalMap.set(teamId, entry);
    }
    entry.goals += goals;
    entry.scoredMatches += 1;
  };

  let currentWinStreak: StreakRecord | null = null;
  let currentUnbeatenStreak: StreakRecord | null = null;
  const winStreakCandidates: StreakRecord[] = [];
  const unbeatenStreakCandidates: StreakRecord[] = [];

  for (const match of matchesAscending) {
    const homeName = teamNames.get(match.homeTeamId) || homeTeamDisplayName(state, match);
    const awayName = teamNames.get(match.awayTeamId) || awayTeamDisplayName(state, match);

    const pairKey = [match.homeTeamId, match.awayTeamId].sort().join('||');
    const pairLabel = [homeName, awayName].sort((a, b) => a.localeCompare(b, 'zh-CN')).join(' vs ');
    const existingFixture = fixtureMap.get(pairKey);
    if (existingFixture) existingFixture.count += 1;
    else fixtureMap.set(pairKey, { key: pairKey, label: pairLabel, count: 1 });

    if (scoreComplete(match)) {
      const homeScore = match.homeScore as number;
      const awayScore = match.awayScore as number;
      const total = homeScore + awayScore;
      const margin = Math.abs(homeScore - awayScore);
      totalGoals += total;
      scoredMatches += 1;
      addTeamGoals(match.homeTeamId, homeScore, homeName);
      addTeamGoals(match.awayTeamId, awayScore, awayName);
      if (awayScore === 0) {
        const homeEntry = teamGoalMap.get(match.homeTeamId);
        if (homeEntry) homeEntry.cleanSheets += 1;
      }
      if (homeScore === 0) {
        const awayEntry = teamGoalMap.get(match.awayTeamId);
        if (awayEntry) awayEntry.cleanSheets += 1;
      }
      marginRecords.push({ match, margin, totalGoals: total });
      scoringRecords.push({ match, totalGoals: total, margin });
    }

    for (const event of match.events) {
      const playerName = event.description.trim();
      if (
        (event.type === 'goal' || event.type === 'penalty_goal') &&
        event.phase !== 'penalty_shootout'
      ) {
        addPlayerCount(playerGoalMap, playerName);
      }
      if (event.type === 'red' || event.type === 'second_yellow') {
        redCardsTotal += 1;
        addPlayerCount(playerCardMap, playerName);
      }
      if (event.type === 'yellow' || event.type === 'second_yellow') {
        yellowCardsTotal += 1;
      }
    }

    if (
      typeof match.ticketPriceCents === 'number' &&
      Number.isFinite(match.ticketPriceCents) &&
      match.ticketPriceCents >= 0
    ) {
      const currency = (match.currency || 'CNY').trim().toUpperCase();
      const cnyCents = convertTicketToCnyCents(match.ticketPriceCents, currency);
      if (cnyCents === null) {
        unconvertedTicketCount += 1;
      } else {
        ticketRecords.push({
          match,
          currency,
          priceCents: match.ticketPriceCents,
          cnyCents,
        });
      }
    }

    if (match.photos.length > 0) {
      photoRecords.push({ match, count: match.photos.length });
    }

    const result = matchResult(match);
    if (result) {
      if (result === 'win') {
        if (!currentWinStreak) {
          currentWinStreak = { length: 0, start: match.date, end: match.date };
        }
        currentWinStreak.length += 1;
        currentWinStreak.end = match.date;
      } else if (currentWinStreak) {
        winStreakCandidates.push(currentWinStreak);
        currentWinStreak = null;
      }

      if (result !== 'loss') {
        if (!currentUnbeatenStreak) {
          currentUnbeatenStreak = { length: 0, start: match.date, end: match.date };
        }
        currentUnbeatenStreak.length += 1;
        currentUnbeatenStreak.end = match.date;
      } else if (currentUnbeatenStreak) {
        unbeatenStreakCandidates.push(currentUnbeatenStreak);
        currentUnbeatenStreak = null;
      }
    }
  }

  if (currentWinStreak) winStreakCandidates.push(currentWinStreak);
  if (currentUnbeatenStreak) unbeatenStreakCandidates.push(currentUnbeatenStreak);

  const sortPlayerCounts = (map: Map<string, { player: string; count: number }>) =>
    Array.from(map.values())
      .sort((a, b) => b.count - a.count || a.player.localeCompare(b.player, 'zh-CN'))
      .map((item) => ({ player: item.player, count: item.count }));

  const teamGoalRanking = Array.from(teamGoalMap.values())
    .filter((entry) => entry.goals > 0)
    .map(({ teamId, name, goals, scoredMatches: count }) => ({
      teamId,
      name,
      goals,
      scoredMatches: count,
    }))
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        a.name.localeCompare(b.name, 'zh-CN') ||
        a.teamId.localeCompare(b.teamId),
    );

  const cleanSheetRanking: CleanSheetEntry[] = Array.from(teamGoalMap.values())
    .filter((entry) => entry.cleanSheets > 0)
    .map(({ teamId, name, cleanSheets, scoredMatches: count }) => ({
      teamId,
      name,
      cleanSheets,
      scoredMatches: count,
    }))
    .sort(
      (a, b) =>
        b.cleanSheets - a.cleanSheets ||
        a.name.localeCompare(b.name, 'zh-CN') ||
        a.teamId.localeCompare(b.teamId),
    );

  const playerGoalRanking: PlayerGoalEntry[] = Array.from(playerGoalMap.values())
    .sort((a, b) => b.count - a.count || a.player.localeCompare(b.player, 'zh-CN'))
    .map((item) => ({ player: item.player, goals: item.count }));

  const fixtureRanking = Array.from(fixtureMap.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN'),
  );

  const redByPlayer = sortPlayerCounts(playerCardMap);

  const biggestMargins =
    marginRecords.length === 0
      ? []
      : (() => {
          const max = Math.max(...marginRecords.map((record) => record.margin));
          return sortRecordsNewest(marginRecords.filter((record) => record.margin === max));
        })();

  const highestScoringMatches =
    scoringRecords.length === 0
      ? []
      : (() => {
          const max = Math.max(...scoringRecords.map((record) => record.totalGoals));
          return sortRecordsNewest(scoringRecords.filter((record) => record.totalGoals === max));
        })();

  const mostPhotosMatches =
    photoRecords.length === 0
      ? []
      : (() => {
          const max = Math.max(...photoRecords.map((record) => record.count));
          return sortRecordsNewest(photoRecords.filter((record) => record.count === max));
        })();

  ticketRecords.sort((a, b) => {
    if (b.cnyCents !== a.cnyCents) return b.cnyCents - a.cnyCents;
    return sortMatchesDescending(a.match, b.match);
  });
  const topTicketRecords =
    ticketRecords.length === 0
      ? []
      : ticketRecords.filter((record) => record.cnyCents === ticketRecords[0].cnyCents);
  const totalTicketCnyCents = ticketRecords.reduce((sum, record) => sum + record.cnyCents, 0);

  return {
    totalGoals,
    scoredMatches,
    averageGoalsPerScoredMatch: scoredMatches > 0 ? totalGoals / scoredMatches : null,
    teamGoalRanking,
    playerGoalRanking,
    cleanSheetRanking,
    fixtureRanking,
    redCards: {
      total: redCardsTotal,
      yellowTotal: yellowCardsTotal,
      byPlayer: redByPlayer,
      unnamedTotal: Math.max(
        0,
        redCardsTotal - redByPlayer.reduce((sum, item) => sum + item.count, 0),
      ),
    },
    biggestMargins,
    highestScoringMatches,
    ticketRecords,
    topTicketRecords,
    totalTicketCnyCents,
    unconvertedTicketCount,
    mostPhotosMatches,
    longestWinStreaks: selectLongestStreaks(winStreakCandidates),
    longestUnbeatenStreaks: selectLongestStreaks(unbeatenStreakCandidates),
  };
}
