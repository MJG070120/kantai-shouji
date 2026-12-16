import type {
  AppState,
  Competition,
  Match,
  MatchEvent,
  MatchFormValues,
  Team,
  TeamAlias,
  Venue,
} from '../types';
import { getCompetition, getTeam, getVenue, sortEvents } from './domain';
import {
  centsToInput,
  newId,
  normalizeName,
  nowIso,
  parseMoneyToCents,
} from './utils';
import { validateMatchForm } from './validation';
import {
  findTeamByNameOrAlias,
  homeTeamDisplayName,
  awayTeamDisplayName,
} from './teams';

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function optionalInt(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return Number(trimmed);
}

function findOrCreateTeam(
  teams: Team[],
  aliases: TeamAlias[],
  name: string,
  now: string,
): Team {
  const resolved = findTeamByNameOrAlias(teams, aliases, name);
  if (resolved) return resolved.team;
  const team: Team = { id: newId(), name, createdAt: now };
  teams.push(team);
  return team;
}

function findOrCreateCompetition(
  competitions: Competition[],
  name: string,
  now: string,
): Competition {
  const key = normalizeName(name);
  const existing = competitions.find((competition) => normalizeName(competition.name) === key);
  if (existing) return existing;
  const competition: Competition = { id: newId(), name, createdAt: now };
  competitions.push(competition);
  return competition;
}

function numericOrUndefined(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeVenueFields(values: MatchFormValues): {
  name: string;
  city: string;
  country: string;
  latitude?: number;
  longitude?: number;
} {
  return {
    name: values.venueName.trim(),
    city: values.venueCity.trim(),
    country: values.venueCountry.trim(),
    latitude: numericOrUndefined(values.latitude),
    longitude: numericOrUndefined(values.longitude),
  };
}

function findOrCreateVenue(venues: Venue[], fields: ReturnType<typeof normalizeVenueFields>, now: string): Venue {
  const key = `${normalizeName(fields.name)}||${normalizeName(fields.city)}||${normalizeName(fields.country)}`;
  const index = venues.findIndex(
    (venue) => `${normalizeName(venue.name)}||${normalizeName(venue.city)}||${normalizeName(venue.country)}` === key,
  );
  if (index >= 0) {
    const existing = venues[index];
    if (fields.latitude !== undefined && fields.longitude !== undefined) {
      const updated = { ...existing, latitude: fields.latitude, longitude: fields.longitude };
      venues[index] = updated;
      return updated;
    }
    return existing;
  }
  const venue: Venue = {
    id: newId(),
    name: fields.name,
    city: fields.city,
    country: fields.country,
    ...(fields.latitude !== undefined && fields.longitude !== undefined
      ? { latitude: fields.latitude, longitude: fields.longitude }
      : {}),
    createdAt: now,
  };
  venues.push(venue);
  return venue;
}

function normalizeFormEvent(event: MatchEvent, fallbackId: string): MatchEvent {
  const base = {
    id: event.id || fallbackId,
    type: event.type,
    side: event.side,
    phase: event.phase,
    description: event.description.trim(),
  };
  if (event.phase === 'penalty_shootout') {
    return { ...base, order: event.order };
  }
  return {
    ...base,
    minute: event.minute,
    ...(event.stoppage !== undefined ? { stoppage: event.stoppage } : {}),
  };
}

export function pruneOrphanEntities(state: AppState): AppState {
  const teamIds = new Set<string>();
  const competitionIds = new Set<string>();
  const venueIds = new Set<string>();
  for (const match of state.matches) {
    teamIds.add(match.homeTeamId);
    teamIds.add(match.awayTeamId);
    if (match.supportedTeamId) teamIds.add(match.supportedTeamId);
    if (match.competitionId) competitionIds.add(match.competitionId);
    if (match.venueId) venueIds.add(match.venueId);
  }
  return {
    ...state,
    teams: state.teams.filter((team) => teamIds.has(team.id)),
    teamAliases: state.teamAliases.filter((alias) => teamIds.has(alias.teamId)),
    competitions: state.competitions.filter((competition) => competitionIds.has(competition.id)),
    venues: state.venues.filter((venue) => venueIds.has(venue.id)),
  };
}

export function formValuesFromMatch(state: AppState, match: Match): MatchFormValues {
  const competition = getCompetition(state, match.competitionId);
  const venue = getVenue(state, match.venueId);
  return {
    date: match.date,
    kickoffTime: match.kickoffTime || '',
    competitionName: competition?.name || '',
    season: match.season || '',
    round: match.round || '',
    homeTeamName: homeTeamDisplayName(state, match),
    awayTeamName: awayTeamDisplayName(state, match),
    homeScore: match.homeScore === undefined ? '' : String(match.homeScore),
    awayScore: match.awayScore === undefined ? '' : String(match.awayScore),
    homeHalfScore: match.homeHalfScore === undefined ? '' : String(match.homeHalfScore),
    awayHalfScore: match.awayHalfScore === undefined ? '' : String(match.awayHalfScore),
    wentExtraTime: match.wentExtraTime,
    wentPenalties: match.wentPenalties,
    homePenaltyScore: match.homePenaltyScore === undefined ? '' : String(match.homePenaltyScore),
    awayPenaltyScore: match.awayPenaltyScore === undefined ? '' : String(match.awayPenaltyScore),
    supportedSide:
      match.supportedTeamId === match.homeTeamId
        ? 'home'
        : match.supportedTeamId === match.awayTeamId
          ? 'away'
          : '',
    venueName: venue?.name || '',
    venueCity: venue?.city || '',
    venueCountry: venue?.country || '',
    latitude: venue?.latitude === undefined ? '' : String(venue.latitude),
    longitude: venue?.longitude === undefined ? '' : String(venue.longitude),
    isNeutralVenue: match.isNeutralVenue,
    seatArea: match.seatArea || '',
    ticketPrice: centsToInput(match.ticketPriceCents, match.currency),
    currency: match.currency,
    weather: match.weather || '',
    companions: match.companions || '',
    personalRating: match.personalRating === undefined ? '' : String(match.personalRating),
    mood: match.mood || '',
    notes: match.notes || '',
    events: match.events.map((event) => ({ ...event })),
    photos: match.photos.map((photo) => ({ ...photo })),
  };
}

/**
 * 把表单值转为正式比赛记录，同时解析或创建球队、赛事、球场，
 * 并清理不再被任何比赛引用的实体。
 */
export function saveMatchFromForm(
  state: AppState,
  values: MatchFormValues,
  existing?: Match,
): { state: AppState; matchId: string } {
  const errors = validateMatchForm(values, state);
  if (Object.keys(errors).length > 0) {
    throw new Error('表单校验未通过');
  }
  const now = nowIso();
  const teams = [...state.teams];
  const competitions = [...state.competitions];
  const venues = [...state.venues];

  const homeInput = values.homeTeamName.trim();
  const awayInput = values.awayTeamName.trim();
  const existingHomeSnapshot = existing
    ? (existing.homeTeamName?.trim() || getTeam(state, existing.homeTeamId)?.name)
    : undefined;
  const existingAwaySnapshot = existing
    ? (existing.awayTeamName?.trim() || getTeam(state, existing.awayTeamId)?.name)
    : undefined;
  const keptHomeId =
    existing && existingHomeSnapshot && normalizeName(existingHomeSnapshot) === normalizeName(homeInput)
      ? existing.homeTeamId
      : undefined;
  const keptAwayId =
    existing && existingAwaySnapshot && normalizeName(existingAwaySnapshot) === normalizeName(awayInput)
      ? existing.awayTeamId
      : undefined;
  const homeTeam =
    (keptHomeId ? teams.find((team) => team.id === keptHomeId) : undefined) ||
    findOrCreateTeam(teams, state.teamAliases, homeInput, now);
  const awayTeam =
    (keptAwayId ? teams.find((team) => team.id === keptAwayId) : undefined) ||
    findOrCreateTeam(teams, state.teamAliases, awayInput, now);
  const competition = optional(values.competitionName)
    ? findOrCreateCompetition(competitions, values.competitionName.trim(), now)
    : undefined;
  const venueFields = normalizeVenueFields(values);
  const hasVenueInfo = Boolean(
    venueFields.name ||
      venueFields.city ||
      venueFields.country ||
      venueFields.latitude !== undefined ||
      venueFields.longitude !== undefined,
  );
  const venue = hasVenueInfo ? findOrCreateVenue(venues, venueFields, now) : undefined;
  const supportedTeamId =
    values.supportedSide === 'home'
      ? homeTeam.id
      : values.supportedSide === 'away'
        ? awayTeam.id
        : undefined;

  const events = sortEvents(
    values.events.map((event, index) => normalizeFormEvent(event, newId() || `event-${index}`)),
  );
  const photos = values.photos.map((photo) => ({ ...photo }));
  const currency = values.currency.trim().toUpperCase();
  const price = values.ticketPrice.trim() ? parseMoneyToCents(values.ticketPrice, currency) : null;
  const nextMatch: Match = {
    id: existing?.id || newId(),
    date: values.date.trim(),
    ...(optional(values.kickoffTime) ? { kickoffTime: optional(values.kickoffTime) } : {}),
    ...(competition ? { competitionId: competition.id } : {}),
    ...(optional(values.season) ? { season: optional(values.season) } : {}),
    ...(optional(values.round) ? { round: optional(values.round) } : {}),
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeTeamName: homeInput,
    awayTeamName: awayInput,
    ...(optionalInt(values.homeScore) !== undefined ? { homeScore: optionalInt(values.homeScore) } : {}),
    ...(optionalInt(values.awayScore) !== undefined ? { awayScore: optionalInt(values.awayScore) } : {}),
    ...(optionalInt(values.homeHalfScore) !== undefined
      ? { homeHalfScore: optionalInt(values.homeHalfScore) }
      : {}),
    ...(optionalInt(values.awayHalfScore) !== undefined
      ? { awayHalfScore: optionalInt(values.awayHalfScore) }
      : {}),
    wentExtraTime: values.wentExtraTime,
    wentPenalties: values.wentPenalties,
    ...(optionalInt(values.homePenaltyScore) !== undefined
      ? { homePenaltyScore: optionalInt(values.homePenaltyScore) }
      : {}),
    ...(optionalInt(values.awayPenaltyScore) !== undefined
      ? { awayPenaltyScore: optionalInt(values.awayPenaltyScore) }
      : {}),
    ...(supportedTeamId ? { supportedTeamId } : {}),
    isAttended: true,
    ...(venue ? { venueId: venue.id } : {}),
    isNeutralVenue: values.isNeutralVenue,
    ...(optional(values.seatArea) ? { seatArea: optional(values.seatArea) } : {}),
    ...(price !== null && !Number.isNaN(price) ? { ticketPriceCents: price } : {}),
    currency,
    ...(optional(values.weather) ? { weather: optional(values.weather) } : {}),
    ...(optional(values.companions) ? { companions: optional(values.companions) } : {}),
    ...(optionalInt(values.personalRating) !== undefined
      ? { personalRating: optionalInt(values.personalRating) }
      : {}),
    ...(optional(values.mood) ? { mood: optional(values.mood) } : {}),
    ...(optional(values.notes) ? { notes: optional(values.notes) } : {}),
    events,
    photos,
    sourceType: 'manual',
    verificationStatus: 'confirmed',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const matches = existing
    ? state.matches.map((match) => (match.id === existing.id ? nextMatch : match))
    : [...state.matches, nextMatch];

  const nextState = pruneOrphanEntities({
    ...state,
    teams,
    competitions,
    venues,
    matches,
  });
  return { state: nextState, matchId: nextMatch.id };
}

export function removeMatch(state: AppState, matchId: string): AppState {
  return pruneOrphanEntities({
    ...state,
    matches: state.matches.filter((match) => match.id !== matchId),
  });
}
