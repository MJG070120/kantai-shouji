import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Camera,
  Heart,
  Landmark,
  ListTree,
  MapPin,
} from 'lucide-react';
import type { Match } from '../types';
import { useAppStore } from '../store/AppStore';
import {
  attendanceType,
  competitionName,
  getTeam,
  getVenue,
  halfScoreComplete,
  matchResult,
  scoreComplete,
  venueLocation,
} from '../lib/domain';
import { getMatchTeamIdentity, supportedTeamDisplayName } from '../lib/teams';
import { ATTENDANCE_LABELS } from '../lib/constants';
import { formatDateShort } from '../lib/utils';
import { ResultBadge } from './ui';
import { TeamCrest } from './TeamCrest';

export function MatchCard({ match }: { match: Match }) {
  const { state } = useAppStore();
  const homeIdentity = getMatchTeamIdentity(state, match, 'home');
  const awayIdentity = getMatchTeamIdentity(state, match, 'away');
  const homeName = homeIdentity.displayName;
  const awayName = awayIdentity.displayName;
  const homeCanonical = homeIdentity.canonicalName;
  const awayCanonical = awayIdentity.canonicalName;
  const homeHistorical = homeCanonical !== homeName;
  const awayHistorical = awayCanonical !== awayName;
  const venue = getVenue(state, match.venueId);
  const supported = getTeam(state, match.supportedTeamId);
  const supportedName = supportedTeamDisplayName(state, match);
  const result = matchResult(match);
  const attendance = attendanceType(match);
  const hasScore = scoreComplete(match);
  const hasHalf = halfScoreComplete(match);
  const compName = competitionName(state, match.competitionId);

  return (
    <Link
      to={`/matches/${match.id}`}
      className="card group relative block overflow-hidden p-5 transition duration-300 hover:-translate-y-0.5 hover:border-forest/20 hover:shadow-lift"
    >
      <span
        aria-hidden
        className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-amber/[0.08] transition duration-300 group-hover:bg-amber/[0.14]"
      />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-soft">
            <CalendarDays size={14} className="text-amber" aria-hidden />
            {formatDateShort(match.date)}
            {match.kickoffTime ? <span className="text-muted">· {match.kickoffTime}</span> : null}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted">{compName}</span>
          {result ? <ResultBadge result={result} /> : null}
        </div>

        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
          <div className="flex min-w-0 flex-col items-center text-center">
            <TeamCrest
              crestId={homeIdentity.crestId}
              fallbackName={homeCanonical}
              label={homeName || '主队'}
            />
            <p className="mt-2.5 text-[13px] font-semibold leading-5 text-ink sm:text-sm">{homeName}</p>
            <p className="mt-0.5 text-[10px] tracking-wider text-muted">主队</p>
            {homeHistorical ? (
              <p className="mt-0.5 max-w-full truncate text-[9px] leading-4 text-amber" title="统计时归入的球队">
                统计归属 · {homeCanonical}
              </p>
            ) : null}
          </div>
          <div className="flex min-w-[76px] flex-col items-center pt-2">
            {hasScore ? (
              <>
                <div className="flex items-baseline gap-1.5 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink">
                  <span>{match.homeScore}</span>
                  <span className="text-xl font-normal text-muted/60">:</span>
                  <span>{match.awayScore}</span>
                </div>
                {hasHalf ? (
                  <p className="mt-2 text-[10px] text-muted">
                    半场 {match.homeHalfScore}–{match.awayHalfScore}
                  </p>
                ) : null}
                {match.wentPenalties &&
                match.homePenaltyScore !== undefined &&
                match.awayPenaltyScore !== undefined ? (
                  <p className="mt-1 text-[10px] font-medium text-amber">
                    点球 {match.homePenaltyScore}–{match.awayPenaltyScore}
                  </p>
                ) : match.wentExtraTime ? (
                  <p className="mt-1 text-[10px] text-amber">加时</p>
                ) : null}
              </>
            ) : (
              <span className="rounded-full border border-dashed border-line px-2.5 py-1.5 text-[10px] font-medium text-muted">
                比分待补充
              </span>
            )}
            <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-ink/[0.045] px-2 py-1 text-[10px] font-medium text-ink-soft">
              {ATTENDANCE_LABELS[attendance]}
            </span>
          </div>
          <div className="flex min-w-0 flex-col items-center text-center">
            <TeamCrest
              crestId={awayIdentity.crestId}
              fallbackName={awayCanonical}
              label={awayName || '客队'}
            />
            <p className="mt-2.5 text-[13px] font-semibold leading-5 text-ink sm:text-sm">{awayName}</p>
            <p className="mt-0.5 text-[10px] tracking-wider text-muted">客队</p>
            {awayHistorical ? (
              <p className="mt-0.5 max-w-full truncate text-[9px] leading-4 text-amber" title="统计时归入的球队">
                统计归属 · {awayCanonical}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dashed border-line/80 pt-3.5 text-[11px] text-muted">
          {venue ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Landmark size={13} className="shrink-0" aria-hidden />
              <span className="truncate">
                {venue.name || '未命名球场'}
                {venueLocation(venue) ? ` · ${venueLocation(venue)}` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} aria-hidden />
              未填写球场
            </span>
          )}
          {match.events.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ListTree size={13} aria-hidden />
              {match.events.length} 条事件
            </span>
          ) : null}
          {match.photos.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Camera size={13} aria-hidden />
              {match.photos.length} 张照片
            </span>
          ) : null}
          {supported && supportedName ? (
            <span className="ml-auto inline-flex items-center gap-1.5 font-medium text-brick">
              <Heart size={12} className="fill-brick/10" aria-hidden />
              我支持 {supportedName}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
