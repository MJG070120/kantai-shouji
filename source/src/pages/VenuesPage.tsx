import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Landmark,
  MapPin,
  Plus,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import { computeVenueSummaries } from '../lib/stats';
import { getVenue } from '../lib/domain';
import { formatDateShort, normalizeName } from '../lib/utils';
import { Alert, EmptyState, PageHeader } from '../components/ui';

export function VenuesPage() {
  usePageTitle('球场收集');
  const { state } = useAppStore();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const summaries = useMemo(() => computeVenueSummaries(state), [state]);
  const normalized = normalizeName(submittedQuery);
  const filtered = normalized
    ? summaries.filter((venue) => {
        const full = getVenue(state, venue.venueId);
        return normalizeName(
          [venue.name, venue.city, full?.country, full?.city].filter(Boolean).join(' '),
        ).includes(normalized);
      })
    : summaries;
  const totalVenueMatches = summaries.reduce((sum, item) => sum + item.count, 0);
  const cityCount = new Set(
    summaries
      .filter((venue) => venue.city.trim())
      .map((venue) => {
        const full = getVenue(state, venue.venueId);
        return `${normalizeName(venue.city)}||${normalizeName(full?.country || '')}`;
      }),
  ).size;
  const unlocatedMatches = state.matches.filter((match) => {
    const venue = getVenue(state, match.venueId);
    return !venue || !venue.name.trim();
  }).length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmittedQuery(query.trim());
  };

  return (
    <>
      <PageHeader
        eyebrow="GROUND COLLECTION"
        title="球场收集"
        description="按球场回看你的看台足迹：去过几次、第一次和最近一次是什么时候，以及在那里看过的每一场比赛。"
        actions={
          <Link to="/matches/new" className="btn-primary">
            <Plus size={16} aria-hidden />
            添加比赛
          </Link>
        }
      />

      {state.matches.length > 0 ? (
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="card p-5">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>收集到的球场</span>
              <Landmark size={15} className="text-amber" aria-hidden />
            </div>
            <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">{summaries.length}</p>
            <p className="mt-2 text-[11px] text-muted">已填写球场名的不同球场</p>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>覆盖城市</span>
              <MapPin size={15} className="text-amber" aria-hidden />
            </div>
            <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">{cityCount}</p>
            <p className="mt-2 text-[11px] text-muted">按城市与国家去重</p>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>在球场里的比赛</span>
              <CalendarDays size={15} className="text-amber" aria-hidden />
            </div>
            <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">
              {totalVenueMatches}
            </p>
            <p className="mt-2 text-[11px] text-muted">记录在已命名球场中的场次</p>
          </div>
        </div>
      ) : null}

      {unlocatedMatches > 0 ? (
        <div className="mb-5">
          <Alert
            tone="warning"
            action={
              <Link to="/matches?incomplete=1" className="link-quiet whitespace-nowrap">
                去补全
                <ArrowRight size={13} aria-hidden />
              </Link>
            }
          >
            还有 {unlocatedMatches} 场比赛没有球场信息，暂时无法计入球场收集。
          </Alert>
        </div>
      ) : null}

      {summaries.length > 0 ? (
        <form onSubmit={submit} role="search" className="card mb-5 flex items-center gap-2 p-2.5">
          <Search size={16} className="ml-2 shrink-0 text-muted" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索球场、城市或国家…"
            aria-label="搜索球场"
            className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-ink outline-none placeholder:text-muted/60"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSubmittedQuery('');
              }}
              aria-label="清空搜索"
              className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
            >
              <X size={14} aria-hidden />
            </button>
          ) : null}
          <button type="submit" className="rounded-full bg-forest px-4 py-2 text-xs font-medium text-paper transition hover:bg-forest-deep">
            搜索
          </button>
        </form>
      ) : null}

      {summaries.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="还没有可收集的球场"
          description="在比赛里填写球场名称和城市，它就会出现在这里。没有地图也能把球场收集做得很好看。"
          action={
            <Link to="/matches/new" className="btn-primary">
              <Plus size={16} aria-hidden />
              记录第一场比赛
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="没有找到对应的球场"
          description="换一个球场名、城市或国家试试。"
          action={
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setQuery('');
                setSubmittedQuery('');
              }}
            >
              清空搜索
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((summary) => {
            const full = getVenue(state, summary.venueId);
            return (
              <Link
                key={summary.venueId}
                to={`/venues/${summary.venueId}`}
                className="card group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-0.5 hover:border-forest/20 hover:shadow-lift"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-moss/65 text-forest">
                        <Landmark size={17} aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-xl font-semibold text-ink group-hover:text-forest">
                          {summary.name}
                        </h2>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {[summary.city, full?.country].filter(Boolean).join(' · ') || '城市未填写'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-forest px-3 py-1.5 text-[11px] font-semibold text-paper">
                    {summary.count} 场
                  </span>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dashed border-line/80 pt-3.5 text-[11px] text-muted">
                  <span>首次 {formatDateShort(summary.firstDate)}</span>
                  <span className="h-1 w-1 rounded-full bg-line" aria-hidden />
                  <span>最近 {formatDateShort(summary.lastDate)}</span>
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 font-medium text-ink-soft opacity-0 transition group-hover:opacity-100">
                    查看
                    <ArrowRight size={12} aria-hidden />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-line/70 bg-surface/60 px-4 py-3.5 text-[11px] leading-5 text-muted">
        <Ticket size={15} className="mt-0.5 shrink-0 text-amber" aria-hidden />
        <p>
          当前版本是纯手动收集，地图模块默认关闭。球场坐标字段已经保留，没有坐标的球场会在详情里显示“未定位”。
        </p>
      </div>
    </>
  );
}
