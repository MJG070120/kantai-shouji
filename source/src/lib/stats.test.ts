import { describe, expect, it } from 'vitest';
import type { AppState, Match } from '../types';
import { computeStats, computeStreak, computeVenueSummaries } from './stats';
import { sortEvents } from './domain';
import { ids, makeEvent, makeMatch, makeState } from '../test/fixtures';

function stateWith(matches: Match[], overrides: Partial<AppState> = {}): AppState {
  return makeState({ matches, ...overrides });
}

describe('computeStats', () => {
  const matches: Match[] = [
    makeMatch({ id: 'm1', date: '2025-01-01' }),
    makeMatch({
      id: 'm2',
      date: '2025-01-02',
      homeTeamId: ids.pine,
      awayTeamId: ids.north,
      homeScore: 0,
      awayScore: 2,
      supportedTeamId: ids.north,
      venueId: ids.westGround,
      competitionId: ids.cup,
    }),
    makeMatch({
      id: 'm3',
      date: '2025-01-03',
      homeTeamId: ids.north,
      awayTeamId: ids.west,
      homeScore: 1,
      awayScore: 1,
      homeHalfScore: 0,
      awayHalfScore: 0,
      wentExtraTime: true,
      wentPenalties: true,
      homePenaltyScore: 4,
      awayPenaltyScore: 3,
      supportedTeamId: ids.north,
    }),
    makeMatch({
      id: 'm4',
      date: '2025-02-10',
      homeTeamId: ids.west,
      awayTeamId: ids.pine,
      homeScore: 2,
      awayScore: 0,
      homeHalfScore: 1,
      awayHalfScore: 0,
      supportedTeamId: ids.pine,
      venueId: ids.westGround,
    }),
    makeMatch({
      id: 'm5',
      date: '2024-12-01',
      homeTeamId: ids.west,
      awayTeamId: ids.pine,
      homeScore: 3,
      awayScore: 3,
      homeHalfScore: 2,
      awayHalfScore: 1,
      supportedTeamId: undefined,
      venueId: ids.unnamed,
      competitionId: undefined,
    }),
    makeMatch({
      id: 'm6',
      date: '2024-11-01',
      homeTeamId: ids.north,
      awayTeamId: ids.pine,
      homeScore: undefined,
      awayScore: undefined,
      homeHalfScore: undefined,
      awayHalfScore: undefined,
      supportedTeamId: ids.north,
      venueId: ids.liverpool,
      competitionId: ids.cup,
      isNeutralVenue: false,
    }),
    makeMatch({
      id: 'm7',
      date: '2025-01-04',
      homeTeamId: ids.north,
      awayTeamId: ids.pine,
      homeScore: 1,
      awayScore: 0,
      supportedTeamId: ids.north,
      isNeutralVenue: true,
    }),
  ];
  const state = stateWith(matches);
  const stats = computeStats(state);

  it('counts attended matches and distinct dimensions with missing data handled', () => {
    expect(stats.summary.totalMatches).toBe(7);
    expect(stats.summary.teamCount).toBe(3);
    expect(stats.summary.competitionCount).toBe(2);
    // 未命名球场不计入独立球场，但有城市的球场计入独立城市。
    expect(stats.summary.venueCount).toBe(3);
    expect(stats.summary.cityCount).toBe(4);
  });

  it('sums goals only when a complete full-time score exists', () => {
    expect(stats.summary.totalGoals).toBe(16);
    expect(stats.summary.scoredMatches).toBe(6);
    expect(stats.summary.missingScoreMatches).toBe(1);
  });

  it('calculates W/D/L from the supported team and excludes incomplete rows', () => {
    expect(stats.summary.win).toBe(3);
    expect(stats.summary.draw).toBe(1);
    expect(stats.summary.loss).toBe(1);
    expect(stats.summary.resultCounted).toBe(5);
    expect(stats.summary.resultExcluded).toBe(2);
    // 加时后 1-1，点球 4-3，仍按平局统计。
    const penaltyMatch = matches[2];
    const single = computeStats(stateWith([penaltyMatch])).summary;
    expect(single.draw).toBe(1);
    expect(single.win).toBe(0);
    expect(single.loss).toBe(0);
  });

  it('classifies home/away/neutral from venue neutrality and supported team', () => {
    expect(stats.attendanceCounts).toEqual([
      { type: 'home', count: 3 },
      { type: 'away', count: 2 },
      { type: 'neutral', count: 2 },
    ]);
    expect(stats.attendanceCounts.reduce((sum, item) => sum + item.count, 0)).toBe(7);
  });

  it('groups by year, competition, city and venue', () => {
    expect(stats.yearCounts).toEqual([
      { name: '2024', count: 2 },
      { name: '2025', count: 5 },
    ]);
    expect(stats.yearSeries).toEqual([
      { name: '2024', count: 2 },
      { name: '2025', count: 5 },
    ]);
    expect(stats.competitionCounts).toEqual([
      { id: ids.league, name: '城市联赛', count: 4 },
      { id: ids.cup, name: '足协杯', count: 2 },
    ]);
    expect(stats.competitionChart).toEqual([
      { name: '城市联赛', count: 4 },
      { name: '足协杯', count: 2 },
      { name: '未填写赛事', count: 1 },
    ]);
    expect(stats.topVenues.map((v) => [v.name, v.count])).toEqual([
      ['江湾体育场', 3],
      ['西城竞技场', 2],
      ['安菲尔德', 1],
    ]);
    expect(stats.cityCounts[0]).toMatchObject({ city: '上海', country: '中国', count: 3 });
    expect(stats.cityCounts.find((city) => city.city === '厦门')).toMatchObject({ count: 1 });
    const totalRanked = stats.cityCounts.reduce((sum, city) => sum + city.count, 0);
    expect(totalRanked).toBe(7);
  });

  it('recent matches and pending matches use the documented ordering', () => {
    expect(stats.recentMatches.map((match) => match.id)).toEqual(['m4', 'm7', 'm3', 'm2', 'm1']);
    expect(stats.pendingMatches.map((match) => match.id)).toEqual(['m5', 'm6']);
    expect(stats.recentMatches).toHaveLength(5);
  });

  it('computes the longest streak using unique calendar dates', () => {
    expect(stats.summary.streak).toEqual({
      days: 4,
      start: '2025-01-01',
      end: '2025-01-04',
    });
  });
});

describe('computeStreak', () => {
  function streakFor(dates: string[]) {
    return computeStreak(
      dates.map((date, index) => makeMatch({ id: `s-${index}`, date, kickoffTime: undefined })),
    );
  }

  it('returns zero when there are no matches', () => {
    expect(computeStreak([])).toEqual({ days: 0 });
  });

  it('deduplicates dates and counts a single day once', () => {
    expect(streakFor(['2024-03-01', '2024-03-01', '2024-03-01'])).toEqual({
      days: 1,
      start: '2024-03-01',
      end: '2024-03-01',
    });
  });

  it('breaks at month boundaries and gaps and chooses the later run on ties', () => {
    expect(
      streakFor(['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-10', '2024-02-11']),
    ).toEqual({ days: 3, start: '2024-01-30', end: '2024-02-01' });
    expect(
      streakFor(['2024-01-01', '2024-01-02', '2024-01-05', '2024-01-06']),
    ).toEqual({ days: 2, start: '2024-01-05', end: '2024-01-06' });
  });
});

describe('competition chart buckets and venue summaries', () => {
  it('shows top six competitions plus an aggregated bucket', () => {
    const state = makeState();
    const extraCompetitions = Array.from({ length: 7 }, (_, index) => ({
      id: `extra-comp-${index}`,
      name: `测试赛事 ${index + 1}`,
      createdAt: '2024-01-01T00:00:00.000Z',
    }));
    state.competitions.push(...extraCompetitions);
    state.matches = [
      // 让第一个赛事各多出现一次，确保排序稳定；其他赛事各出现一次。
      ...extraCompetitions.map((competition, index) =>
        makeMatch({
          id: `comp-match-${index}`,
          competitionId: competition.id,
          date: `2024-01-${String(index + 1).padStart(2, '0')}`,
        }),
      ),
      makeMatch({ id: 'league-1', competitionId: ids.league, date: '2024-03-01' }),
    ];
    const chart = computeStats(state).competitionChart;
    expect(chart).toHaveLength(7);
    expect(chart[chart.length - 1]).toEqual({ name: '其他赛事', count: 2 });
    expect(chart.reduce((sum, item) => sum + item.count, 0)).toBe(8);
  });

  it('keeps first and latest attendance dates per venue independent of insertion order', () => {
    const state = makeState({
      matches: [
        makeMatch({ id: 'v1', date: '2025-05-01' }),
        makeMatch({ id: 'v2', date: '2023-01-01' }),
        makeMatch({ id: 'v3', date: '2024-09-09', venueId: ids.westGround, homeTeamId: ids.pine, awayTeamId: ids.west }),
      ],
    });
    const venues = computeVenueSummaries(state);
    expect(venues[0]).toMatchObject({
      name: '江湾体育场',
      count: 2,
      firstDate: '2023-01-01',
      lastDate: '2025-05-01',
    });
  });
});

describe('sortEvents', () => {
  it('orders by phase, minute, stoppage and shootout order', () => {
    const sorted = sortEvents([
      makeEvent({ id: 'shootout-2', phase: 'penalty_shootout', minute: undefined, order: 2 }),
      makeEvent({ id: 'extra-1', phase: 'extra_time', minute: 91 }),
      makeEvent({ id: 'regular-90', phase: 'regular', minute: 90 }),
      makeEvent({ id: 'regular-45-2', phase: 'regular', minute: 45, stoppage: 2 }),
      makeEvent({ id: 'regular-45-1', phase: 'regular', minute: 45, stoppage: 1 }),
      makeEvent({ id: 'shootout-1', phase: 'penalty_shootout', minute: undefined, order: 1 }),
      makeEvent({ id: 'regular-23', phase: 'regular', minute: 23 }),
      makeEvent({ id: 'extra-120', phase: 'extra_time', minute: 120 }),
    ]);
    expect(sorted.map((event) => event.id)).toEqual([
      'regular-23',
      'regular-45-1',
      'regular-45-2',
      'regular-90',
      'extra-1',
      'extra-120',
      'shootout-1',
      'shootout-2',
    ]);
  });
});
