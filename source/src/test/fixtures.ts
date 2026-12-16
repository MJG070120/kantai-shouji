import type {
  AppState,
  Competition,
  Match,
  MatchEvent,
  Team,
  Venue,
} from '../types';
import { DEFAULT_SETTINGS } from '../lib/defaults';

export const ids = {
  north: 'team-north',
  pine: 'team-pine',
  west: 'team-west',
  league: 'comp-league',
  cup: 'comp-cup',
  jiangwan: 'venue-jiangwan',
  westGround: 'venue-west',
  unnamed: 'venue-unnamed',
  liverpool: 'venue-liverpool',
};

export const baseTeams: Team[] = [
  { id: ids.north, name: '北岸联', createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.pine, name: '松林竞技', createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.west, name: '西城联', createdAt: '2024-01-01T00:00:00.000Z' },
];

export const baseCompetitions: Competition[] = [
  { id: ids.league, name: '城市联赛', createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.cup, name: '足协杯', createdAt: '2024-01-01T00:00:00.000Z' },
];

export const baseVenues: Venue[] = [
  { id: ids.jiangwan, name: '江湾体育场', city: '上海', country: '中国', latitude: 31.3, longitude: 121.5, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.westGround, name: '西城竞技场', city: '成都', country: '中国', createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.unnamed, name: '', city: '厦门', country: '中国', createdAt: '2024-01-01T00:00:00.000Z' },
  { id: ids.liverpool, name: '安菲尔德', city: '利物浦', country: '英国', createdAt: '2024-01-01T00:00:00.000Z' },
];

export function makeEvent(overrides: Partial<MatchEvent> = {}): MatchEvent {
  return {
    id: 'event-1',
    type: 'goal',
    side: 'home',
    phase: 'regular',
    minute: 20,
    description: '',
    ...overrides,
  };
}

export function makeMatch(overrides: Partial<Match> = {}): Match {
  const date = overrides.date || '2025-01-01';
  return {
    id: 'match-1',
    date,
    kickoffTime: '19:35',
    competitionId: ids.league,
    season: '2025',
    round: '第 1 轮',
    homeTeamId: ids.north,
    awayTeamId: ids.pine,
    homeScore: 2,
    awayScore: 1,
    homeHalfScore: 1,
    awayHalfScore: 0,
    wentExtraTime: false,
    wentPenalties: false,
    supportedTeamId: ids.north,
    isAttended: true,
    venueId: ids.jiangwan,
    isNeutralVenue: false,
    currency: 'CNY',
    events: [],
    photos: [],
    sourceType: 'manual',
    verificationStatus: 'confirmed',
    createdAt: `${date}T12:00:00.000Z`,
    updatedAt: `${date}T12:00:00.000Z`,
    ...overrides,
  };
}

export function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: 1,
    teams: [...baseTeams],
    teamAliases: [],
    competitions: [...baseCompetitions],
    venues: [...baseVenues],
    matches: [],
    settings: { ...DEFAULT_SETTINGS },
    ...overrides,
  };
}
