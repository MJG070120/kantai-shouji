import type { AppState, MatchEvent, MatchFormValues } from '../types';
import {
  EVENT_PHASES,
  EVENT_SIDES,
  EVENT_TYPES,
  PHASE_LABELS,
} from './constants';
import {
  currencyFractionDigits,
  isValidDateString,
  isValidTimeString,
  normalizeName,
  parseMoneyToCents,
  todayLocalISO,
} from './utils';
import { resolveExistingTeam } from './teams';

export type FormErrors = Partial<Record<keyof MatchFormValues, string>>;

function parseOptionalInt(value: string): number | undefined | null {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

export function emptyFormValues(currency = 'CNY'): MatchFormValues {
  return {
    date: todayLocalISO(),
    kickoffTime: '',
    competitionName: '',
    season: '',
    round: '',
    homeTeamName: '',
    awayTeamName: '',
    homeScore: '',
    awayScore: '',
    homeHalfScore: '',
    awayHalfScore: '',
    wentExtraTime: false,
    wentPenalties: false,
    homePenaltyScore: '',
    awayPenaltyScore: '',
    supportedSide: '',
    venueName: '',
    venueCity: '',
    venueCountry: '',
    latitude: '',
    longitude: '',
    isNeutralVenue: false,
    seatArea: '',
    ticketPrice: '',
    currency,
    weather: '',
    companions: '',
    personalRating: '',
    mood: '',
    notes: '',
    events: [],
    photos: [],
  };
}

export function validateEvent(event: MatchEvent): string | null {
  if (!EVENT_TYPES.includes(event.type)) return '事件类型无效';
  if (!EVENT_PHASES.includes(event.phase)) return '事件阶段无效';
  if (!EVENT_SIDES.includes(event.side)) return '事件归属无效';
  if (event.description.length > 300) return '事件描述不能超过 300 字';
  if (event.phase === 'penalty_shootout') {
    if (!Number.isInteger(event.order) || (event.order as number) < 1 || (event.order as number) > 30) {
      return '点球大战需要填写 1–30 的踢球序号';
    }
  } else {
    if (!Number.isInteger(event.minute)) return `${PHASE_LABELS[event.phase]}事件需要填写比赛分钟`;
    if (event.phase === 'regular') {
      if ((event.minute as number) < 1 || (event.minute as number) > 90) {
        return '常规时间事件的分钟应为 1–90';
      }
    } else {
      if ((event.minute as number) < 91 || (event.minute as number) > 120) {
        return '加时赛事件的分钟应为 91–120';
      }
    }
    if (
      event.stoppage !== undefined &&
      (!Number.isInteger(event.stoppage) || event.stoppage < 0 || event.stoppage > 30)
    ) {
      return '补时分钟应为 0–30';
    }
  }
  return null;
}

export function validateMatchForm(values: MatchFormValues, state?: AppState): FormErrors {
  const errors: FormErrors = {};

  if (!values.date.trim()) errors.date = '请选择比赛日期';
  else if (!isValidDateString(values.date)) errors.date = '日期格式应为 YYYY-MM-DD';
  if (values.kickoffTime.trim() && !isValidTimeString(values.kickoffTime)) {
    errors.kickoffTime = '开球时间格式应为 HH:mm';
  }
  if (values.competitionName.trim().length > 100) errors.competitionName = '赛事名称不能超过 100 字';
  if (values.season.trim().length > 60) errors.season = '赛季不能超过 60 字';
  if (values.round.trim().length > 60) errors.round = '轮次不能超过 60 字';

  if (!values.homeTeamName.trim()) errors.homeTeamName = '请填写主队';
  if (!values.awayTeamName.trim()) errors.awayTeamName = '请填写客队';
  if (values.homeTeamName.trim().length > 100) errors.homeTeamName = '球队名称不能超过 100 字';
  if (values.awayTeamName.trim().length > 100) errors.awayTeamName = '球队名称不能超过 100 字';
  if (
    values.homeTeamName.trim() &&
    values.awayTeamName.trim() &&
    normalizeName(values.homeTeamName) === normalizeName(values.awayTeamName)
  ) {
    errors.awayTeamName = '主队和客队不能是同一支球队';
  }
  if (state && values.homeTeamName.trim() && values.awayTeamName.trim() && !errors.awayTeamName) {
    const home = resolveExistingTeam(state, values.homeTeamName);
    const away = resolveExistingTeam(state, values.awayTeamName);
    if (home && away && home.team.id === away.team.id) {
      errors.awayTeamName = `主队和客队属于同一支球队「${home.team.name}」，不能互相对阵`;
    }
  }

  const homeFull = parseOptionalInt(values.homeScore);
  const awayFull = parseOptionalInt(values.awayScore);
  const homeHalf = parseOptionalInt(values.homeHalfScore);
  const awayHalf = parseOptionalInt(values.awayHalfScore);
  const homePenalty = parseOptionalInt(values.homePenaltyScore);
  const awayPenalty = parseOptionalInt(values.awayPenaltyScore);

  if (homeFull === null) errors.homeScore = '请输入非负整数';
  if (awayFull === null) errors.awayScore = '请输入非负整数';
  if (homeHalf === null) errors.homeHalfScore = '请输入非负整数';
  if (awayHalf === null) errors.awayHalfScore = '请输入非负整数';
  if (homePenalty === null) errors.homePenaltyScore = '请输入非负整数';
  if (awayPenalty === null) errors.awayPenaltyScore = '请输入非负整数';

  const fullProvided = values.homeScore.trim() !== '' || values.awayScore.trim() !== '';
  if (fullProvided && (values.homeScore.trim() === '' || values.awayScore.trim() === '')) {
    if (!errors.homeScore) errors.homeScore = '请同时填写双方全场比分';
    if (!errors.awayScore) errors.awayScore = '请同时填写双方全场比分';
  }
  const halfProvided = values.homeHalfScore.trim() !== '' || values.awayHalfScore.trim() !== '';
  if (halfProvided && (values.homeHalfScore.trim() === '' || values.awayHalfScore.trim() === '')) {
    if (!errors.homeHalfScore) errors.homeHalfScore = '请同时填写双方半场比分';
    if (!errors.awayHalfScore) errors.awayHalfScore = '请同时填写双方半场比分';
  }
  if (
    halfProvided &&
    fullProvided &&
    homeFull !== null &&
    awayFull !== null &&
    homeFull !== undefined &&
    awayFull !== undefined &&
    homeHalf !== null &&
    awayHalf !== null &&
    homeHalf !== undefined &&
    awayHalf !== undefined
  ) {
    if (homeHalf > homeFull) errors.homeHalfScore = '半场比分不能大于主队全场比分';
    if (awayHalf > awayFull) errors.awayHalfScore = '半场比分不能大于客队全场比分';
  }
  if (halfProvided && !fullProvided) {
    errors.homeHalfScore = errors.homeHalfScore || '填写半场比分前请先填写全场比分';
  }

  if (values.wentPenalties && !values.wentExtraTime) {
    errors.wentPenalties = '点球大战只会出现在加时赛之后，请同时标记加时';
  }
  const penaltyProvided =
    values.homePenaltyScore.trim() !== '' || values.awayPenaltyScore.trim() !== '';
  if (penaltyProvided && !values.wentPenalties) {
    errors.homePenaltyScore = '只有开启点球大战后才能填写点球比分';
  }
  if (
    values.wentPenalties &&
    (values.homePenaltyScore.trim() === '') !== (values.awayPenaltyScore.trim() === '')
  ) {
    if (!errors.homePenaltyScore) errors.homePenaltyScore = '请同时填写双方点球大战比分';
    if (!errors.awayPenaltyScore) errors.awayPenaltyScore = '请同时填写双方点球大战比分';
  }

  const hasVenueInfo = Boolean(
    values.venueName.trim() ||
      values.venueCity.trim() ||
      values.venueCountry.trim() ||
      values.latitude.trim() ||
      values.longitude.trim(),
  );
  if (hasVenueInfo) {
    if (values.venueName.trim().length > 100) errors.venueName = '球场名称不能超过 100 字';
    if (values.venueCity.trim().length > 80) errors.venueCity = '城市不能超过 80 字';
    if (values.venueCountry.trim().length > 80) errors.venueCountry = '国家/地区不能超过 80 字';
    const latText = values.latitude.trim();
    const lngText = values.longitude.trim();
    if ((latText && !lngText) || (!latText && lngText)) {
      errors.latitude = '请同时填写纬度和经度，或都留空';
      errors.longitude = '请同时填写纬度和经度，或都留空';
    } else if (latText && lngText) {
      const lat = Number(latText);
      const lng = Number(lngText);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.latitude = '纬度应在 -90 到 90 之间';
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) errors.longitude = '经度应在 -180 到 180 之间';
    }
  }

  if (values.seatArea.trim().length > 80) errors.seatArea = '座位区域不能超过 80 字';
  if (values.ticketPrice.trim()) {
    const cents = parseMoneyToCents(values.ticketPrice, values.currency || 'CNY');
    if (cents === null || Number.isNaN(cents)) {
      errors.ticketPrice = '请输入正确的票价金额';
    } else if (cents < 0 || cents > 100_000_000_000) {
      errors.ticketPrice = '票价金额超出范围';
    }
  }
  if (!/^[A-Za-z]{3}$/.test(values.currency.trim())) errors.currency = '请选择货币';
  if (values.weather.trim().length > 80) errors.weather = '天气不能超过 80 字';
  if (values.companions.trim().length > 120) errors.companions = '观赛伙伴不能超过 120 字';
  if (values.personalRating.trim()) {
    const rating = parseOptionalInt(values.personalRating);
    if (rating === null || rating === undefined || rating < 1 || rating > 5) {
      errors.personalRating = '评分应为 1–5 星';
    }
  }
  if (values.mood.trim().length > 40) errors.mood = '心情不能超过 40 字';
  if (values.notes.trim().length > 10_000) errors.notes = '备注不能超过 10000 字';

  const eventErrorMessages: string[] = [];
  values.events.forEach((event, index) => {
    const message = validateEvent(event);
    if (message) eventErrorMessages.push(`第 ${index + 1} 条事件：${message}`);
  });
  if (eventErrorMessages.length > 0) errors.events = eventErrorMessages.slice(0, 3).join('；');

  return errors;
}

export function moneyInputPlaceholder(currency: string): string {
  return currencyFractionDigits(currency) === 0 ? '例如 5000' : '例如 120.00';
}
