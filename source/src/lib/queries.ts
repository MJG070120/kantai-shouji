import type { AppState, Match } from '../types';
import {
  attendanceType,
  getCompetition,
  getTeam,
  getVenue,
  isIncomplete,
  matchResult,
  sortMatchesDescending,
  venueCityFilterValue,
} from './domain';
import { normalizeName } from './utils';

export interface MatchFilters {
  q: string;
  year: string;
  competitionId: string;
  teamId: string;
  city: string;
  venueId: string;
  attendance: string;
  result: string;
  incomplete: boolean;
}

export const EMPTY_FILTERS: MatchFilters = {
  q: '',
  year: '',
  competitionId: '',
  teamId: '',
  city: '',
  venueId: '',
  attendance: '',
  result: '',
  incomplete: false,
};

export function filterOptionData(state: AppState): {
  years: string[];
  competitions: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  cities: { value: string; label: string }[];
  venues: { id: string; name: string; city: string }[];
} {
  const years = new Set<string>();
  const competitionIds = new Set<string>();
  const teamIds = new Set<string>();
  for (const match of state.matches) {
    years.add(match.date.slice(0, 4));
    if (match.competitionId) competitionIds.add(match.competitionId);
    teamIds.add(match.homeTeamId);
    teamIds.add(match.awayTeamId);
  }
  const competitions = Array.from(competitionIds)
    .map((id) => getCompetition(state, id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({ id: item.id, name: item.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  const teams = Array.from(teamIds)
    .map((id) => getTeam(state, id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({ id: item.id, name: item.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

  const cityMap = new Map<string, string>();
  const venues: { id: string; name: string; city: string }[] = [];
  const venueIdsInUse = new Set(
    state.matches.map((match) => match.venueId).filter((id): id is string => Boolean(id)),
  );
  for (const venue of state.venues) {
    if (!venueIdsInUse.has(venue.id)) continue;
    if (venue.name.trim()) {
      venues.push({ id: venue.id, name: venue.name, city: venue.city });
    }
    if (venue.city.trim()) {
      const value = venueCityFilterValue(venue);
      cityMap.set(value, venue.country ? `${venue.city} · ${venue.country}` : venue.city);
    }
  }
  const cities = Array.from(cityMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
  venues.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

  return {
    years: Array.from(years).sort((a, b) => Number(b) - Number(a)),
    competitions,
    teams,
    cities,
    venues,
  };
}

export function hasActiveFilters(filters: MatchFilters): boolean {
  return Boolean(
    filters.q ||
      filters.year ||
      filters.competitionId ||
      filters.teamId ||
      filters.city ||
      filters.venueId ||
      filters.attendance ||
      filters.result ||
      filters.incomplete,
  );
}

export function activeFilterCount(filters: MatchFilters): number {
  let count = 0;
  if (filters.q.trim()) count += 1;
  if (filters.year) count += 1;
  if (filters.competitionId) count += 1;
  if (filters.teamId) count += 1;
  if (filters.city) count += 1;
  if (filters.venueId) count += 1;
  if (filters.attendance) count += 1;
  if (filters.result) count += 1;
  if (filters.incomplete) count += 1;
  return count;
}

export function searchMatch(state: AppState, match: Match, query: string): boolean {
  const tokens = normalizeName(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const competition = getCompetition(state, match.competitionId);
  const home = getTeam(state, match.homeTeamId);
  const away = getTeam(state, match.awayTeamId);
  const supported = getTeam(state, match.supportedTeamId);
  const venue = getVenue(state, match.venueId);
  const teamIds = new Set(
    [match.homeTeamId, match.awayTeamId, match.supportedTeamId].filter((id): id is string => Boolean(id)),
  );
  const aliasNames = state.teamAliases
    .filter((alias) => teamIds.has(alias.teamId))
    .map((alias) => alias.alias);
  const haystack = normalizeName(
    [
      match.date,
      match.homeTeamName,
      match.awayTeamName,
      home?.name,
      away?.name,
      supported?.name,
      ...aliasNames,
      competition?.name,
      match.season,
      match.round,
      venue?.name,
      venue?.city,
      venue?.country,
      match.seatArea,
      match.weather,
      match.companions,
      match.mood,
      match.notes,
      ...match.events.map((event) => event.description),
    ]
      .filter(Boolean)
      .join(' '),
  );
  return tokens.every((token) => haystack.includes(token));
}

export function filterMatches(
  state: AppState,
  filters: MatchFilters,
  allMatches?: Match[],
): Match[] {
  const source = allMatches
    ? [...allMatches].sort(sortMatchesDescending)
    : [...state.matches].sort(sortMatchesDescending);
  return source.filter((match) => {
    if (filters.year && match.date.slice(0, 4) !== filters.year) return false;
    if (filters.competitionId && match.competitionId !== filters.competitionId) return false;
    if (filters.teamId && match.homeTeamId !== filters.teamId && match.awayTeamId !== filters.teamId) {
      return false;
    }
    if (filters.venueId && match.venueId !== filters.venueId) return false;
    if (filters.city) {
      const venue = getVenue(state, match.venueId);
      if (!venue || venueCityFilterValue(venue) !== filters.city) return false;
    }
    if (filters.attendance && attendanceType(match) !== filters.attendance) return false;
    if (filters.result && matchResult(match) !== filters.result) return false;
    if (filters.incomplete && !isIncomplete(state, match)) return false;
    if (filters.q.trim() && !searchMatch(state, match, filters.q)) return false;
    return true;
  });
}

export function pageSlice<T>(items: T[], page: number, pageSize: number): {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
} {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
    page: safePage,
    totalPages,
    totalItems,
  };
}
