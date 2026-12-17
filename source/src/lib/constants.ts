import type { EventPhase, EventSide, EventType, MatchResult, AttendanceType } from '../types';

export const APP_NAME = '看台手记';
export const APP_SUBTITLE = '每一场到场，都值得记下来';
export const DATA_VERSION = 1 as const;

export const CURRENCY_OPTIONS = [
  { code: 'CNY', label: '人民币 CNY' },
  { code: 'HKD', label: '港币 HKD' },
  { code: 'USD', label: '美元 USD' },
  { code: 'EUR', label: '欧元 EUR' },
  { code: 'GBP', label: '英镑 GBP' },
  { code: 'JPY', label: '日元 JPY' },
  { code: 'KRW', label: '韩元 KRW' },
  { code: 'SGD', label: '新加坡元 SGD' },
  { code: 'AUD', label: '澳元 AUD' },
];

export const PHASE_LABELS: Record<EventPhase, string> = {
  regular: '常规时间',
  extra_time: '加时赛',
  penalty_shootout: '点球大战',
};

export const PHASE_ORDER: Record<EventPhase, number> = {
  regular: 0,
  extra_time: 1,
  penalty_shootout: 2,
};

export const SIDE_LABELS: Record<EventSide, string> = {
  home: '主队',
  away: '客队',
};

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  goal: '进球',
  own_goal: '乌龙球',
  penalty_goal: '点球进球',
  penalty_missed: '点球未进',
  yellow: '黄牌',
  second_yellow: '两黄变红',
  red: '红牌',
  substitution: '换人',
  other: '其他',
};

export const EVENT_TYPES: EventType[] = [
  'goal',
  'own_goal',
  'penalty_goal',
  'penalty_missed',
  'yellow',
  'second_yellow',
  'red',
  'substitution',
  'other',
];

export const EVENT_SIDES: EventSide[] = ['home', 'away'];
export const EVENT_PHASES: EventPhase[] = ['regular', 'extra_time', 'penalty_shootout'];

export const RESULT_LABELS: Record<MatchResult, string> = {
  win: '胜',
  draw: '平',
  loss: '负',
};

export const ATTENDANCE_LABELS: Record<AttendanceType, string> = {
  home: '主场',
  away: '客场',
  neutral: '中立',
};

export const MOOD_SUGGESTIONS = ['激动', '开心', '平静', '紧张', '遗憾', '难忘'];

export const PHOTO_ACCEPT = 'image/*';
export const PHOTO_MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const PHOTO_MAX_DIMENSION = 2000;
export const PHOTO_JPEG_QUALITY = 0.86;
export const CREST_MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const CREST_MAX_DIMENSION = 512;
export const CREST_WEBP_QUALITY = 0.92;
