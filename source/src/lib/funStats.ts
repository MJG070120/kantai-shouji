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

export interface PlayerGoalEntry {
  player: string;
  goals: number;
}

export interface PlayerCardEntry {
  player: string;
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

export interface WinStreakRecord {
  length: number;
  start?: string;
  end?: string;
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
  redCards: {
    total: number;
    yellowTotal: number;
    byPlayer: PlayerCardEntry[];
  };
  biggestMargin: MarginRecord | null;
  highestScoringMatch: ScoringRecord | null;
  /** 所有有票价的比赛，按折算人民币后从高到低排列。 */
  ticketRecords: TicketRecord[];
  /** 不在内置参考汇率表中的票价数量。 */
  unconvertedTicketCount: number;
  mostPhotos: PhotoRecord | null;
  longestWinStreak: WinStreakRecord;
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

export function computeFunStats(state: AppState): FunStats {
  const matchesAscending = [...state.matches].sort(sortMatchesAscending);
  const teamNames = new Map(state.teams.map((team) => [team.id, team.name]));
  const teamGoalMap = new Map<string, TeamGoalEntry>();
  const playerGoalMap = new Map<string, { player: string; count: number }>();
  const playerCardMap = new Map<string, { player: string; count: number }>();
  let totalGoals = 0;
  let scoredMatches = 0;
  let redCardsTotal = 0;
  let yellowCardsTotal = 0;
  let biggestMargin: MarginRecord | null = null;
  let highestScoringMatch: ScoringRecord | null = null;
  let mostPhotos: PhotoRecord | null = null;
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
      };
      teamGoalMap.set(teamId, entry);
    }
    entry.goals += goals;
    entry.scoredMatches += 1;
  };

  let currentWinStreak = 0;
  let currentWinStreakStart = '';
  let longestWinStreak: WinStreakRecord = { length: 0 };

  for (const match of matchesAscending) {
    if (scoreComplete(match)) {
      const homeScore = match.homeScore as number;
      const awayScore = match.awayScore as number;
      const total = homeScore + awayScore;
      const margin = Math.abs(homeScore - awayScore);
      totalGoals += total;
      scoredMatches += 1;
      addTeamGoals(match.homeTeamId, homeScore, homeTeamDisplayName(state, match));
      addTeamGoals(match.awayTeamId, awayScore, awayTeamDisplayName(state, match));

      // 并列时取日期较近的一场（ascending 顺序下用 >= 让后遇到的比赛胜出）。
      if (
        !biggestMargin ||
        margin > biggestMargin.margin ||
        (margin === biggestMargin.margin && total >= biggestMargin.totalGoals)
      ) {
        biggestMargin = { match, margin, totalGoals: total };
      }
      if (
        !highestScoringMatch ||
        total > highestScoringMatch.totalGoals ||
        (total === highestScoringMatch.totalGoals && margin >= highestScoringMatch.margin)
      ) {
        highestScoringMatch = { match, totalGoals: total, margin };
      }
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

    if (match.photos.length > 0 && (!mostPhotos || match.photos.length >= mostPhotos.count)) {
      mostPhotos = { match, count: match.photos.length };
    }

    const result = matchResult(match);
    if (!result) continue;
    if (result === 'win') {
      currentWinStreak += 1;
      if (currentWinStreak === 1) currentWinStreakStart = match.date;
      if (currentWinStreak >= longestWinStreak.length) {
        longestWinStreak = {
          length: currentWinStreak,
          start: currentWinStreakStart,
          end: match.date,
        };
      }
    } else {
      currentWinStreak = 0;
      currentWinStreakStart = '';
    }
  }

  const sortPlayerCounts = (map: Map<string, { player: string; count: number }>) =>
    Array.from(map.values())
      .sort((a, b) => b.count - a.count || a.player.localeCompare(b.player, 'zh-CN'))
      .map((item) => ({ player: item.player, count: item.count }));

  const teamGoalRanking = Array.from(teamGoalMap.values())
    .filter((entry) => entry.goals > 0)
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        a.name.localeCompare(b.name, 'zh-CN') ||
        a.teamId.localeCompare(b.teamId),
    );

  const playerGoalRanking: PlayerGoalEntry[] = Array.from(playerGoalMap.values())
    .sort((a, b) => b.count - a.count || a.player.localeCompare(b.player, 'zh-CN'))
    .map((item) => ({ player: item.player, goals: item.count }));

  ticketRecords.sort((a, b) => {
    if (b.cnyCents !== a.cnyCents) return b.cnyCents - a.cnyCents;
    return sortMatchesDescending(a.match, b.match);
  });

  return {
    totalGoals,
    scoredMatches,
    averageGoalsPerScoredMatch: scoredMatches > 0 ? totalGoals / scoredMatches : null,
    teamGoalRanking,
    playerGoalRanking,
    redCards: {
      total: redCardsTotal,
      yellowTotal: yellowCardsTotal,
      byPlayer: sortPlayerCounts(playerCardMap),
    },
    biggestMargin,
    highestScoringMatch,
    ticketRecords,
    unconvertedTicketCount,
    mostPhotos,
    longestWinStreak,
  };
}
