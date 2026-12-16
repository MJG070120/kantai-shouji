import { describe, expect, it } from 'vitest';
import { emptyFormValues, validateEvent, validateMatchForm } from './validation';
import { ids, makeEvent, makeState } from '../test/fixtures';
import {
  centsToInput,
  formatMoney,
  formatEventMinute,
  isValidDateString,
  isValidTimeString,
  parseMoneyToCents,
} from './utils';

function minimalForm() {
  return {
    ...emptyFormValues('CNY'),
    date: '2025-06-01',
    homeTeamName: '北岸联',
    awayTeamName: '松林竞技',
  };
}

describe('validateMatchForm', () => {
  it('accepts a minimal form with date and two different teams', () => {
    expect(validateMatchForm(minimalForm())).toEqual({});
  });

  it('requires date, home team and away team and rejects same teams', () => {
    const errors = validateMatchForm({
      ...minimalForm(),
      date: '',
      homeTeamName: '',
      awayTeamName: '',
    });
    expect(errors.date).toBeTruthy();
    expect(errors.homeTeamName).toBeTruthy();
    expect(errors.awayTeamName).toBeTruthy();
    expect(
      validateMatchForm({ ...minimalForm(), awayTeamName: ' 北岸联 ' }).awayTeamName,
    ).toBeTruthy();
  });

  it('validates score pairs and half-time consistency', () => {
    const oneSide = validateMatchForm({ ...minimalForm(), homeScore: '2' });
    expect(oneSide.homeScore).toBeTruthy();
    expect(oneSide.awayScore).toBeTruthy();

    const halfOnly = validateMatchForm({ ...minimalForm(), homeHalfScore: '1', awayHalfScore: '0' });
    expect(halfOnly.homeHalfScore).toBeTruthy();

    const tooHigh = validateMatchForm({
      ...minimalForm(),
      homeScore: '1',
      awayScore: '0',
      homeHalfScore: '2',
      awayHalfScore: '0',
    });
    expect(tooHigh.homeHalfScore).toBe('半场比分不能大于主队全场比分');

    const negative = validateMatchForm({
      ...minimalForm(),
      homeScore: '-1',
      awayScore: '0',
    });
    expect(negative.homeScore).toBeTruthy();
    expect(validateMatchForm({ ...minimalForm(), homeScore: '1.5', awayScore: '0' }).homeScore).toBeTruthy();
  });

  it('requires extra time before penalties and pairs penalty scores', () => {
    const noExtra = validateMatchForm({
      ...minimalForm(),
      homeScore: '1',
      awayScore: '1',
      wentPenalties: true,
    });
    expect(noExtra.wentPenalties).toBeTruthy();

    const missingOnePenalty = validateMatchForm({
      ...minimalForm(),
      homeScore: '1',
      awayScore: '1',
      wentExtraTime: true,
      wentPenalties: true,
      homePenaltyScore: '4',
    });
    expect(missingOnePenalty.homePenaltyScore).toBeTruthy();
    expect(missingOnePenalty.awayPenaltyScore).toBeTruthy();

    const valid = validateMatchForm({
      ...minimalForm(),
      homeScore: '1',
      awayScore: '1',
      wentExtraTime: true,
      wentPenalties: true,
      homePenaltyScore: '4',
      awayPenaltyScore: '3',
    });
    expect(valid).toEqual({});
  });

  it('validates coordinates, ticket price, currency and rating', () => {
    const bothCoords = validateMatchForm({
      ...minimalForm(),
      venueName: '江湾体育场',
      latitude: '31.3',
      longitude: '121.5',
    });
    expect(bothCoords).toEqual({});

    const halfCoords = validateMatchForm({ ...minimalForm(), latitude: '31.3' });
    expect(halfCoords.latitude).toBeTruthy();
    expect(halfCoords.longitude).toBeTruthy();

    const badRating = validateMatchForm({ ...minimalForm(), personalRating: '6' });
    expect(badRating.personalRating).toBeTruthy();
    expect(validateMatchForm({ ...minimalForm(), personalRating: '5' }).personalRating).toBeUndefined();

    const badPrice = validateMatchForm({ ...minimalForm(), ticketPrice: '12.345' });
    expect(badPrice.ticketPrice).toBeTruthy();
    expect(validateMatchForm({ ...minimalForm(), ticketPrice: '120.50' }).ticketPrice).toBeUndefined();

    const badCurrency = validateMatchForm({ ...minimalForm(), currency: '人民币' });
    expect(badCurrency.currency).toBeTruthy();
  });

  it('reports invalid events', () => {
    const form = minimalForm();
    form.events = [
      makeEvent({ id: 'e1', phase: 'regular', minute: 23 }),
      makeEvent({ id: 'e2', phase: 'regular', minute: 91 }),
    ];
    const errors = validateMatchForm(form);
    expect(errors.events).toContain('第 2 条事件');
  });

  it('rejects a home and away side that resolve to the same team through an alias', () => {
    const state = makeState({
      teamAliases: [
        {
          id: 'alias-north-old',
          teamId: ids.north,
          alias: '北岸旧称',
          createdAt: '2024-01-02T00:00:00.000Z',
        },
      ],
    });
    const form = { ...minimalForm(), homeTeamName: '北岸旧称', awayTeamName: '北岸联' };
    expect(validateMatchForm(form)).toEqual({});
    const errors = validateMatchForm(form, state);
    expect(errors.awayTeamName).toContain('同一支球队');
  });
});

describe('validateEvent', () => {
  it('enforces minute ranges by phase', () => {
    expect(validateEvent(makeEvent({ phase: 'regular', minute: 1 }))).toBeNull();
    expect(validateEvent(makeEvent({ phase: 'regular', minute: 90, stoppage: 5 }))).toBeNull();
    expect(validateEvent(makeEvent({ phase: 'regular', minute: 91 }))).toBeTruthy();
    expect(validateEvent(makeEvent({ phase: 'extra_time', minute: 90 }))).toBeTruthy();
    expect(validateEvent(makeEvent({ phase: 'extra_time', minute: 120 }))).toBeNull();
  });

  it('requires a shootout order and ignores regular minute fields', () => {
    expect(
      validateEvent(makeEvent({ phase: 'penalty_shootout', minute: undefined, order: 1 })),
    ).toBeNull();
    expect(
      validateEvent(makeEvent({ phase: 'penalty_shootout', minute: undefined, order: undefined })),
    ).toBeTruthy();
    expect(
      validateEvent(makeEvent({ phase: 'penalty_shootout', minute: undefined, order: 31 })),
    ).toBeTruthy();
  });
});

describe('date, time and money helpers', () => {
  it('validates date and time formats', () => {
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2023-02-29')).toBe(false);
    expect(isValidDateString('2024-13-01')).toBe(false);
    expect(isValidTimeString('19:35')).toBe(true);
    expect(isValidTimeString('24:00')).toBe(false);
  });

  it('round-trips money in minor units', () => {
    expect(parseMoneyToCents('120.50', 'CNY')).toBe(12050);
    expect(parseMoneyToCents('120.5', 'CNY')).toBe(12050);
    expect(parseMoneyToCents('', 'CNY')).toBeNull();
    expect(Number.isNaN(parseMoneyToCents('12.345', 'CNY'))).toBe(true);
    expect(Number.isNaN(parseMoneyToCents('120.5', 'JPY'))).toBe(true);
    expect(parseMoneyToCents('1200', 'JPY')).toBe(120000);
    expect(centsToInput(12050, 'CNY')).toBe('120.50');
    expect(centsToInput(120000, 'JPY')).toBe('1200');
    expect(formatMoney(12050, 'CNY')).toContain('120.50');
  });

  it('formats event minutes with stoppage time', () => {
    expect(formatEventMinute(45, 2)).toBe("45+2'");
    expect(formatEventMinute(23, undefined)).toBe("23'");
    expect(formatEventMinute(undefined, 2)).toBe('—');
  });
});
