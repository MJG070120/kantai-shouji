import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import {
  EMPTY_FILTERS,
  activeFilterCount,
  filterMatches,
  filterOptionData,
  hasActiveFilters,
  pageSlice,
  searchMatch,
  type MatchFilters,
} from './queries';
import { ids, makeMatch, makeState } from '../test/fixtures';

const matches: Match[] = [
  makeMatch({
    id: 'm1',
    date: '2025-05-01',
    notes: '小雨中的绝杀',
    homeTeamId: ids.north,
    awayTeamId: ids.pine,
    supportedTeamId: ids.north,
    competitionId: ids.league,
    venueId: ids.jiangwan,
    homeScore: 2,
    awayScore: 1,
  }),
  makeMatch({
    id: 'm2',
    date: '2024-06-01',
    homeTeamId: ids.pine,
    awayTeamId: ids.west,
    supportedTeamId: ids.west,
    competitionId: ids.cup,
    venueId: ids.westGround,
    homeScore: 0,
    awayScore: 1,
    homeHalfScore: 0,
    awayHalfScore: 0,
    notes: '客场看台',
  }),
  makeMatch({
    id: 'm3',
    date: '2024-06-02',
    homeTeamId: ids.west,
    awayTeamId: ids.north,
    supportedTeamId: ids.north,
    competitionId: ids.league,
    venueId: ids.jiangwan,
    homeScore: 1,
    awayScore: 1,
    homeHalfScore: 0,
    awayHalfScore: 0,
  }),
  makeMatch({
    id: 'm4',
    date: '2023-07-07',
    homeTeamId: ids.north,
    awayTeamId: ids.west,
    supportedTeamId: undefined,
    homeScore: 3,
    awayScore: 3,
    homeHalfScore: 2,
    awayHalfScore: 1,
    competitionId: undefined,
    venueId: ids.unnamed,
    isNeutralVenue: true,
  }),
];
const state = makeState({ matches });

function withFilters(patch: Partial<MatchFilters>): Match[] {
  return filterMatches(state, { ...EMPTY_FILTERS, ...patch });
}

describe('filterMatches', () => {
  it('sorts by date descending by default', () => {
    expect(withFilters({}).map((match) => match.id)).toEqual(['m1', 'm3', 'm2', 'm4']);
  });

  it('searches teams, venue, city, competition and notes', () => {
    expect(searchMatch(state, matches[0], '江湾')).toBe(true);
    expect(searchMatch(state, matches[0], '小雨')).toBe(true);
    expect(searchMatch(state, matches[0], '北岸')).toBe(true);
    expect(searchMatch(state, matches[0], '城市联赛')).toBe(true);
    expect(searchMatch(state, matches[0], '西城')).toBe(false);
    expect(searchMatch(state, matches[0], '北岸 江湾')).toBe(true);
    expect(searchMatch(state, matches[0], '北岸 成都')).toBe(false);
    expect(searchMatch(state, matches[2], '上海 中国')).toBe(true);
    expect(withFilters({ q: '江湾' }).map((match) => match.id)).toEqual(['m1', 'm3']);
  });

  it('filters by every supported dimension and combines them with AND', () => {
    expect(withFilters({ year: '2025' }).map((match) => match.id)).toEqual(['m1']);
    expect(withFilters({ competitionId: ids.cup }).map((match) => match.id)).toEqual(['m2']);
    expect(withFilters({ teamId: ids.pine }).map((match) => match.id)).toEqual(['m1', 'm2']);
    expect(withFilters({ venueId: ids.jiangwan }).map((match) => match.id)).toEqual(['m1', 'm3']);
    expect(withFilters({ city: '上海||中国' }).map((match) => match.id)).toEqual(['m1', 'm3']);
    expect(withFilters({ attendance: 'home' }).map((match) => match.id)).toEqual(['m1']);
    expect(withFilters({ attendance: 'away' }).map((match) => match.id)).toEqual(['m3', 'm2']);
    expect(withFilters({ attendance: 'neutral' }).map((match) => match.id)).toEqual(['m4']);
    expect(withFilters({ result: 'win' }).map((match) => match.id)).toEqual(['m1', 'm2']);
    expect(withFilters({ result: 'draw' }).map((match) => match.id)).toEqual(['m3']);
    expect(withFilters({ result: 'loss' })).toEqual([]);
    expect(withFilters({ incomplete: true }).map((match) => match.id)).toEqual(['m4']);
    expect(withFilters({ year: '2024', result: 'win' }).map((match) => match.id)).toEqual(['m2']);
  });

  it('reports active filters and counts them', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: '江湾' })).toBe(true);
    expect(activeFilterCount({ ...EMPTY_FILTERS, q: ' 江湾 ', year: '2025', incomplete: true })).toBe(3);
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
  });

  it('searches historical and alias names while a team filter uses the canonical team', () => {
    const historicalState = makeState({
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
          id: 'hist',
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
          awayTeamId: ids.west,
          homeTeamName: '北岸联',
          awayTeamName: '西城联',
        }),
      ],
    });
    const hist = historicalState.matches[0];
    expect(searchMatch(historicalState, hist, '北岸旧称')).toBe(true);
    expect(searchMatch(historicalState, hist, '北岸联')).toBe(true);
    expect(
      filterMatches(historicalState, { ...EMPTY_FILTERS, q: '北岸旧称' }).map((match) => match.id),
    ).toEqual(['current', 'hist']);
    expect(
      filterMatches(historicalState, { ...EMPTY_FILTERS, q: '北岸联' }).map((match) => match.id),
    ).toEqual(['current', 'hist']);
    expect(
      filterMatches(historicalState, { ...EMPTY_FILTERS, teamId: ids.north }).map((match) => match.id),
    ).toEqual(['current', 'hist']);
  });
});

describe('filterOptionData', () => {
  it('provides only referenced options and unique city labels', () => {
    const options = filterOptionData(state);
    expect(options.years).toEqual(['2025', '2024', '2023']);
    expect(options.competitions.map((item) => item.name).sort()).toEqual(['城市联赛', '足协杯'].sort());
    expect(options.teams.map((item) => item.name).sort()).toEqual(['北岸联', '松林竞技', '西城联'].sort());
    expect(options.venues.map((item) => item.name).sort()).toEqual(['江湾体育场', '西城竞技场'].sort());
    expect(options.cities).toHaveLength(3);
    expect(options.cities).toEqual(
      expect.arrayContaining([
        { value: '上海||中国', label: '上海 · 中国' },
        { value: '成都||中国', label: '成都 · 中国' },
        { value: '厦门||中国', label: '厦门 · 中国' },
      ]),
    );
  });
});

describe('pageSlice', () => {
  const items = Array.from({ length: 25 }, (_, index) => index + 1);
  it('paginates and clamps out-of-range pages', () => {
    expect(pageSlice(items, 1, 12)).toMatchObject({ items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], page: 1, totalPages: 3, totalItems: 25 });
    expect(pageSlice(items, 3, 12).items).toEqual([25]);
    expect(pageSlice(items, 99, 12).page).toBe(3);
    expect(pageSlice(items, -4, 12).page).toBe(1);
    expect(pageSlice([], 1, 12)).toMatchObject({ items: [], page: 1, totalPages: 1, totalItems: 0 });
  });
});
