import { Link, useSearchParams } from 'react-router-dom';
import { Clock3, Plus } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import { sortMatchesAscending, sortMatchesDescending } from '../lib/domain';
import { cn } from '../lib/utils';
import { EmptyState, PageHeader } from '../components/ui';
import { MatchRow } from '../components/MatchRow';

export function TimelinePage() {
  usePageTitle('观赛时间线');
  const { state } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const order = searchParams.get('order') === 'asc' ? 'asc' : 'desc';
  const sorted = [...state.matches].sort(order === 'asc' ? sortMatchesAscending : sortMatchesDescending);
  const groups: { year: string; matches: typeof sorted }[] = [];
  for (const match of sorted) {
    const year = match.date.slice(0, 4);
    const last = groups[groups.length - 1];
    if (last && last.year === year) last.matches.push(match);
    else groups.push({ year, matches: [match] });
  }

  const setOrder = (nextOrder: 'asc' | 'desc') => {
    const next = new URLSearchParams(searchParams);
    if (nextOrder === 'desc') next.delete('order');
    else next.set('order', 'asc');
    setSearchParams(next);
  };

  return (
    <>
      <PageHeader
        eyebrow="ATTENDANCE TIMELINE"
        title="观赛时间线"
        description="沿着时间去回看每一场到场的比赛。没有记录的日子不会被填补，每一步都是你真实去过的地方。"
        actions={
          <Link to="/matches/new" className="btn-primary">
            <Plus size={16} aria-hidden />
            添加比赛
          </Link>
        }
      />

      {state.matches.length > 0 ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            共 {state.matches.length} 场 · {groups.length} 个年份
          </p>
          <div className="inline-flex items-center gap-1 rounded-full border border-line/80 bg-surface p-1">
            {[
              { value: 'desc' as const, label: '最新优先' },
              { value: 'asc' as const, label: '最早优先' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setOrder(option.value)}
                aria-pressed={order === option.value}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-[11px] font-medium transition',
                  order === option.value ? 'bg-forest text-paper' : 'text-muted hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {state.matches.length === 0 ? (
        <EmptyState
          icon={Clock3}
          title="时间线还是空白的"
          description="记录下第一场现场观赛，它会按日期出现在这条时间线上。"
          action={
            <Link to="/matches/new" className="btn-primary">
              <Plus size={16} aria-hidden />
              记录第一场比赛
            </Link>
          }
        />
      ) : (
        <div className="relative">
          <div
            className="absolute bottom-6 left-[19px] top-4 hidden w-px bg-line sm:block"
            aria-hidden
          />
          {groups.map((group) => (
            <section key={group.year} className="relative mb-9 sm:pl-14">
              <span
                className="absolute left-0 top-0.5 hidden h-10 w-10 items-center justify-center rounded-full border-4 border-paper bg-forest font-display text-[12px] font-semibold text-paper shadow-sm sm:flex"
                aria-hidden
              >
                {group.year.slice(2)}
              </span>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-display text-[32px] font-semibold leading-none text-ink">
                  {group.year}
                </h2>
                <span className="rounded-full bg-paper-deep/70 px-2.5 py-1 text-[10px] font-medium text-ink-soft">
                  {group.matches.length} 场
                </span>
                <span className="h-px flex-1 bg-line/70" aria-hidden />
              </div>
              <div className="space-y-2.5">
                {group.matches.map((match) => (
                  <MatchRow key={match.id} match={match} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
