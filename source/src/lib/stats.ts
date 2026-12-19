import type {
  AppState,
  AttendanceType,
  Match,
  MatchResult,
} from '../types';
import {
  attendanceType,
  cityGroupKey,
  getCompetition,
  getVenue,
  incompleteReasons,
  isIncomplete,
  matchResult,
  scoreComplete,
  sortMatchesDescending,
} from './domain';
import { computeFunStats, type FunStats } from './funStats';

export interface NameCount {
  name: string;
  count: number;
}

export interface CompetitionCount {
  id: string | null;
  name: string;
  count: number;
}

export interface VenueCount {
  venueId: string;
  name: string;
  city: string;
  count: number;
  firstDate: string;
  lastDate: string;
}

export interface CityCount {
  key: string;
  city: string;
  country: string;
  count: number;
}

export interface StreakInfo {
  days: number;
  start?: string;
  end?: string;
}

export interface StatsSummary {
  totalMatches: number;
  venueCount: number;
  cityCount: number;
  teamCount: number;
  competitionCount: number;
  totalGoals: number;
  scoredMatches: number;
  missingScoreMatches: number;
  win: number;
  draw: number;
  loss: number;
  resultCounted: number;
  resultExcluded: number;
  streak: StreakInfo;
}

export interface StatsData {
  summary: StatsSummary;
  yearCounts: NameCount[];
  yearSeries: NameCount[];
  competitionCounts: CompetitionCount[];
  competitionChart: NameCount[];
  venueCounts: VenueCount[];
  cityCounts: CityCount[];
  attendanceCounts: { type: AttendanceType; count: number }[];
  resultCounts: { result: MatchResult; count: number }[];
  recentMatches: Match[];
  pendingMatches: Match[];
  topVenues: VenueCount[];
  topCities: CityCount[];
  fun: FunStats;
}

function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Math.floor(Date.UTC(year, (month || 1) - 1, day || 1) / 86_400_000);
}

export function computeStreak(matches: Match[]): StreakInfo {
  const dates = Array.from(new Set(matches.map((match) => match.date))).sort();
  if (dates.length === 0) return { days: 0 };

  let best: StreakInfo = { days: 0 };
  let runStart = dates[0];
  let runLength = 1;
  let previous = dates[0];

  const consider = (start: string, end: string, length: number) => {
    if (length > best.days || (length === best.days && best.start && start > best.start)) {
      best = { days: length, start, end };
    }
  };

  for (let i = 1; i < dates.length; i += 1) {
    const current = dates[i];
    if (dayNumber(current) - dayNumber(previous) === 1) {
      runLength += 1;
    } else {
      consider(runStart, previous, runLength);
      runStart = current;
      runLength = 1;
    }
    previous = current;
  }
  consider(runStart, previous, runLength);
  return best;
}

/** 按观赛次数、最近观赛日期、名称排序的球场汇总（只含有名称的球场）。 */
export function computeVenueSummaries(state: AppState): VenueCount[] {
  const map = new Map<string, VenueCount & { lastCreatedAt: string }>();
  for (const match of state.matches) {
    const venue = getVenue(state, match.venueId);
    if (!venue || !venue.name.trim()) continue;
    const existing = map.get(venue.id);
    if (!existing) {
      map.set(venue.id, {
        venueId: venue.id,
        name: venue.name,
        city: venue.city,
        count: 1,
        firstDate: match.date,
        lastDate: match.date,
        lastCreatedAt: match.createdAt,
      });
    } else {
      existing.count += 1;
      if (match.date < existing.firstDate) existing.firstDate = match.date;
      if (
        match.date > existing.lastDate ||
        (match.date === existing.lastDate && match.createdAt > existing.lastCreatedAt)
      ) {
        existing.lastDate = match.date;
        existing.lastCreatedAt = match.createdAt;
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.lastDate !== b.lastDate) return a.lastDate < b.lastDate ? 1 : -1;
      return a.name.localeCompare(b.name, 'zh-CN');
    })
    .map(({ lastCreatedAt: _lastCreatedAt, ...item }) => item);
}

export function computeStats(state: AppState): StatsData {
  const matches = [...state.matches].sort(sortMatchesDescending);
  const totalMatches = matches.length;

  const venueIds = new Set<string>();
  const cityKeys = new Set<string>();
  const teamIds = new Set<string>();
  const competitionIds = new Set<string>();
  let totalGoals = 0;
  let scoredMatches = 0;
  const yearMap = new Map<string, number>();
  const competitionMap = new Map<string, CompetitionCount>();
  const venueMap = new Map<string, VenueCount>();
  const cityMap = new Map<string, CityCount>();
  const resultCounter: Record<MatchResult, number> = { win: 0, draw: 0, loss: 0 };
  const attendanceCounter: Record<AttendanceType, number> = { home: 0, away: 0, neutral: 0 };

  for (const match of matches) {
    const venue = getVenue(state, match.venueId);
    if (venue && venue.name.trim()) venueIds.add(venue.id);
    const cityKey = cityGroupKey(state, match);
    if (cityKey && venue) {
      cityKeys.add(cityKey);
      const existingCity = cityMap.get(cityKey);
      if (existingCity) {
        existingCity.count += 1;
      } else {
        cityMap.set(cityKey, {
          key: cityKey,
          city: venue.city,
          country: venue.country,
          count: 1,
        });
      }
    }
    teamIds.add(match.homeTeamId);
    teamIds.add(match.awayTeamId);
    if (match.competitionId) {
      competitionIds.add(match.competitionId);
      const competition = getCompetition(state, match.competitionId);
      if (competition) {
        const existing = competitionMap.get(competition.id);
        if (existing) existing.count += 1;
        else competitionMap.set(competition.id, { id: competition.id, name: competition.name, count: 1 });
      }
    }
    if (scoreComplete(match)) {
      scoredMatches += 1;
      totalGoals += (match.homeScore as number) + (match.awayScore as number);
    }
    const year = match.date.slice(0, 4);
    yearMap.set(year, (yearMap.get(year) || 0) + 1);

    if (venue && venue.name.trim()) {
      const existingVenue = venueMap.get(venue.id);
      if (existingVenue) {
        existingVenue.count += 1;
        if (match.date < existingVenue.firstDate) existingVenue.firstDate = match.date;
        if (match.date > existingVenue.lastDate) existingVenue.lastDate = match.date;
      }
      else {
        venueMap.set(venue.id, {
          venueId: venue.id,
          name: venue.name,
          city: venue.city,
          count: 1,
          firstDate: match.date,
          lastDate: match.date,
        });
      }
    }

    const result = matchResult(match);
    if (result) resultCounter[result] += 1;
    attendanceCounter[attendanceType(match)] += 1;
  }

  const yearCounts: NameCount[] = Array.from(yearMap.entries())
    .map(([year, count]) => ({ name: year, count }))
    .sort((a, b) => Number(a.name) - Number(b.name));

  const yearSeries: NameCount[] = [];
  if (yearCounts.length > 0) {
    const firstYear = Number(yearCounts[0].name);
    const lastYear = Number(yearCounts[yearCounts.length - 1].name);
    if (Number.isFinite(firstYear) && Number.isFinite(lastYear) && lastYear - firstYear <= 60) {
      for (let year = firstYear; year <= lastYear; year += 1) {
        const key = String(year);
        yearSeries.push({ name: key, count: yearMap.get(key) || 0 });
      }
    } else {
      yearSeries.push(...yearCounts);
    }
  }

  const competitionCounts: CompetitionCount[] = Array.from(competitionMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const competitionChart: NameCount[] = [];
  const topCompetitions = competitionCounts.slice(0, 6);
  for (const item of topCompetitions) competitionChart.push({ name: item.name, count: item.count });
  if (competitionCounts.length > 6) {
    competitionChart.push({
      name: '其他赛事',
      count: competitionCounts.slice(6).reduce((sum, item) => sum + item.count, 0),
    });
  }
  if (totalMatches - competitionCounts.reduce((sum, item) => sum + item.count, 0) > 0) {
    competitionChart.push({
      name: '未填写赛事',
      count: totalMatches - competitionCounts.reduce((sum, item) => sum + item.count, 0),
    });
  }

  const venueCounts = Array.from(venueMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.lastDate !== b.lastDate) return a.lastDate < b.lastDate ? 1 : -1;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
  const cityCounts = Array.from(cityMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.city.localeCompare(b.city, 'zh-CN');
  });

  const resultCounted = resultCounter.win + resultCounter.draw + resultCounter.loss;
  const pendingMatches = matches.filter((match) => isIncomplete(state, match));
  const streak = computeStreak(matches);

  return {
    summary: {
      totalMatches,
      venueCount: venueIds.size,
      cityCount: cityKeys.size,
      teamCount: teamIds.size,
      competitionCount: competitionIds.size,
      totalGoals,
      scoredMatches,
      missingScoreMatches: totalMatches - scoredMatches,
      win: resultCounter.win,
      draw: resultCounter.draw,
      loss: resultCounter.loss,
      resultCounted,
      resultExcluded: totalMatches - resultCounted,
      streak,
    },
    yearCounts,
    yearSeries,
    competitionCounts,
    competitionChart,
    venueCounts,
    cityCounts,
    attendanceCounts: [
      { type: 'home', count: attendanceCounter.home },
      { type: 'away', count: attendanceCounter.away },
      { type: 'neutral', count: attendanceCounter.neutral },
    ],
    resultCounts: [
      { result: 'win', count: resultCounter.win },
      { result: 'draw', count: resultCounter.draw },
      { result: 'loss', count: resultCounter.loss },
    ],
    recentMatches: matches.slice(0, 5),
    pendingMatches,
    topVenues: venueCounts.slice(0, 5),
    topCities: cityCounts.slice(0, 5),
    fun: computeFunStats(state),
  };
}

export function incompleteCount(state: AppState): number {
  return state.matches.filter((match) => isIncomplete(state, match)).length;
}

export function pendingReasons(state: AppState, match: Match): string[] {
  return incompleteReasons(state, match);
}
