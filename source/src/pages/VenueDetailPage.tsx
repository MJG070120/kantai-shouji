import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Landmark,
  MapPin,
  Plus,
} from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import { getVenue, sortMatchesDescending } from '../lib/domain';
import { computeVenueSummaries } from '../lib/stats';
import { formatDateShort } from '../lib/utils';
import { EmptyState } from '../components/ui';
import { MatchCard } from '../components/MatchCard';

export function VenueDetailPage() {
  const { venueId } = useParams();
  const { state } = useAppStore();
  const venue = getVenue(state, venueId);
  const matches = venue
    ? state.matches.filter((match) => match.venueId === venue.id).sort(sortMatchesDescending)
    : [];
  const title = venue?.name.trim() ? venue.name : venue ? '未命名球场' : '找不到球场';
  usePageTitle(title);

  if (!venue) {
    return (
      <>
        <Link
          to="/venues"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-forest"
        >
          <ArrowLeft size={15} aria-hidden />
          返回球场收集
        </Link>
        <EmptyState
          title="找不到这个球场"
          description="它可能已经随着最后一场关联比赛的删除而不存在了。"
          action={
            <Link to="/venues" className="btn-primary">
              查看全部球场
            </Link>
          }
        />
      </>
    );
  }

  const location = [venue.city, venue.country].filter(Boolean).join(' · ');
  const summary = computeVenueSummaries(state).find((item) => item.venueId === venue.id);
  const firstDate = summary?.firstDate || matches[matches.length - 1]?.date;
  const lastDate = summary?.lastDate || matches[0]?.date;
  const named = Boolean(venue.name.trim());
  const hasCoordinates = venue.latitude !== undefined && venue.longitude !== undefined;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/venues"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-forest"
        >
          <ArrowLeft size={15} aria-hidden />
          球场收集
        </Link>
        <Link to="/matches/new" className="btn-secondary px-3.5 py-2">
          <Plus size={14} aria-hidden />
          添加比赛
        </Link>
      </div>

      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber/[0.09]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-48 w-48 rounded-full border border-line/60" aria-hidden />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow mb-3">GROUND PROFILE</p>
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-forest text-paper shadow-lg shadow-forest/15">
                <Landmark size={24} aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="break-words font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight text-ink">
                  {title}
                </h1>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
                  <MapPin size={15} className="shrink-0 text-amber" aria-hidden />
                  {location || '城市与国家未填写'}
                </p>
              </div>
            </div>
            {!named ? (
              <p className="mt-4 rounded-xl bg-amber-soft/60 px-3 py-2 text-xs leading-5 text-[#734a1e]">
                这个球场还没有填写名称。可以编辑任意一场在这里的比赛，把球场名补上。
              </p>
            ) : null}
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-3">
            <div className="rounded-2xl bg-forest px-4 py-4 text-center text-paper sm:px-5">
              <p className="font-display text-4xl font-semibold leading-none">{matches.length}</p>
              <p className="mt-2 text-[10px] tracking-wide text-paper/50">在这里看过</p>
            </div>
            <div className="rounded-2xl bg-paper/45 px-4 py-4 text-center sm:px-5">
              <p className="font-display text-xl font-semibold leading-none text-ink">
                {firstDate ? formatDateShort(firstDate) : '—'}
              </p>
              <p className="mt-2 text-[10px] tracking-wide text-muted">首次观赛</p>
            </div>
            <div className="rounded-2xl bg-paper/45 px-4 py-4 text-center sm:px-5">
              <p className="font-display text-xl font-semibold leading-none text-ink">
                {lastDate ? formatDateShort(lastDate) : '—'}
              </p>
              <p className="mt-2 text-[10px] tracking-wide text-muted">最近观赛</p>
            </div>
          </div>
        </div>
        <div className="relative mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-dashed border-line pt-5 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays size={14} className="text-amber" aria-hidden />
            {matches.length > 0 ? `最近一场 ${formatDateShort(matches[0].date)}` : '暂无比赛'}
          </span>
          <span>
            坐标：{hasCoordinates ? (
              <span className="tabular-nums text-ink-soft">
                {venue.latitude?.toFixed(4)}, {venue.longitude?.toFixed(4)}
              </span>
            ) : (
              <span className="text-muted">未定位</span>
            )}
          </span>
          <span className="text-muted/80">地图模块默认关闭</span>
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow mb-1.5">MATCHES HERE</p>
            <h2 className="font-display text-2xl font-semibold text-ink">在这里看过的比赛</h2>
          </div>
          <span className="text-xs text-muted">按日期倒序 · 共 {matches.length} 场</span>
        </div>
        {matches.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {matches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="还没有在这座球场看球的记录"
            description="也许它只是从一场比赛里带出来的球场信息。"
            action={
              <Link to="/matches" className="btn-secondary">
                查看全部比赛
              </Link>
            }
          />
        )}
      </section>
    </>
  );
}
