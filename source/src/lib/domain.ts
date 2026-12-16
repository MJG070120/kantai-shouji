import type {
  AppState,
  AttendanceType,
  Competition,
  Match,
  MatchEvent,
  MatchResult,
  Team,
  Venue,
} from '../types';
import { PHASE_ORDER } from './constants';

export function getTeam(state: AppState, id: string | undefined): Team | undefined {
  if (!id) return undefined;
  return state.teams.find((team) => team.id === id);
}

export function getCompetition(state: AppState, id: string | undefined): Competition | undefined {
  if (!id) return undefined;
  return state.competitions.find((competition) => competition.id === id);
}

export function getVenue(state: AppState, id: string | undefined): Venue | undefined {
  if (!id) return undefined;
  return state.venues.find((venue) => venue.id === id);
}

export function teamName(state: AppState, id: string | undefined): string {
  return getTeam(state, id)?.name || '未知球队';
}

export function competitionName(state: AppState, id: string | undefined): string {
  return getCompetition(state, id)?.name || '未填写赛事';
}

export function venueLabel(state: AppState, id: string | undefined): string {
  return getVenue(state, id)?.name || '未填写球场';
}

export function venueLocation(venue: Venue | undefined): string {
  if (!venue) return '';
  return [venue.city, venue.country].filter(Boolean).join('，');
}

export function scoreComplete(match: Match): boolean {
  return (
    typeof match.homeScore === 'number' &&
    typeof match.awayScore === 'number' &&
    Number.isFinite(match.homeScore) &&
    Number.isFinite(match.awayScore)
  );
}

export function halfScoreComplete(match: Match): boolean {
  return typeof match.homeHalfScore === 'number' && typeof match.awayHalfScore === 'number';
}

/** 胜平负以“我支持的球队”为视角；全场比分含加时、不含点球大战。 */
export function matchResult(match: Match): MatchResult | null {
  if (!scoreComplete(match)) return null;
  if (!match.supportedTeamId) return null;
  if (match.supportedTeamId !== match.homeTeamId && match.supportedTeamId !== match.awayTeamId) {
    return null;
  }
  const homeScore = match.homeScore as number;
  const awayScore = match.awayScore as number;
  if (homeScore === awayScore) return 'draw';
  const supportedIsHome = match.supportedTeamId === match.homeTeamId;
  const supportedScore = supportedIsHome ? homeScore : awayScore;
  const opponentScore = supportedIsHome ? awayScore : homeScore;
  return supportedScore > opponentScore ? 'win' : 'loss';
}

/**
 * 观赛类型：主场 / 客场 / 中立。
 * 中立场或未填写支持球队，均归为中立。
 */
export function attendanceType(match: Match): AttendanceType {
  if (match.isNeutralVenue || !match.supportedTeamId) return 'neutral';
  if (match.supportedTeamId === match.homeTeamId) return 'home';
  if (match.supportedTeamId === match.awayTeamId) return 'away';
  return 'neutral';
}

export function incompleteReasons(state: AppState, match: Match): string[] {
  const reasons: string[] = [];
  if (!match.competitionId) reasons.push('赛事');
  const venue = getVenue(state, match.venueId);
  if (!venue) {
    reasons.push('球场', '城市');
  } else {
    if (!venue.name.trim()) reasons.push('球场');
    if (!venue.city.trim()) reasons.push('城市');
  }
  if (!scoreComplete(match)) reasons.push('全场比分');
  return reasons;
}

export function isIncomplete(state: AppState, match: Match): boolean {
  return incompleteReasons(state, match).length > 0;
}

export function sortMatchesDescending(a: Match, b: Match): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const aKick = a.kickoffTime || '';
  const bKick = b.kickoffTime || '';
  if (aKick !== bKick) {
    if (!aKick) return 1;
    if (!bKick) return -1;
    return aKick < bKick ? 1 : -1;
  }
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

export function sortMatchesAscending(a: Match, b: Match): number {
  return -sortMatchesDescending(a, b);
}

/**
 * 事件顺序：常规时间 → 加时赛 → 点球大战。
 * 常规/加时按分钟和补时；点球大战按踢球序号。
 */
export function sortEvents(events: MatchEvent[]): MatchEvent[] {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => {
      const phase = PHASE_ORDER[a.event.phase] - PHASE_ORDER[b.event.phase];
      if (phase !== 0) return phase;
      if (a.event.phase === 'penalty_shootout') {
        const ao = a.event.order ?? a.index + 1;
        const bo = b.event.order ?? b.index + 1;
        if (ao !== bo) return ao - bo;
      } else {
        const am = (a.event.minute ?? 0) * 100 + (a.event.stoppage ?? 0);
        const bm = (b.event.minute ?? 0) * 100 + (b.event.stoppage ?? 0);
        if (am !== bm) return am - bm;
      }
      return a.index - b.index;
    })
    .map(({ event }) => event);
}

/** 统一的城市分组键，避免不同国家的同名城市被合并。 */
export function cityGroupKey(state: AppState, match: Match): string | null {
  const venue = getVenue(state, match.venueId);
  if (!venue || !venue.city.trim()) return null;
  return `${venue.city.normalize('NFKC').trim().toLowerCase()}||${venue.country
    .normalize('NFKC')
    .trim()
    .toLowerCase()}`;
}

export function venueCityFilterValue(venue: Venue): string {
  return `${venue.city.normalize('NFKC').trim().toLowerCase()}||${venue.country
    .normalize('NFKC')
    .trim()
    .toLowerCase()}`;
}

export function matchCityFilterValue(state: AppState, match: Match): string {
  return cityGroupKey(state, match) || '';
}
