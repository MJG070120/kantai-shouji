import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Match } from '../types';
import { useAppStore } from '../store/AppStore';
import {
  competitionName,
  getVenue,
  matchResult,
  scoreComplete,
  venueLocation,
} from '../lib/domain';
import { awayTeamDisplayName, homeTeamDisplayName } from '../lib/teams';
import { ResultBadge } from './ui';
import { cn, parseDateOnly } from '../lib/utils';

export function MatchRow({
  match,
  className,
  showCompetition = true,
}: {
  match: Match;
  className?: string;
  showCompetition?: boolean;
}) {
  const { state } = useAppStore();
  const date = parseDateOnly(match.date);
  const day = String(date.getDate()).padStart(2, '0');
  const month = `${date.getMonth() + 1}月`;
  const year = date.getFullYear();
  const venue = getVenue(state, match.venueId);
  const result = matchResult(match);
  const homeName = homeTeamDisplayName(state, match);
  const awayName = awayTeamDisplayName(state, match);
  const hasScore = scoreComplete(match);
  const metaParts: string[] = [];
  if (showCompetition) metaParts.push(competitionName(state, match.competitionId));
  if (match.kickoffTime) metaParts.push(match.kickoffTime);
  if (venue) {
    const location = venueLocation(venue);
    metaParts.push(`${venue.name || '未命名球场'}${location ? `，${location}` : ''}`);
  }

  return (
    <Link
      to={`/matches/${match.id}`}
      className={cn(
        'group flex items-center gap-3 rounded-2xl border border-line/70 bg-surface px-3.5 py-3 transition hover:border-forest/20 hover:bg-white sm:gap-4 sm:px-4',
        className,
      )}
    >
      <div className="w-12 shrink-0 text-center">
        <div className="font-display text-[26px] font-semibold leading-none text-ink">{day}</div>
        <div className="mt-1 text-[10px] leading-4 text-muted">
          {year} · {month}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-ink">
            {homeName} <span className="px-0.5 font-normal text-muted">vs</span> {awayName}
          </p>
          {result ? <ResultBadge result={result} /> : null}
        </div>
        <p className="mt-1 truncate text-[11px] text-muted">{metaParts.join(' · ') || '球场待补充'}</p>
      </div>
      <div className="shrink-0 text-right">
        {hasScore ? (
          <div className="font-display text-xl font-semibold leading-none text-ink">
            {match.homeScore} : {match.awayScore}
          </div>
        ) : (
          <span className="text-[10px] text-muted">比分待补充</span>
        )}
        {match.wentPenalties ? <div className="mt-1 text-[10px] text-amber">点球大战</div> : null}
      </div>
      <ChevronRight size={16} className="hidden shrink-0 text-muted/60 sm:block" aria-hidden />
    </Link>
  );
}
