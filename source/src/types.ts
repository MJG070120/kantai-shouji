export type ID = string;

export type EventPhase = 'regular' | 'extra_time' | 'penalty_shootout';
export type EventSide = 'home' | 'away';
export type EventType =
  | 'goal'
  | 'own_goal'
  | 'penalty_goal'
  | 'penalty_missed'
  | 'yellow'
  | 'second_yellow'
  | 'red'
  | 'substitution'
  | 'other';

export interface Team {
  id: ID;
  name: string;
  /** 当前队徽的 blob ID；旧版数据可以没有。 */
  crestId?: ID;
  createdAt: string;
}

export interface TeamAlias {
  id: ID;
  teamId: ID;
  alias: string;
  /** 曾用队徽的 blob ID；缺省时显示球队当前队徽。 */
  crestId?: ID;
  createdAt: string;
}

export interface Competition {
  id: ID;
  name: string;
  createdAt: string;
}

export interface Venue {
  id: ID;
  name: string;
  city: string;
  country: string;
  latitude?: number;
  longitude?: number;
  createdAt: string;
}

export interface MatchEvent {
  id: ID;
  type: EventType;
  side: EventSide;
  phase: EventPhase;
  /** 常规时间或加时的比赛分钟；点球大战使用 order。 */
  minute?: number;
  stoppage?: number;
  /** 点球大战中的第几脚。 */
  order?: number;
  /** 球员姓名。字段名沿用 description 以兼容旧数据与 JSON 备份。 */
  description: string;
}

export interface PhotoMeta {
  id: ID;
  name: string;
  type: string;
  width: number;
  height: number;
  size: number;
  createdAt: string;
}

export interface Match {
  id: ID;
  date: string;
  kickoffTime?: string;
  competitionId?: ID;
  season?: string;
  round?: string;
  homeTeamId: ID;
  awayTeamId: ID;
  /** 该场比赛录入时使用的队名快照；没有时回退到球队当前名称。 */
  homeTeamName?: string;
  awayTeamName?: string;
  homeScore?: number;
  awayScore?: number;
  homeHalfScore?: number;
  awayHalfScore?: number;
  wentExtraTime: boolean;
  wentPenalties: boolean;
  homePenaltyScore?: number;
  awayPenaltyScore?: number;
  supportedTeamId?: ID;
  isAttended: true;
  venueId?: ID;
  isNeutralVenue: boolean;
  seatArea?: string;
  ticketPriceCents?: number;
  currency: string;
  weather?: string;
  companions?: string;
  personalRating?: number;
  mood?: string;
  notes?: string;
  events: MatchEvent[];
  photos: PhotoMeta[];
  sourceType: 'manual';
  verificationStatus: 'confirmed';
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  defaultView: 'cards' | 'table';
  defaultCurrency: string;
  backupReminderDays: number;
  lastBackupAt?: string;
}

export interface AppState {
  schemaVersion: 1;
  teams: Team[];
  teamAliases: TeamAlias[];
  competitions: Competition[];
  venues: Venue[];
  matches: Match[];
  settings: AppSettings;
}

export type AttendanceType = 'home' | 'away' | 'neutral';
export type MatchResult = 'win' | 'draw' | 'loss';

export interface MatchFormValues {
  date: string;
  kickoffTime: string;
  competitionName: string;
  season: string;
  round: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: string;
  awayScore: string;
  homeHalfScore: string;
  awayHalfScore: string;
  wentExtraTime: boolean;
  wentPenalties: boolean;
  homePenaltyScore: string;
  awayPenaltyScore: string;
  supportedSide: '' | 'home' | 'away';
  venueName: string;
  venueCity: string;
  venueCountry: string;
  latitude: string;
  longitude: string;
  isNeutralVenue: boolean;
  seatArea: string;
  ticketPrice: string;
  currency: string;
  weather: string;
  companions: string;
  personalRating: string;
  mood: string;
  notes: string;
  events: MatchEvent[];
  photos: PhotoMeta[];
}

export interface PendingPhoto {
  meta: PhotoMeta;
  blob: Blob;
  previewUrl: string;
}

export interface BackupBundle {
  app: 'kantai-notes';
  version: 1;
  exportedAt: string;
  data: {
    teams: Team[];
    teamAliases: TeamAlias[];
    competitions: Competition[];
    venues: Venue[];
    matches: Match[];
    settings: AppSettings;
  };
  photoFiles: { id: string; dataUrl: string }[];
  /** 球队当前队徽与曾用队徽的图片数据；旧备份可能没有该字段。 */
  crestFiles: { id: string; dataUrl: string }[];
}
