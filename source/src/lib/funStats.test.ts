import { describe, expect, it } from 'vitest';
import type { Match, PhotoMeta } from '../types';
import {
  computeFunStats,
  convertTicketToCnyCents,
  type FunStats,
} from './funStats';
import { ids, makeEvent, makeMatch, makeState } from '../test/fixtures';

function photo(index: number): PhotoMeta {
  return {
    id: `photo-${index}`,
    name: `photo-${index}.jpg`,
    type: 'image/jpeg',
    width: 100,
    height: 100,
    size: 100,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function funState(): FunStats {
  const matches: Match[] = [
    makeMatch({
      id: 'm1',
      date: '2025-01-01',
      homeTeamId: ids.north,
      awayTeamId: ids.pine,
      homeScore: 4,
      awayScore: 0,
      supportedTeamId: ids.north,
      ticketPriceCents: 50000,
      currency: 'CNY',
      events: [
        makeEvent({ id: 'e1', type: 'goal', description: '张野' }),
        makeEvent({ id: 'e2', type: 'penalty_goal', description: '张野', minute: 30 }),
        makeEvent({ id: 'e3', type: 'goal', phase: 'penalty_shootout', order: 1, description: '张野' }),
        makeEvent({ id: 'e4', type: 'own_goal', description: '李四', minute: 40 }),
        makeEvent({ id: 'e5', type: 'goal', description: '  张野  ', minute: 50 }),
        makeEvent({ id: 'e6', type: 'goal', description: '', minute: 60 }),
        makeEvent({ id: 'e7', type: 'yellow', description: '王五', minute: 70 }),
        makeEvent({ id: 'e8', type: 'red', description: '王五', minute: 75 }),
        makeEvent({ id: 'e9', type: 'second_yellow', description: '王五', minute: 80 }),
        makeEvent({ id: 'e10', type: 'red', description: '', minute: 85 }),
        makeEvent({ id: 'e11', type: 'yellow', description: '赵六', minute: 88 }),
      ],
    }),
    makeMatch({
      id: 'm2',
      date: '2025-01-02',
      homeTeamId: ids.west,
      awayTeamId: ids.north,
      homeScore: 3,
      awayScore: 2,
      supportedTeamId: ids.west,
      ticketPriceCents: 10000,
      currency: 'USD',
      photos: [photo(1), photo(2), photo(3)],
      events: [
        makeEvent({ id: 'e12', type: 'goal', side: 'home', description: '陈默' }),
      ],
    }),
    makeMatch({
      id: 'm3',
      date: '2025-01-03',
      homeTeamId: ids.north,
      awayTeamId: ids.west,
      homeScore: 5,
      awayScore: 1,
      supportedTeamId: ids.north,
      ticketPriceCents: 100000,
      currency: 'HKD',
    }),
    makeMatch({
      id: 'm4',
      date: '2025-01-04',
      homeTeamId: ids.pine,
      awayTeamId: ids.west,
      homeScore: 0,
      awayScore: 0,
      supportedTeamId: undefined,
      ticketPriceCents: 1_000_000,
      currency: 'JPY',
      photos: [photo(4), photo(5)],
    }),
    makeMatch({
      id: 'm5',
      date: '2025-01-05',
      homeScore: undefined,
      awayScore: undefined,
      homeHalfScore: undefined,
      awayHalfScore: undefined,
      supportedTeamId: ids.north,
      ticketPriceCents: 10000,
      currency: 'XYZ',
    }),
  ];
  return computeFunStats(makeState({ matches }));
}

describe('computeFunStats', () => {
  const fun = funState();

  it('ranks team goals from complete scorelines, including merged team identities', () => {
    expect(fun.scoredMatches).toBe(4);
    expect(fun.totalGoals).toBe(15);
    expect(fun.averageGoalsPerScoredMatch).toBe(3.75);
    expect(fun.teamGoalRanking.map((entry) => [entry.name, entry.goals, entry.scoredMatches])).toEqual([
      ['北岸联', 11, 3],
      ['西城联', 4, 3],
    ]);
  });

  it('counts player goals and cards from the event player field', () => {
    expect(fun.playerGoalRanking).toEqual([
      { player: '张野', goals: 3 },
      { player: '陈默', goals: 1 },
    ]);
    expect(fun.redCards.total).toBe(3);
    expect(fun.redCards.yellowTotal).toBe(3);
    expect(fun.redCards.byPlayer).toEqual([{ player: '王五', count: 2 }]);
    expect(fun.redCards.unnamedTotal).toBe(1);
  });

  it('finds the biggest margin and highest-scoring matches and lists every tie', () => {
    expect(fun.biggestMargins.map((record) => record.match.id)).toEqual(['m3', 'm1']);
    expect(fun.biggestMargins.map((record) => record.margin)).toEqual([4, 4]);
    expect(fun.highestScoringMatches.map((record) => record.match.id)).toEqual(['m3']);
    expect(fun.highestScoringMatches[0]).toMatchObject({
      totalGoals: 6,
      margin: 4,
      match: { id: 'm3' },
    });
  });

  it('converts every supported currency to CNY before ranking ticket prices', () => {
    expect(fun.ticketRecords.map((record) => [record.match.id, record.currency, record.cnyCents])).toEqual([
      ['m3', 'HKD', 85591],
      ['m2', 'USD', 67060],
      ['m1', 'CNY', 50000],
      ['m4', 'JPY', 41495],
    ]);
    expect(fun.topTicketRecords.map((record) => [record.match.id, record.currency, record.cnyCents])).toEqual([
      ['m3', 'HKD', 85591],
    ]);
    expect(fun.totalTicketCnyCents).toBe(244146);
    expect(fun.unconvertedTicketCount).toBe(1);
    expect(convertTicketToCnyCents(10000, 'usd')).toBe(67060);
    expect(convertTicketToCnyCents(1_000_000, 'JPY')).toBe(41495);
    expect(convertTicketToCnyCents(10000, 'XYZ')).toBeNull();
  });

  it('finds the most photographed matches and the longest supported-team streaks', () => {
    expect(fun.mostPhotosMatches).toMatchObject([{ count: 3, match: { id: 'm2' } }]);
    expect(fun.longestWinStreaks).toEqual([
      { length: 3, start: '2025-01-01', end: '2025-01-03' },
    ]);
    expect(fun.longestUnbeatenStreaks).toEqual([
      { length: 3, start: '2025-01-01', end: '2025-01-03' },
    ]);
  });

  it('ranks clean sheets and the most frequently watched fixtures', () => {
    expect(Object.fromEntries(fun.cleanSheetRanking.map((entry) => [entry.name, entry.cleanSheets]))).toEqual({
      北岸联: 1,
      松林竞技: 1,
      西城联: 1,
    });
    expect(fun.fixtureRanking).toHaveLength(3);
    expect(fun.fixtureRanking.slice(0, 2).every((entry) => entry.count === 2)).toBe(true);
    expect(new Set(fun.fixtureRanking.slice(0, 2).map((entry) => entry.label))).toEqual(
      new Set(['北岸联 vs 松林竞技', '北岸联 vs 西城联']),
    );
    expect(fun.fixtureRanking.find((entry) => entry.label === '松林竞技 vs 西城联')?.count).toBe(1);
  });

  it('returns empty defaults when there are no matches', () => {
    const empty = computeFunStats(makeState());
    expect(empty.teamGoalRanking).toEqual([]);
    expect(empty.playerGoalRanking).toEqual([]);
    expect(empty.cleanSheetRanking).toEqual([]);
    expect(empty.fixtureRanking).toEqual([]);
    expect(empty.redCards).toEqual({ total: 0, yellowTotal: 0, byPlayer: [], unnamedTotal: 0 });
    expect(empty.biggestMargins).toEqual([]);
    expect(empty.highestScoringMatches).toEqual([]);
    expect(empty.ticketRecords).toEqual([]);
    expect(empty.topTicketRecords).toEqual([]);
    expect(empty.totalTicketCnyCents).toBe(0);
    expect(empty.mostPhotosMatches).toEqual([]);
    expect(empty.longestWinStreaks).toEqual([]);
    expect(empty.longestUnbeatenStreaks).toEqual([]);
    expect(empty.averageGoalsPerScoredMatch).toBeNull();
  });
});

describe('win streak edge cases', () => {
  it('ignores unclassified matches and breaks streaks on draws and losses', () => {
    const base = {
      homeTeamId: ids.north,
      awayTeamId: ids.pine,
      homeScore: 1,
      awayScore: 0,
      supportedTeamId: ids.north,
    };
    const fun = computeFunStats(
      makeState({
        matches: [
          makeMatch({ ...base, id: 'w1', date: '2025-02-01' }),
          makeMatch({ ...base, id: 'd1', date: '2025-02-02', homeScore: 1, awayScore: 1 }),
          makeMatch({
            ...base,
            id: 'ignored',
            date: '2025-02-03',
            homeScore: undefined,
            awayScore: undefined,
          }),
          makeMatch({ ...base, id: 'w2', date: '2025-02-04' }),
          makeMatch({ ...base, id: 'w3', date: '2025-02-05' }),
          makeMatch({ ...base, id: 'w4', date: '2025-02-06' }),
          makeMatch({ ...base, id: 'ignored-no-support', date: '2025-02-07', supportedTeamId: undefined }),
        ],
      }),
    );
    expect(fun.longestWinStreaks).toEqual([{ length: 3, start: '2025-02-04', end: '2025-02-06' }]);
    expect(fun.longestUnbeatenStreaks).toEqual([{ length: 5, start: '2025-02-01', end: '2025-02-06' }]);
  });

  it('lists every match tied for a record and every win streak tied for the longest', () => {
    const fun = computeFunStats(
      makeState({
        matches: [
          makeMatch({
            id: 't1',
            date: '2025-04-01',
            homeScore: 2,
            awayScore: 0,
            ticketPriceCents: 10000,
            currency: 'USD',
            photos: [photo(1), photo(2)],
          }),
          makeMatch({
            id: 't2',
            date: '2025-04-02',
            homeTeamId: ids.pine,
            awayTeamId: ids.north,
            homeScore: 2,
            awayScore: 0,
            ticketPriceCents: 50000,
            currency: 'HKD',
            photos: [photo(3), photo(4)],
          }),
          makeMatch({
            id: 't3',
            date: '2025-04-03',
            homeScore: 1,
            awayScore: 1,
            ticketPriceCents: 67060,
            currency: 'CNY',
          }),
        ],
      }),
    );
    expect(fun.biggestMargins.map((record) => record.match.id)).toEqual(['t2', 't1']);
    expect(fun.highestScoringMatches.map((record) => record.match.id)).toEqual(['t3', 't2', 't1']);
    expect(fun.mostPhotosMatches.map((record) => record.match.id)).toEqual(['t2', 't1']);
    expect(fun.topTicketRecords.map((record) => [record.match.id, record.cnyCents])).toEqual([
      ['t3', 67060],
      ['t1', 67060],
    ]);
  });

  it('lists every tied win streak segment', () => {
    const fun = computeFunStats(
      makeState({
        matches: [
          makeMatch({ id: 's1', date: '2025-05-01', homeScore: 1, awayScore: 0 }),
          makeMatch({ id: 's2', date: '2025-05-02', homeScore: 0, awayScore: 1 }),
          makeMatch({ id: 's3', date: '2025-05-03', homeScore: 2, awayScore: 0 }),
          makeMatch({ id: 's4', date: '2025-05-04', homeScore: 0, awayScore: 2 }),
        ],
      }),
    );
    expect(fun.longestWinStreaks).toEqual([
      { length: 1, start: '2025-05-01', end: '2025-05-01' },
      { length: 1, start: '2025-05-03', end: '2025-05-03' },
    ]);
  });
});
