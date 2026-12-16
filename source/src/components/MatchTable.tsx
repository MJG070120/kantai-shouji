import { Link } from 'react-router-dom';
import { Camera } from 'lucide-react';
import type { Match } from '../types';
import { useAppStore } from '../store/AppStore';
import {
  attendanceType,
  competitionName,
  getTeam,
  getVenue,
  matchResult,
  scoreComplete,
  venueLocation,
} from '../lib/domain';
import { awayTeamDisplayName, homeTeamDisplayName } from '../lib/teams';
import { ATTENDANCE_LABELS } from '../lib/constants';
import { formatDateShort } from '../lib/utils';
import { ResultBadge } from './ui';

export function MatchTable({ matches }: { matches: Match[] }) {
  const { state } = useAppStore();
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line/80 bg-paper/45 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              <th className="px-5 py-3.5 font-semibold">日期</th>
              <th className="px-3 py-3.5 font-semibold">赛事</th>
              <th className="px-3 py-3.5 font-semibold">对阵</th>
              <th className="px-3 py-3.5 font-semibold">比分</th>
              <th className="px-3 py-3.5 font-semibold">球场</th>
              <th className="px-3 py-3.5 font-semibold">观赛</th>
              <th className="px-3 py-3.5 font-semibold">战绩</th>
              <th className="px-3 py-3.5 font-semibold">照片</th>
              <th className="px-5 py-3.5 font-semibold" />
            </tr>
          </thead>
          <tbody>
            {matches.map((match) => {
              const venue = getVenue(state, match.venueId);
              const result = matchResult(match);
              const score = scoreComplete(match) ? `${match.homeScore} : ${match.awayScore}` : '待补充';
              const homeName = homeTeamDisplayName(state, match);
              const awayName = awayTeamDisplayName(state, match);
              const homeCanonical = getTeam(state, match.homeTeamId)?.name;
              const awayCanonical = getTeam(state, match.awayTeamId)?.name;
              return (
                <tr
                  key={match.id}
                  className="border-b border-line/55 transition last:border-0 hover:bg-paper/35"
                >
                  <td className="whitespace-nowrap px-5 py-3.5">
                    <Link to={`/matches/${match.id}`} className="font-medium text-ink hover:text-forest">
                      {formatDateShort(match.date)}
                    </Link>
                    {match.kickoffTime ? (
                      <div className="mt-0.5 text-[11px] text-muted">{match.kickoffTime}</div>
                    ) : null}
                  </td>
                  <td className="max-w-[150px] truncate px-3 py-3.5 text-ink-soft">
                    {competitionName(state, match.competitionId)}
                  </td>
                  <td className="max-w-[250px] px-3 py-3.5">
                    <Link
                      to={`/matches/${match.id}`}
                      className="font-medium text-ink hover:text-forest"
                      title={
                        [
                          homeCanonical && homeCanonical !== homeName ? `统计归属：${homeCanonical}` : null,
                          awayCanonical && awayCanonical !== awayName ? `统计归属：${awayCanonical}` : null,
                        ]
                          .filter(Boolean)
                          .join('；') || undefined
                      }
                    >
                      {homeName} <span className="font-normal text-muted">vs</span> {awayName}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 font-display text-lg font-semibold text-ink">
                    {score}
                  </td>
                  <td className="max-w-[210px] px-3 py-3.5 text-xs text-muted">
                    {venue ? (
                      <>
                        <span className="block truncate text-ink-soft">{venue.name || '未命名球场'}</span>
                        <span className="block truncate">{venueLocation(venue) || '城市未填写'}</span>
                      </>
                    ) : (
                      '未填写'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-ink-soft">
                    {ATTENDANCE_LABELS[attendanceType(match)]}
                  </td>
                  <td className="px-3 py-3.5">
                    {result ? <ResultBadge result={result} /> : <span className="text-xs text-muted">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted">
                    {match.photos.length > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <Camera size={13} aria-hidden />
                        {match.photos.length}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <Link to={`/matches/${match.id}`} className="text-xs font-medium text-forest hover:text-amber">
                      查看
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
