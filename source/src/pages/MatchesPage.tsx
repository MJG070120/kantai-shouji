import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table2,
  Ticket,
  X,
} from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import {
  activeFilterCount,
  filterMatches,
  filterOptionData,
  hasActiveFilters,
  pageSlice,
  type MatchFilters,
} from '../lib/queries';
import { cn } from '../lib/utils';
import { PageHeader, EmptyState } from '../components/ui';
import { MatchCard } from '../components/MatchCard';
import { MatchTable } from '../components/MatchTable';

const PAGE_SIZE = 12;

function pageItems(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const items: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push('ellipsis');
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < total - 1) items.push('ellipsis');
  items.push(total);
  return items;
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-muted">{label}</span>
      <select
        className="field-input py-2 text-[13px]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

export function MatchesPage() {
  usePageTitle('比赛');
  const { state } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [ filtersOpen, setFiltersOpen ] = useState(false);
  const options = filterOptionData(state);

  const filters: MatchFilters = {
    q: searchParams.get('q') || '',
    year: searchParams.get('year') || '',
    competitionId: searchParams.get('competition') || '',
    teamId: searchParams.get('team') || '',
    city: searchParams.get('city') || '',
    venueId: searchParams.get('venue') || '',
    attendance: searchParams.get('attendance') || '',
    result: searchParams.get('result') || '',
    incomplete: searchParams.get('incomplete') === '1',
  };
  const requestPage = Math.max(1, Number(searchParams.get('page') || '1') || 1);
  const viewParam = searchParams.get('view');
  const view =
    viewParam === 'cards' || viewParam === 'table' ? viewParam : state.settings.defaultView;
  const [qInput, setQInput] = useState(filters.q);

  useEffect(() => {
    setQInput(filters.q);
  }, [filters.q]);

  const filtered = filterMatches(state, filters);
  const paged = pageSlice(filtered, requestPage, PAGE_SIZE);
  const filterCount = activeFilterCount(filters);

  const updateParams = (
    patch: Record<string, string | null>,
    optionsArg: { resetPage?: boolean; replace?: boolean } = {},
  ) => {
    // 以浏览器地址栏中已经生效的查询串为基础，避免连续快速筛选时读到
    // React 尚未重渲染的旧参数，导致刚输入的搜索词或筛选条件被覆盖。
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (optionsArg.resetPage) next.delete('page');
    setSearchParams(next, { replace: optionsArg.replace });
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    updateParams({ q: qInput.trim() || null }, { resetPage: true });
    setQInput(qInput.trim());
  };

  const clearAll = () => {
    const next = new URLSearchParams();
    if (viewParam === 'cards' || viewParam === 'table') next.set('view', viewParam);
    setSearchParams(next);
    setQInput('');
  };

  const changeView = (nextView: 'cards' | 'table') => {
    updateParams({ view: nextView });
  };

  const goToPage = (page: number) => {
    updateParams({ page: page > 1 ? String(page) : null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const noMatchesAtAll = state.matches.length === 0;
  const active = hasActiveFilters(filters) || Boolean(filters.q.trim());
  const sheetOpen = filtersOpen;

  return (
    <>
      <PageHeader
        eyebrow="MATCH ARCHIVE"
        title="比赛"
        description="按日期倒序查看每一场现场观赛。搜索球队、球员、球场、城市、赛事或备注，也可以按条件筛选。"
        actions={
          <Link to="/matches/new" className="btn-primary">
            <Plus size={16} aria-hidden />
            添加比赛
          </Link>
        }
      />

      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form onSubmit={submitSearch} role="search" className="relative min-w-0 flex-1">
            <Search
              size={17}
              aria-hidden
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={qInput}
              onChange={(event) => setQInput(event.target.value)}
              placeholder="搜索球队、球员、球场、城市、赛事、备注…"
              aria-label="搜索比赛记录"
              className="field-input py-2.5 pl-10 pr-20"
            />
            {qInput ? (
              <button
                type="button"
                aria-label="清空搜索词"
                onClick={() => {
                  setQInput('');
                  updateParams({ q: null }, { resetPage: true });
                }}
                className="absolute right-14 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted hover:bg-ink/5 hover:text-ink"
              >
                <X size={14} aria-hidden />
              </button>
            ) : null}
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-forest px-3.5 py-1.5 text-[11px] font-medium text-paper transition hover:bg-forest-deep"
            >
              搜索
            </button>
          </form>
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              className={cn(
                'btn-secondary px-3.5 py-2 text-xs lg:hidden',
                sheetOpen && 'border-forest/30 bg-moss/35',
              )}
              aria-expanded={sheetOpen}
            >
              <SlidersHorizontal size={14} aria-hidden />
              筛选
              {filterCount > 0 ? (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[10px] font-semibold text-[#1c2a23]">
                  {filterCount}
                </span>
              ) : null}
            </button>
            <div className="flex items-center gap-1 rounded-full border border-line/80 bg-paper/40 p-1">
              <button
                type="button"
                onClick={() => changeView('cards')}
                aria-label="卡片视图"
                aria-pressed={view === 'cards'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition',
                  view === 'cards'
                    ? 'bg-forest text-paper shadow-sm'
                    : 'text-muted hover:text-ink',
                )}
              >
                <LayoutGrid size={13} aria-hidden />
                卡片
              </button>
              <button
                type="button"
                onClick={() => changeView('table')}
                aria-label="表格视图"
                aria-pressed={view === 'table'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition',
                  view === 'table'
                    ? 'bg-forest text-paper shadow-sm'
                    : 'text-muted hover:text-ink',
                )}
              >
                <Table2 size={13} aria-hidden />
                表格
              </button>
            </div>
          </div>
        </div>

        <div className={cn('mt-4 border-t border-line/60 pt-4', !sheetOpen && 'hidden lg:block')}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterSelect
              label="年份"
              value={filters.year}
              onChange={(value) => updateParams({ year: value }, { resetPage: true })}
            >
              <option value="">全部年份</option>
              {options.years.map((year) => (
                <option key={year} value={year}>
                  {year} 年
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="赛事"
              value={filters.competitionId}
              onChange={(value) => updateParams({ competition: value }, { resetPage: true })}
            >
              <option value="">全部赛事</option>
              {options.competitions.map((competition) => (
                <option key={competition.id} value={competition.id}>
                  {competition.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="球队"
              value={filters.teamId}
              onChange={(value) => updateParams({ team: value }, { resetPage: true })}
            >
              <option value="">全部球队</option>
              {options.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="城市"
              value={filters.city}
              onChange={(value) => updateParams({ city: value }, { resetPage: true })}
            >
              <option value="">全部城市</option>
              {options.cities.map((city) => (
                <option key={city.value} value={city.value}>
                  {city.label}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="球场"
              value={filters.venueId}
              onChange={(value) => updateParams({ venue: value }, { resetPage: true })}
            >
              <option value="">全部球场</option>
              {options.venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="主客场"
              value={filters.attendance}
              onChange={(value) => updateParams({ attendance: value }, { resetPage: true })}
            >
              <option value="">全部</option>
              <option value="home">主场</option>
              <option value="away">客场</option>
              <option value="neutral">中立</option>
            </FilterSelect>
            <FilterSelect
              label="胜平负"
              value={filters.result}
              onChange={(value) => updateParams({ result: value }, { resetPage: true })}
            >
              <option value="">全部</option>
              <option value="win">胜</option>
              <option value="draw">平</option>
              <option value="loss">负</option>
            </FilterSelect>
            <div className="flex flex-col justify-end gap-2">
              <label className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-line/80 bg-[#fffdf9] px-3 py-2 text-[13px] text-ink-soft">
                <input
                  type="checkbox"
                  checked={filters.incomplete}
                  onChange={(event) =>
                    updateParams({ incomplete: event.target.checked ? '1' : null }, { resetPage: true })
                  }
                  className="h-4 w-4 rounded border-line accent-forest"
                />
                只看待补全
              </label>
              {active ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 self-start rounded-full px-1 py-1 text-[11px] font-medium text-forest transition hover:text-amber"
                >
                  <RotateCcw size={12} aria-hidden />
                  清除全部筛选
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p>
          {noMatchesAtAll
            ? '还没有现场比赛记录'
            : filtered.length === 0
              ? '没有符合条件的比赛'
              : `共 ${filtered.length} 场${active ? '符合条件' : ''} · 第 ${paged.page} / ${paged.totalPages} 页`}
        </p>
        {active ? (
          <p className="inline-flex items-center gap-1.5">
            <SlidersHorizontal size={12} aria-hidden />
            已启用 {filterCount} 项搜索/筛选条件
          </p>
        ) : null}
      </div>

      {noMatchesAtAll ? (
        <EmptyState
          icon={Ticket}
          title="还没有现场比赛记录"
          description="从第一场到场的比赛开始，把日期、比分、球场和照片留在这里。所有内容只保存在当前浏览器。"
          action={
            <>
              <Link to="/matches/new" className="btn-primary">
                <Plus size={16} aria-hidden />
                记录第一场比赛
              </Link>
              <Link to="/settings" className="btn-secondary">
                从 JSON 导入备份
              </Link>
            </>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="没有找到符合条件的比赛"
          description="试试缩短搜索词，或者清除一部分筛选条件。"
          action={
            <button type="button" onClick={clearAll} className="btn-secondary">
              <RotateCcw size={15} aria-hidden />
              清除全部筛选
            </button>
          }
        />
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paged.items.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      ) : (
        <MatchTable matches={paged.items} />
      )}

      {filtered.length > PAGE_SIZE ? (
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="分页">
          <button
            type="button"
            className="btn-secondary px-3 py-2"
            onClick={() => goToPage(paged.page - 1)}
            disabled={paged.page <= 1}
            aria-label="上一页"
          >
            <ChevronLeft size={15} aria-hidden />
            上一页
          </button>
          <div className="flex items-center gap-1">
            {pageItems(paged.page, paged.totalPages).map((item, index) =>
              item === 'ellipsis' ? (
                <span key={`ellipsis-${index}`} className="px-1 text-xs text-muted">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => goToPage(item)}
                  aria-current={item === paged.page ? 'page' : undefined}
                  aria-label={`第 ${item} 页`}
                  className={cn(
                    'h-9 min-w-9 rounded-full px-2 text-xs font-medium transition',
                    item === paged.page
                      ? 'bg-forest text-paper'
                      : 'border border-line/80 bg-surface text-ink-soft hover:border-forest/25',
                  )}
                >
                  {item}
                </button>
              ),
            )}
          </div>
          <button
            type="button"
            className="btn-secondary px-3 py-2"
            onClick={() => goToPage(paged.page + 1)}
            disabled={paged.page >= paged.totalPages}
            aria-label="下一页"
          >
            下一页
            <ChevronRight size={15} aria-hidden />
          </button>
        </nav>
      ) : null}
    </>
  );
}
