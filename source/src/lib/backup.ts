import type {
  AppSettings,
  AppState,
  BackupBundle,
  Competition,
  EventPhase,
  EventSide,
  EventType,
  Match,
  MatchEvent,
  PhotoMeta,
  Team,
  TeamAlias,
  Venue,
} from '../types';
import {
  ATTENDANCE_LABELS,
  DATA_VERSION,
  EVENT_PHASES,
  EVENT_SIDES,
  EVENT_TYPES,
  EVENT_TYPE_LABELS,
  RESULT_LABELS,
} from './constants';
import { DEFAULT_SETTINGS } from './defaults';
import {
  attendanceType,
  getCompetition,
  getVenue,
  matchResult,
  scoreComplete,
  sortEvents,
  sortMatchesDescending,
} from './domain';
import { pruneOrphanEntities } from './matchForm';
import { blobToDataUrl, dataUrlToBlob } from './photos';
import { getCrestBlob, getPhotoBlob } from './db';
import {
  centsToInput,
  formatEventMinute,
  isValidDateString,
  isValidTimeString,
  newId,
  normalizeName,
  nowIso,
} from './utils';
import { validateEvent } from './validation';
import {
  awayTeamDisplayName,
  backfillTeamNameSnapshots,
  collectCrestIds,
  homeTeamDisplayName,
  supportedTeamDisplayName,
} from './teams';

const MAX_IMPORT_ERRORS = 40;

export interface BackupCounts {
  matches: number;
  teams: number;
  competitions: number;
  venues: number;
  photos: number;
  photoFiles: number;
  crestFiles: number;
}

export interface BackupValidationResult {
  bundle: BackupBundle | null;
  errors: string[];
  warnings: string[];
  counts: BackupCounts | null;
}

export interface MergeOutcome {
  state: AppState;
  addedMatches: number;
  skippedMatches: number;
  warnings: string[];
  /** 合并时为导入队徽生成的（或重映射后的）图片数据，需要写入本地 blob 存储。 */
  crestFiles: { id: string; dataUrl: string }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoLike(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function readOptionalString(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    errors.push(`${path}.${key}：应为字符串`);
    return undefined;
  }
  return value;
}

function readOptionalInt(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): number | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    errors.push(`${path}.${key}：应为整数`);
    return undefined;
  }
  return value;
}

function readOptionalNumber(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): number | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push(`${path}.${key}：应为数字`);
    return undefined;
  }
  return value;
}

function readBoolean(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  fallback: boolean,
): boolean {
  const value = record[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') {
    errors.push(`${path}.${key}：应为布尔值`);
    return fallback;
  }
  return value;
}

function validateSettings(raw: unknown, errors: string[]): AppSettings {
  if (!isRecord(raw)) {
    errors.push('data.settings：应为对象');
    return { ...DEFAULT_SETTINGS };
  }
  const view = raw.defaultView;
  if (view !== 'cards' && view !== 'table') errors.push('data.settings.defaultView：应为 cards 或 table');
  const currency = raw.defaultCurrency;
  if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency)) {
    errors.push('data.settings.defaultCurrency：应为 3 位货币代码');
  }
  const reminderDays = raw.backupReminderDays;
  if (
    typeof reminderDays !== 'number' ||
    !Number.isInteger(reminderDays) ||
    reminderDays < 1 ||
    reminderDays > 365
  ) {
    errors.push('data.settings.backupReminderDays：应为 1–365 的整数');
  }
  const lastBackupAt = readOptionalString(raw, 'lastBackupAt', 'data.settings', errors);
  if (lastBackupAt !== undefined && !isIsoLike(lastBackupAt)) {
    errors.push('data.settings.lastBackupAt：应为可解析的日期时间');
  }
  return {
    defaultView: view === 'table' ? 'table' : 'cards',
    defaultCurrency: typeof currency === 'string' ? currency.toUpperCase() : 'CNY',
    backupReminderDays:
      typeof reminderDays === 'number' && Number.isInteger(reminderDays) && reminderDays >= 1 && reminderDays <= 365
        ? reminderDays
        : 30,
    ...(lastBackupAt && isIsoLike(lastBackupAt) ? { lastBackupAt } : {}),
  };
}

export function validateBackupObject(raw: unknown): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const pushError = (message: string) => {
    if (errors.length < MAX_IMPORT_ERRORS) errors.push(message);
  };

  if (!isRecord(raw)) {
    return { bundle: null, errors: ['文件内容不是 JSON 对象'], warnings, counts: null };
  }
  if (raw.app !== 'kantai-notes') pushError('app：不是“看台手记”导出的备份文件');
  if (raw.version !== DATA_VERSION) pushError(`version：仅支持版本 ${DATA_VERSION} 的备份`);
  if (!isIsoLike(raw.exportedAt)) pushError('exportedAt：缺少有效的导出时间');
  const data = raw.data;
  if (!isRecord(data)) {
    pushError('data：缺少备份数据对象');
    return { bundle: null, errors, warnings, counts: null };
  }
  if (!Array.isArray(data.teams)) pushError('data.teams：应为数组');
  if (!Array.isArray(data.competitions)) pushError('data.competitions：应为数组');
  if (!Array.isArray(data.venues)) pushError('data.venues：应为数组');
  if (!Array.isArray(data.matches)) pushError('data.matches：应为数组');
  if (data.teamAliases !== undefined && !Array.isArray(data.teamAliases)) {
    pushError('data.teamAliases：应为数组');
  }
  if (!Array.isArray(raw.photoFiles)) pushError('photoFiles：应为数组');
  if (raw.crestFiles !== undefined && !Array.isArray(raw.crestFiles)) {
    pushError('crestFiles：应为数组');
  }
  if (errors.length > 0) {
    return { bundle: null, errors, warnings, counts: null };
  }

  const settings = validateSettings(data.settings, errors);

  const teams: Team[] = [];
  const teamIds = new Set<string>();
  for (const [index, item] of (data.teams as unknown[]).entries()) {
    const path = `data.teams[${index}]`;
    if (!isRecord(item)) {
      pushError(`${path}：应为对象`);
      continue;
    }
    if (!isNonEmptyString(item.id)) pushError(`${path}.id：应为非空字符串`);
    if (!isNonEmptyString(item.name)) pushError(`${path}.name：应为非空字符串`);
    if (!isIsoLike(item.createdAt)) pushError(`${path}.createdAt：应为日期时间`);
    const crestIdRaw = readOptionalString(item, 'crestId', path, errors);
    const crestId = crestIdRaw?.trim();
    if (crestIdRaw !== undefined && !crestId) pushError(`${path}.crestId：应为非空字符串`);
    if (isNonEmptyString(item.id)) {
      if (teamIds.has(item.id)) pushError(`${path}.id：球队 ID 重复`);
      teamIds.add(item.id);
    }
    if (isNonEmptyString(item.id) && isNonEmptyString(item.name) && isIsoLike(item.createdAt)) {
      teams.push({
        id: item.id,
        name: item.name,
        ...(crestId ? { crestId } : {}),
        createdAt: item.createdAt,
      });
    }
  }

  const teamAliases: TeamAlias[] = [];
  const teamAliasIds = new Set<string>();
  const teamAliasKeys = new Set<string>();
  const canonicalTeamNameKeys = new Set(teams.map((team) => normalizeName(team.name)));
  if (Array.isArray(data.teamAliases)) {
    for (const [index, item] of (data.teamAliases as unknown[]).entries()) {
      const path = `data.teamAliases[${index}]`;
      if (!isRecord(item)) {
        pushError(`${path}：应为对象`);
        continue;
      }
      if (!isNonEmptyString(item.id)) pushError(`${path}.id：应为非空字符串`);
      if (!isNonEmptyString(item.teamId) || !teamIds.has(item.teamId)) {
        pushError(`${path}.teamId：球队不存在`);
      }
      if (!isNonEmptyString(item.alias) || item.alias.length > 100) {
        pushError(`${path}.alias：应为 1–100 字的曾用名`);
      }
      if (!isIsoLike(item.createdAt)) pushError(`${path}.createdAt：应为日期时间`);
      const crestIdRaw = readOptionalString(item, 'crestId', path, errors);
      const crestId = crestIdRaw?.trim();
      if (crestIdRaw !== undefined && !crestId) pushError(`${path}.crestId：应为非空字符串`);
      if (isNonEmptyString(item.id)) {
        if (teamAliasIds.has(item.id)) pushError(`${path}.id：曾用名 ID 重复`);
        teamAliasIds.add(item.id);
      }
      if (isNonEmptyString(item.alias)) {
        const key = normalizeName(item.alias);
        if (!key) pushError(`${path}.alias：曾用名不能为空`);
        else if (canonicalTeamNameKeys.has(key)) {
          pushError(`${path}.alias：曾用名不能与任何球队的当前名称相同`);
        } else if (teamAliasKeys.has(key)) {
          pushError(`${path}.alias：曾用名重复`);
        } else {
          teamAliasKeys.add(key);
        }
      }
      if (
        isNonEmptyString(item.id) &&
        isNonEmptyString(item.teamId) &&
        teamIds.has(item.teamId) &&
        isNonEmptyString(item.alias) &&
        item.alias.length <= 100 &&
        isIsoLike(item.createdAt)
      ) {
        teamAliases.push({
          id: item.id,
          teamId: item.teamId,
          alias: item.alias.trim(),
          ...(crestId ? { crestId } : {}),
          createdAt: item.createdAt,
        });
      }
    }
  }

  const competitions: Competition[] = [];
  const competitionIds = new Set<string>();
  for (const [index, item] of (data.competitions as unknown[]).entries()) {
    const path = `data.competitions[${index}]`;
    if (!isRecord(item)) {
      pushError(`${path}：应为对象`);
      continue;
    }
    if (!isNonEmptyString(item.id)) pushError(`${path}.id：应为非空字符串`);
    if (!isNonEmptyString(item.name)) pushError(`${path}.name：应为非空字符串`);
    if (!isIsoLike(item.createdAt)) pushError(`${path}.createdAt：应为日期时间`);
    if (isNonEmptyString(item.id)) {
      if (competitionIds.has(item.id)) pushError(`${path}.id：赛事 ID 重复`);
      competitionIds.add(item.id);
    }
    if (isNonEmptyString(item.id) && isNonEmptyString(item.name) && isIsoLike(item.createdAt)) {
      competitions.push({ id: item.id, name: item.name, createdAt: item.createdAt });
    }
  }

  const venues: Venue[] = [];
  const venueIds = new Set<string>();
  for (const [index, item] of (data.venues as unknown[]).entries()) {
    const path = `data.venues[${index}]`;
    if (!isRecord(item)) {
      pushError(`${path}：应为对象`);
      continue;
    }
    if (!isNonEmptyString(item.id)) pushError(`${path}.id：应为非空字符串`);
    if (typeof item.name !== 'string') pushError(`${path}.name：应为字符串（可为空）`);
    if (typeof item.city !== 'string') pushError(`${path}.city：应为字符串（可为空）`);
    if (typeof item.country !== 'string') pushError(`${path}.country：应为字符串（可为空）`);
    if (!isIsoLike(item.createdAt)) pushError(`${path}.createdAt：应为日期时间`);
    const latitude = readOptionalNumber(item, 'latitude', path, errors);
    const longitude = readOptionalNumber(item, 'longitude', path, errors);
    if ((latitude === undefined) !== (longitude === undefined)) {
      pushError(`${path}：纬度和经度应同时存在或同时为空`);
    }
    if (latitude !== undefined && (latitude < -90 || latitude > 90)) pushError(`${path}.latitude：超出范围`);
    if (longitude !== undefined && (longitude < -180 || longitude > 180)) pushError(`${path}.longitude：超出范围`);
    if (isNonEmptyString(item.id)) {
      if (venueIds.has(item.id)) pushError(`${path}.id：球场 ID 重复`);
      venueIds.add(item.id);
    }
    if (
      isNonEmptyString(item.id) &&
      typeof item.name === 'string' &&
      typeof item.city === 'string' &&
      typeof item.country === 'string' &&
      isIsoLike(item.createdAt)
    ) {
      venues.push({
        id: item.id,
        name: item.name,
        city: item.city,
        country: item.country,
        ...(latitude !== undefined && longitude !== undefined ? { latitude, longitude } : {}),
        createdAt: item.createdAt,
      });
    }
  }

  const photoFiles = new Map<string, string>();
  for (const [index, item] of (raw.photoFiles as unknown[]).entries()) {
    const path = `photoFiles[${index}]`;
    if (!isRecord(item) || !isNonEmptyString(item.id) || typeof item.dataUrl !== 'string') {
      pushError(`${path}：应包含 id 和 dataUrl`);
      continue;
    }
    if (photoFiles.has(item.id)) {
      pushError(`${path}.id：照片数据 ID 重复`);
      continue;
    }
    try {
      dataUrlToBlob(item.dataUrl);
    } catch (error) {
      pushError(`${path}.dataUrl：${error instanceof Error ? error.message : '图片数据损坏'}`);
      continue;
    }
    photoFiles.set(item.id, item.dataUrl);
  }

  const crestFiles = new Map<string, string>();
  if (Array.isArray(raw.crestFiles)) {
    for (const [index, item] of (raw.crestFiles as unknown[]).entries()) {
      const path = `crestFiles[${index}]`;
      if (!isRecord(item) || !isNonEmptyString(item.id) || typeof item.dataUrl !== 'string') {
        pushError(`${path}：应包含 id 和 dataUrl`);
        continue;
      }
      if (crestFiles.has(item.id)) {
        pushError(`${path}.id：队徽数据 ID 重复`);
        continue;
      }
      try {
        dataUrlToBlob(item.dataUrl);
      } catch (error) {
        pushError(`${path}.dataUrl：${error instanceof Error ? error.message : '图片数据损坏'}`);
        continue;
      }
      crestFiles.set(item.id, item.dataUrl);
    }
  }

  const referencedCrestIds = new Set<string>();
  for (const [index, team] of teams.entries()) {
    if (!team.crestId) continue;
    referencedCrestIds.add(team.crestId);
    if (!crestFiles.has(team.crestId)) {
      pushError(`data.teams[${index}].crestId：crestFiles 中缺少对应的队徽数据`);
    }
  }
  for (const [index, alias] of teamAliases.entries()) {
    if (!alias.crestId) continue;
    referencedCrestIds.add(alias.crestId);
    if (!crestFiles.has(alias.crestId)) {
      pushError(`data.teamAliases[${index}].crestId：crestFiles 中缺少对应的曾用队徽数据`);
    }
  }

  const matches: Match[] = [];
  const matchIds = new Set<string>();
  const allEventIds = new Set<string>();
  const allPhotoIds = new Set<string>();
  const referencedPhotoIds = new Set<string>();
  const now = nowIso();

  for (const [index, item] of (data.matches as unknown[]).entries()) {
    const path = `data.matches[${index}]`;
    if (!isRecord(item)) {
      pushError(`${path}：应为对象`);
      continue;
    }
    if (!isNonEmptyString(item.id)) pushError(`${path}.id：应为非空字符串`);
    const date = item.date;
    if (typeof date !== 'string' || !isValidDateString(date)) {
      pushError(`${path}.date：应为有效的 YYYY-MM-DD 日期`);
    }
    const kickoffTime = readOptionalString(item, 'kickoffTime', path, errors);
    if (kickoffTime && !isValidTimeString(kickoffTime)) {
      pushError(`${path}.kickoffTime：应为有效的 HH:mm 时间`);
    }
    if (!isNonEmptyString(item.homeTeamId) || !teamIds.has(item.homeTeamId)) {
      pushError(`${path}.homeTeamId：主队不存在`);
    }
    if (!isNonEmptyString(item.awayTeamId) || !teamIds.has(item.awayTeamId)) {
      pushError(`${path}.awayTeamId：客队不存在`);
    }
    if (item.homeTeamId === item.awayTeamId) pushError(`${path}：主队与客队不能相同`);
    const homeTeamNameRaw = readOptionalString(item, 'homeTeamName', path, errors);
    const awayTeamNameRaw = readOptionalString(item, 'awayTeamName', path, errors);
    if (homeTeamNameRaw !== undefined && homeTeamNameRaw.length > 100) {
      pushError(`${path}.homeTeamName：不能超过 100 个字`);
    }
    if (awayTeamNameRaw !== undefined && awayTeamNameRaw.length > 100) {
      pushError(`${path}.awayTeamName：不能超过 100 个字`);
    }
    const homeTeamName = homeTeamNameRaw?.trim() || undefined;
    const awayTeamName = awayTeamNameRaw?.trim() || undefined;
    const competitionId = readOptionalString(item, 'competitionId', path, errors);
    if (competitionId && !competitionIds.has(competitionId)) {
      pushError(`${path}.competitionId：赛事不存在`);
    }
    const venueId = readOptionalString(item, 'venueId', path, errors);
    if (venueId && !venueIds.has(venueId)) pushError(`${path}.venueId：球场不存在`);
    const supportedTeamId = readOptionalString(item, 'supportedTeamId', path, errors);
    if (supportedTeamId && supportedTeamId !== item.homeTeamId && supportedTeamId !== item.awayTeamId) {
      pushError(`${path}.supportedTeamId：支持球队必须是本场主队或客队`);
    }
    if (item.isAttended !== true) pushError(`${path}.isAttended：只支持现场观赛记录（必须为 true）`);
    if (item.verificationStatus !== undefined && item.verificationStatus !== 'confirmed') {
      pushError(`${path}.verificationStatus：只接受 confirmed 正式记录`);
    }
    if (item.sourceType !== undefined && item.sourceType !== 'manual') {
      pushError(`${path}.sourceType：本版本只接受 manual 记录`);
    }

    const homeScore = readOptionalInt(item, 'homeScore', path, errors);
    const awayScore = readOptionalInt(item, 'awayScore', path, errors);
    const homeHalfScore = readOptionalInt(item, 'homeHalfScore', path, errors);
    const awayHalfScore = readOptionalInt(item, 'awayHalfScore', path, errors);
    const homePenaltyScore = readOptionalInt(item, 'homePenaltyScore', path, errors);
    const awayPenaltyScore = readOptionalInt(item, 'awayPenaltyScore', path, errors);
    if ((homeScore !== undefined) !== (awayScore !== undefined)) {
      pushError(`${path}：全场比分的双方应同时填写`);
    }
    if ((homeHalfScore !== undefined) !== (awayHalfScore !== undefined)) {
      pushError(`${path}：半场比分的双方应同时填写`);
    }
    if (homeScore !== undefined && homeScore < 0) pushError(`${path}.homeScore：不能为负数`);
    if (awayScore !== undefined && awayScore < 0) pushError(`${path}.awayScore：不能为负数`);
    if (homeHalfScore !== undefined && homeHalfScore < 0) pushError(`${path}.homeHalfScore：不能为负数`);
    if (awayHalfScore !== undefined && awayHalfScore < 0) pushError(`${path}.awayHalfScore：不能为负数`);
    if (homeHalfScore !== undefined && homeScore === undefined) {
      pushError(`${path}：填写半场比分前必须有全场比分`);
    }
    if (
      homeScore !== undefined &&
      awayScore !== undefined &&
      homeHalfScore !== undefined &&
      awayHalfScore !== undefined
    ) {
      if (homeHalfScore > homeScore) pushError(`${path}.homeHalfScore：不能大于全场比分`);
      if (awayHalfScore > awayScore) pushError(`${path}.awayHalfScore：不能大于全场比分`);
    }
    const wentExtraTime = readBoolean(item, 'wentExtraTime', path, errors, false);
    const wentPenalties = readBoolean(item, 'wentPenalties', path, errors, false);
    if (wentPenalties && !wentExtraTime) pushError(`${path}：点球大战必须伴随加时赛`);
    if (
      !wentPenalties &&
      (homePenaltyScore !== undefined || awayPenaltyScore !== undefined)
    ) {
      pushError(`${path}：未开启点球大战时不应有点球比分`);
    }
    if ((homePenaltyScore !== undefined) !== (awayPenaltyScore !== undefined)) {
      pushError(`${path}：点球大战比分的双方应同时填写`);
    }
    const isNeutralVenue = readBoolean(item, 'isNeutralVenue', path, errors, false);
    const personalRating = readOptionalInt(item, 'personalRating', path, errors);
    if (personalRating !== undefined && (personalRating < 1 || personalRating > 5)) {
      pushError(`${path}.personalRating：应为 1–5`);
    }
    const ticketPriceCents = readOptionalInt(item, 'ticketPriceCents', path, errors);
    if (ticketPriceCents !== undefined && ticketPriceCents < 0) {
      pushError(`${path}.ticketPriceCents：不能为负数`);
    }
    const currency = readOptionalString(item, 'currency', path, errors) || 'CNY';
    if (!/^[A-Za-z]{3}$/.test(currency)) pushError(`${path}.currency：应为 3 位货币代码`);
    if (!isIsoLike(item.createdAt)) pushError(`${path}.createdAt：应为日期时间`);
    if (!isIsoLike(item.updatedAt)) pushError(`${path}.updatedAt：应为日期时间`);

    if (isNonEmptyString(item.id)) {
      if (matchIds.has(item.id)) pushError(`${path}.id：比赛 ID 重复`);
      matchIds.add(item.id);
    }

    const events: MatchEvent[] = [];
    if (!Array.isArray(item.events)) {
      pushError(`${path}.events：应为数组`);
    } else {
      for (const [eventIndex, rawEvent] of item.events.entries()) {
        const eventPath = `${path}.events[${eventIndex}]`;
        if (!isRecord(rawEvent)) {
          pushError(`${eventPath}：应为对象`);
          continue;
        }
        if (!isNonEmptyString(rawEvent.id)) pushError(`${eventPath}.id：应为非空字符串`);
        if (isNonEmptyString(rawEvent.id)) {
          if (allEventIds.has(rawEvent.id)) pushError(`${eventPath}.id：事件 ID 重复`);
          allEventIds.add(rawEvent.id);
        }
        if (!EVENT_TYPES.includes(rawEvent.type as EventType)) pushError(`${eventPath}.type：事件类型无效`);
        if (!EVENT_SIDES.includes(rawEvent.side as EventSide)) pushError(`${eventPath}.side：归属应为 home 或 away`);
        if (!EVENT_PHASES.includes(rawEvent.phase as EventPhase)) pushError(`${eventPath}.phase：事件阶段无效`);
        const minute = readOptionalInt(rawEvent, 'minute', eventPath, errors);
        const stoppage = readOptionalInt(rawEvent, 'stoppage', eventPath, errors);
        const order = readOptionalInt(rawEvent, 'order', eventPath, errors);
        const description = readOptionalString(rawEvent, 'description', eventPath, errors) || '';
        const event: MatchEvent = {
          id: isNonEmptyString(rawEvent.id) ? rawEvent.id : '',
          type: rawEvent.type as EventType,
          side: rawEvent.side as EventSide,
          phase: rawEvent.phase as EventPhase,
          ...(minute !== undefined ? { minute } : {}),
          ...(stoppage !== undefined ? { stoppage } : {}),
          ...(order !== undefined ? { order } : {}),
          description,
        };
        const eventError = validateEvent(event);
        if (eventError) pushError(`${eventPath}：${eventError}`);
        events.push(event);
      }
    }

    const photos: PhotoMeta[] = [];
    if (!Array.isArray(item.photos)) {
      pushError(`${path}.photos：应为数组`);
    } else {
      for (const [photoIndex, rawPhoto] of item.photos.entries()) {
        const photoPath = `${path}.photos[${photoIndex}]`;
        if (!isRecord(rawPhoto)) {
          pushError(`${photoPath}：应为对象`);
          continue;
        }
        if (!isNonEmptyString(rawPhoto.id)) pushError(`${photoPath}.id：应为非空字符串`);
        if (typeof rawPhoto.name !== 'string') pushError(`${photoPath}.name：应为字符串`);
        if (!isNonEmptyString(rawPhoto.type) || !rawPhoto.type.startsWith('image/')) {
          pushError(`${photoPath}.type：应为图片 MIME 类型`);
        }
        if (!isNonNegativeInt(rawPhoto.width) || rawPhoto.width < 1) pushError(`${photoPath}.width：应为正整数`);
        if (!isNonNegativeInt(rawPhoto.height) || rawPhoto.height < 1) pushError(`${photoPath}.height：应为正整数`);
        if (!isNonNegativeInt(rawPhoto.size)) pushError(`${photoPath}.size：应为非负整数`);
        if (!isIsoLike(rawPhoto.createdAt)) pushError(`${photoPath}.createdAt：应为日期时间`);
        if (isNonEmptyString(rawPhoto.id)) {
          if (allPhotoIds.has(rawPhoto.id)) pushError(`${photoPath}.id：照片 ID 重复`);
          allPhotoIds.add(rawPhoto.id);
          referencedPhotoIds.add(rawPhoto.id);
          if (!photoFiles.has(rawPhoto.id)) {
            pushError(`${photoPath}.id：photoFiles 中缺少对应的照片数据`);
          }
        }
        if (
          isNonEmptyString(rawPhoto.id) &&
          typeof rawPhoto.name === 'string' &&
          isNonEmptyString(rawPhoto.type) &&
          isNonNegativeInt(rawPhoto.width) &&
          isNonNegativeInt(rawPhoto.height) &&
          isNonNegativeInt(rawPhoto.size) &&
          isIsoLike(rawPhoto.createdAt)
        ) {
          photos.push({
            id: rawPhoto.id,
            name: rawPhoto.name,
            type: rawPhoto.type,
            width: rawPhoto.width,
            height: rawPhoto.height,
            size: rawPhoto.size,
            createdAt: rawPhoto.createdAt,
          });
        }
      }
    }

    if (
      isNonEmptyString(item.id) &&
      typeof date === 'string' &&
      isValidDateString(date) &&
      isNonEmptyString(item.homeTeamId) &&
      isNonEmptyString(item.awayTeamId) &&
      isIsoLike(item.createdAt) &&
      isIsoLike(item.updatedAt)
    ) {
      const season = readOptionalString(item, 'season', path, errors);
      const round = readOptionalString(item, 'round', path, errors);
      const seatArea = readOptionalString(item, 'seatArea', path, errors);
      const weather = readOptionalString(item, 'weather', path, errors);
      const companions = readOptionalString(item, 'companions', path, errors);
      const mood = readOptionalString(item, 'mood', path, errors);
      const notes = readOptionalString(item, 'notes', path, errors);
      matches.push({
        id: item.id,
        date,
        ...(kickoffTime ? { kickoffTime } : {}),
        ...(competitionId ? { competitionId } : {}),
        ...(season ? { season } : {}),
        ...(round ? { round } : {}),
        homeTeamId: item.homeTeamId,
        awayTeamId: item.awayTeamId,
        ...(homeTeamName ? { homeTeamName } : {}),
        ...(awayTeamName ? { awayTeamName } : {}),
        ...(homeScore !== undefined ? { homeScore } : {}),
        ...(awayScore !== undefined ? { awayScore } : {}),
        ...(homeHalfScore !== undefined ? { homeHalfScore } : {}),
        ...(awayHalfScore !== undefined ? { awayHalfScore } : {}),
        wentExtraTime,
        wentPenalties,
        ...(homePenaltyScore !== undefined ? { homePenaltyScore } : {}),
        ...(awayPenaltyScore !== undefined ? { awayPenaltyScore } : {}),
        ...(supportedTeamId ? { supportedTeamId } : {}),
        isAttended: true,
        ...(venueId ? { venueId } : {}),
        isNeutralVenue,
        ...(seatArea ? { seatArea } : {}),
        ...(ticketPriceCents !== undefined ? { ticketPriceCents } : {}),
        currency: currency.toUpperCase(),
        ...(weather ? { weather } : {}),
        ...(companions ? { companions } : {}),
        ...(personalRating !== undefined ? { personalRating } : {}),
        ...(mood ? { mood } : {}),
        ...(notes ? { notes } : {}),
        events,
        photos,
        sourceType: 'manual',
        verificationStatus: 'confirmed',
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      });
    }
  }

  for (const [index, alias] of teamAliases.entries()) {
    const key = normalizeName(alias.alias);
    if (!key) continue;
    const conflict = matches.some(
      (match) =>
        (match.homeTeamId !== alias.teamId &&
          match.homeTeamName &&
          normalizeName(match.homeTeamName) === key) ||
        (match.awayTeamId !== alias.teamId &&
          match.awayTeamName &&
          normalizeName(match.awayTeamName) === key),
    );
    if (conflict) {
      pushError(
        `data.teamAliases[${index}].alias：这个曾用名同时出现在另一支球队的比赛历史队名中，请使用合并球队功能或修正数据`,
      );
    }
  }

  for (const photoId of photoFiles.keys()) {
    if (!referencedPhotoIds.has(photoId)) warnings.push(`photoFiles 中有未被使用的照片数据：${photoId}`);
  }
  for (const crestId of crestFiles.keys()) {
    if (!referencedCrestIds.has(crestId)) warnings.push(`crestFiles 中有未被使用的队徽数据：${crestId}`);
  }

  if (errors.length > 0) {
    return { bundle: null, errors, warnings, counts: null };
  }

  const bundle: BackupBundle = {
    app: 'kantai-notes',
    version: DATA_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : now,
    data: {
      teams,
      teamAliases,
      competitions,
      venues,
      matches,
      settings,
    },
    photoFiles: Array.from(photoFiles.entries()).map(([id, dataUrl]) => ({ id, dataUrl })),
    crestFiles: Array.from(crestFiles.entries()).map(([id, dataUrl]) => ({ id, dataUrl })),
  };

  return {
    bundle,
    errors: [],
    warnings,
    counts: {
      matches: matches.length,
      teams: teams.length,
      competitions: competitions.length,
      venues: venues.length,
      photos: matches.reduce((sum, match) => sum + match.photos.length, 0),
      photoFiles: photoFiles.size,
      crestFiles: crestFiles.size,
    },
  };
}

export function parseBackupText(text: string): BackupValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return {
      bundle: null,
      errors: [`JSON 解析失败：${error instanceof Error ? error.message : '格式错误'}`],
      warnings: [],
      counts: null,
    };
  }
  return validateBackupObject(raw);
}

/** 生成包含照片数据的完整 JSON 备份对象。缺失 blob 的照片会从备份中跳过并提示。 */
export async function buildBackupBundle(state: AppState): Promise<{
  bundle: BackupBundle;
  missingPhotos: number;
  missingCrests: number;
}> {
  const photoBlobs: { id: string; dataUrl: string }[] = [];
  const crestFiles: { id: string; dataUrl: string }[] = [];
  const availableCrestIds = new Set<string>();
  let missingCrests = 0;
  for (const crestId of collectCrestIds(state)) {
    const blob = await getCrestBlob(crestId);
    if (!blob) {
      missingCrests += 1;
      continue;
    }
    availableCrestIds.add(crestId);
    crestFiles.push({ id: crestId, dataUrl: await blobToDataUrl(blob) });
  }
  const matches: Match[] = [];
  let missingPhotos = 0;
  for (const match of state.matches) {
    const keptPhotos: PhotoMeta[] = [];
    for (const photo of match.photos) {
      const blob = await getPhotoBlob(photo.id);
      if (!blob) {
        missingPhotos += 1;
        continue;
      }
      keptPhotos.push(photo);
      photoBlobs.push({ id: photo.id, dataUrl: await blobToDataUrl(blob) });
    }
    matches.push({ ...match, photos: keptPhotos });
  }
  const teams: Team[] = state.teams.map((team) => {
    if (!team.crestId || availableCrestIds.has(team.crestId)) return team;
    const copy = { ...team };
    delete copy.crestId;
    return copy;
  });
  const teamAliases: TeamAlias[] = state.teamAliases.map((alias) => {
    if (!alias.crestId || availableCrestIds.has(alias.crestId)) return alias;
    const copy = { ...alias };
    delete copy.crestId;
    return copy;
  });
  const bundle: BackupBundle = {
    app: 'kantai-notes',
    version: DATA_VERSION,
    exportedAt: nowIso(),
    data: {
      teams,
      teamAliases,
      competitions: state.competitions,
      venues: state.venues,
      matches,
      settings: { ...state.settings },
    },
    photoFiles: photoBlobs,
    crestFiles,
  };
  return { bundle, missingPhotos, missingCrests };
}

interface EntityMergePlan {
  teams: Team[];
  competitions: Competition[];
  venues: Venue[];
  teamIdMap: Map<string, string>;
  competitionIdMap: Map<string, string>;
  venueIdMap: Map<string, string>;
  newTeams: number;
  newCompetitions: number;
  newVenues: number;
  warnings: string[];
}

function venueNaturalKey(venue: Venue): string {
  return `${normalizeName(venue.name)}||${normalizeName(venue.city)}||${normalizeName(venue.country)}`;
}

/**
 * 合并时优先按「同 ID」或「自然键（名称/城市等）」复用本机实体；
 * 同 ID 但内容不同的导入实体不会覆盖本机记录，而是生成新 ID 并记录映射。
 */
function planEntityMerge(current: AppState, incoming: BackupBundle): EntityMergePlan {
  const warnings: string[] = [];
  const teams = [...current.teams];
  const competitions = [...current.competitions];
  const venues = [...current.venues];
  const teamIdMap = new Map<string, string>();
  const competitionIdMap = new Map<string, string>();
  const venueIdMap = new Map<string, string>();
  let newTeams = 0;
  let newCompetitions = 0;
  let newVenues = 0;

  for (const team of incoming.data.teams) {
    const byId = teams.find((item) => item.id === team.id);
    if (byId && normalizeName(byId.name) === normalizeName(team.name)) {
      teamIdMap.set(team.id, byId.id);
      continue;
    }
    const byName = teams.find((item) => normalizeName(item.name) === normalizeName(team.name));
    if (byName) {
      if (byId) warnings.push(`球队 ID 冲突，已按名称合并：${byName.name}`);
      teamIdMap.set(team.id, byName.id);
      continue;
    }
    const byAlias = current.teamAliases.find(
      (alias) => normalizeName(alias.alias) === normalizeName(team.name),
    );
    if (byAlias) {
      const aliasOwner = teams.find((item) => item.id === byAlias.teamId);
      if (aliasOwner) {
        teamIdMap.set(team.id, aliasOwner.id);
        warnings.push(`球队「${team.name}」命中本机曾用名，已归入「${aliasOwner.name}」`);
        continue;
      }
    }
    if (byId) {
      const replacementId = newId();
      teams.push({ ...team, id: replacementId });
      teamIdMap.set(team.id, replacementId);
      newTeams += 1;
      warnings.push(`球队 ID 冲突，已作为新球队导入：${team.name}`);
      continue;
    }
    teams.push(team);
    teamIdMap.set(team.id, team.id);
    newTeams += 1;
  }

  for (const competition of incoming.data.competitions) {
    const byId = competitions.find((item) => item.id === competition.id);
    if (byId && normalizeName(byId.name) === normalizeName(competition.name)) {
      competitionIdMap.set(competition.id, byId.id);
      continue;
    }
    const byName = competitions.find(
      (item) => normalizeName(item.name) === normalizeName(competition.name),
    );
    if (byName) {
      if (byId) warnings.push(`赛事 ID 冲突，已按名称合并：${byName.name}`);
      competitionIdMap.set(competition.id, byName.id);
      continue;
    }
    if (byId) {
      const replacementId = newId();
      competitions.push({ ...competition, id: replacementId });
      competitionIdMap.set(competition.id, replacementId);
      newCompetitions += 1;
      warnings.push(`赛事 ID 冲突，已作为新赛事导入：${competition.name}`);
      continue;
    }
    competitions.push(competition);
    competitionIdMap.set(competition.id, competition.id);
    newCompetitions += 1;
  }

  for (const venue of incoming.data.venues) {
    const key = venueNaturalKey(venue);
    const byId = venues.find((item) => item.id === venue.id);
    if (byId && venueNaturalKey(byId) === key) {
      venueIdMap.set(venue.id, byId.id);
      continue;
    }
    const byName = venues.find((item) => venueNaturalKey(item) === key);
    if (byName) {
      if (byId) warnings.push(`球场 ID 冲突，已按名称与城市合并：${byName.name || '未命名球场'}`);
      venueIdMap.set(venue.id, byName.id);
      continue;
    }
    if (byId) {
      const replacementId = newId();
      venues.push({ ...venue, id: replacementId });
      venueIdMap.set(venue.id, replacementId);
      newVenues += 1;
      warnings.push(`球场 ID 冲突，已作为新球场导入：${venue.name || '未命名球场'}`);
      continue;
    }
    venues.push(venue);
    venueIdMap.set(venue.id, venue.id);
    newVenues += 1;
  }

  return {
    teams,
    competitions,
    venues,
    teamIdMap,
    competitionIdMap,
    venueIdMap,
    newTeams,
    newCompetitions,
    newVenues,
    warnings,
  };
}

export function mergeBackup(current: AppState, incoming: BackupBundle): MergeOutcome {
  const plan = planEntityMerge(current, incoming);
  const warnings: string[] = [...plan.warnings];
  const currentMatchIds = new Set(current.matches.map((match) => match.id));
  const currentPhotoIds = new Set(current.matches.flatMap((match) => match.photos.map((photo) => photo.id)));
  const currentTeamIds = new Set(current.teams.map((team) => team.id));
  const incomingCrestIdMap = new Map<string, string>();
  for (const file of incoming.crestFiles ?? []) {
    incomingCrestIdMap.set(file.id, newId());
  }

  const matches = [...current.matches];
  let addedMatches = 0;
  let skippedMatches = 0;
  for (const match of incoming.data.matches) {
    if (currentMatchIds.has(match.id)) {
      skippedMatches += 1;
      continue;
    }
    const photoConflict = match.photos.some((photo) => currentPhotoIds.has(photo.id));
    if (photoConflict) {
      skippedMatches += 1;
      warnings.push(`比赛 ${match.date} 的照片 ID 与本机记录冲突，已跳过`);
      continue;
    }
    matches.push({
      ...match,
      homeTeamId: plan.teamIdMap.get(match.homeTeamId) || match.homeTeamId,
      awayTeamId: plan.teamIdMap.get(match.awayTeamId) || match.awayTeamId,
      ...(match.supportedTeamId
        ? { supportedTeamId: plan.teamIdMap.get(match.supportedTeamId) || match.supportedTeamId }
        : {}),
      ...(match.competitionId
        ? { competitionId: plan.competitionIdMap.get(match.competitionId) || match.competitionId }
        : {}),
      ...(match.venueId ? { venueId: plan.venueIdMap.get(match.venueId) || match.venueId } : {}),
    });
    addedMatches += 1;
  }

  const canonicalTeamNameKeys = new Set(plan.teams.map((team) => normalizeName(team.name)));
  const incomingNewCrestByFinalTeamId = new Map<string, string>();
  for (const team of incoming.data.teams) {
    if (!team.crestId) continue;
    const finalId = plan.teamIdMap.get(team.id);
    if (!finalId || currentTeamIds.has(finalId)) continue;
    const mapped = incomingCrestIdMap.get(team.crestId);
    if (mapped) incomingNewCrestByFinalTeamId.set(finalId, mapped);
  }
  const finalTeams: Team[] = plan.teams.map((team) => {
    if (currentTeamIds.has(team.id)) return team;
    const mapped = incomingNewCrestByFinalTeamId.get(team.id);
    if (mapped) return { ...team, crestId: mapped };
    if (!team.crestId) return team;
    const copy = { ...team };
    delete copy.crestId;
    return copy;
  });
  const teamAliases: TeamAlias[] = [...current.teamAliases];
  const aliasIds = new Set(teamAliases.map((alias) => alias.id));
  const seenAliasKeys = new Set(teamAliases.map((alias) => normalizeName(alias.alias)));
  for (const alias of incoming.data.teamAliases ?? []) {
    const teamId = plan.teamIdMap.get(alias.teamId) || alias.teamId;
    if (!plan.teams.some((team) => team.id === teamId)) continue;
    const key = normalizeName(alias.alias);
    if (!key || canonicalTeamNameKeys.has(key) || seenAliasKeys.has(key)) continue;
    const id = aliasIds.has(alias.id) ? newId() : alias.id;
    const nextAlias: TeamAlias = { ...alias, id, teamId, alias: alias.alias.trim() };
    if (nextAlias.crestId) {
      const mapped = incomingCrestIdMap.get(nextAlias.crestId);
      if (mapped) nextAlias.crestId = mapped;
      else delete nextAlias.crestId;
    }
    teamAliases.push(nextAlias);
    aliasIds.add(id);
    seenAliasKeys.add(key);
  }
  // 新导入的球队名称如果与本机某个旧曾用名同名，避免曾用名与当前队名冲突。
  const finalAliasKeys = new Set<string>();
  const safeAliases = teamAliases.filter((alias) => {
    const key = normalizeName(alias.alias);
    if (!key || canonicalTeamNameKeys.has(key) || finalAliasKeys.has(key)) return false;
    finalAliasKeys.add(key);
    return true;
  });

  const state = backfillTeamNameSnapshots(
    pruneOrphanEntities({
      ...current,
      teams: finalTeams,
      teamAliases: safeAliases,
      competitions: plan.competitions,
      venues: plan.venues,
      matches,
    }),
  );
  const usedCrestIds = collectCrestIds(state);
  const crestFiles = (incoming.crestFiles ?? [])
    .map((file) => ({ id: incomingCrestIdMap.get(file.id) || '', dataUrl: file.dataUrl }))
    .filter((file) => file.id && usedCrestIds.has(file.id));
  return {
    state,
    addedMatches,
    skippedMatches,
    warnings,
    crestFiles,
  };
}

export function replaceFromBackup(incoming: BackupBundle): AppState {
  return backfillTeamNameSnapshots(
    pruneOrphanEntities({
      schemaVersion: 1,
      teams: incoming.data.teams,
      teamAliases: incoming.data.teamAliases ?? [],
      competitions: incoming.data.competitions,
      venues: incoming.data.venues,
      matches: incoming.data.matches,
      settings: { ...DEFAULT_SETTINGS, ...incoming.data.settings },
    }),
  );
}

function csvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function eventSummary(state: AppState, match: Match): string {
  const home = homeTeamDisplayName(state, match) || '主队';
  const away = awayTeamDisplayName(state, match) || '客队';
  return sortEvents(match.events)
    .map((event) => {
      const side = event.side === 'home' ? home : away;
      const minute =
        event.phase === 'penalty_shootout'
          ? `点球第${event.order ?? '?'}脚`
          : `${formatEventMinute(event.minute, event.stoppage)}${event.phase === 'extra_time' ? ' 加时' : ''}`;
      const parts = [minute, EVENT_TYPE_LABELS[event.type], side, event.description].filter(Boolean);
      return parts.join(' ');
    })
    .join(' | ');
}

export function buildCsv(state: AppState): string {
  const headers = [
    '比赛ID',
    '日期',
    '开球时间',
    '赛事',
    '赛季',
    '轮次',
    '主队',
    '客队',
    '全场比分',
    '半场比分',
    '加时',
    '点球大战',
    '点球比分',
    '我支持的球队',
    '观赛类型',
    '胜平负',
    '球场',
    '城市',
    '国家/地区',
    '中立场地',
    '座位区域',
    '票价',
    '货币',
    '天气',
    '观赛伙伴',
    '个人评分',
    '心情',
    '备注',
    '比赛事件',
    '照片数量',
    '来源',
    '创建时间',
    '更新时间',
  ];
  const rows = [...state.matches].sort(sortMatchesDescending).map((match) => {
    const competition = getCompetition(state, match.competitionId);
    const venue = getVenue(state, match.venueId);
    const homeName = homeTeamDisplayName(state, match);
    const awayName = awayTeamDisplayName(state, match);
    const supportedName = supportedTeamDisplayName(state, match);
    const result = matchResult(match);
    const attendance = attendanceType(match);
    return [
      match.id,
      match.date,
      match.kickoffTime || '',
      competition?.name || '',
      match.season || '',
      match.round || '',
      homeName,
      awayName,
      scoreComplete(match) ? `${match.homeScore}-${match.awayScore}` : '',
      match.homeHalfScore !== undefined && match.awayHalfScore !== undefined
        ? `${match.homeHalfScore}-${match.awayHalfScore}`
        : '',
      match.wentExtraTime ? '是' : '否',
      match.wentPenalties ? '是' : '否',
      match.homePenaltyScore !== undefined && match.awayPenaltyScore !== undefined
        ? `${match.homePenaltyScore}-${match.awayPenaltyScore}`
        : '',
      supportedName || '',
      ATTENDANCE_LABELS[attendance],
      result ? RESULT_LABELS[result] : '',
      venue?.name || '',
      venue?.city || '',
      venue?.country || '',
      match.isNeutralVenue ? '是' : '否',
      match.seatArea || '',
      match.ticketPriceCents !== undefined ? centsToInput(match.ticketPriceCents, match.currency) : '',
      match.currency,
      match.weather || '',
      match.companions || '',
      match.personalRating !== undefined ? String(match.personalRating) : '',
      match.mood || '',
      match.notes || '',
      eventSummary(state, match),
      String(match.photos.length),
      '手动录入',
      match.createdAt,
      match.updatedAt,
    ].map(csvCell).join(',');
  });
  return `\uFEFF${headers.map(csvCell).join(',')}\r\n${rows.join('\r\n')}${rows.length ? '\r\n' : ''}`;
}

export function mergePreviewCounts(current: AppState, incoming: BackupBundle): {
  newMatches: number;
  existingMatches: number;
  newTeams: number;
  newVenues: number;
  newCompetitions: number;
} {
  const matchIds = new Set(current.matches.map((match) => match.id));
  const photoIds = new Set(current.matches.flatMap((match) => match.photos.map((photo) => photo.id)));
  const plan = planEntityMerge(current, incoming);
  const newMatches = incoming.data.matches.filter(
    (match) =>
      !matchIds.has(match.id) && !match.photos.some((photo) => photoIds.has(photo.id)),
  ).length;
  return {
    newMatches,
    existingMatches: incoming.data.matches.filter((match) => matchIds.has(match.id)).length,
    newTeams: plan.newTeams,
    newVenues: plan.newVenues,
    newCompetitions: plan.newCompetitions,
  };
}
