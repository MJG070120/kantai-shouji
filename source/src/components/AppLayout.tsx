import { Suspense, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Database,
  Home,
  Landmark,
  MapPin,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { BrandLockup, LogoMark } from './Brand';
import { Modal } from './ui';
import { APP_SUBTITLE } from '../lib/constants';
import { cn } from '../lib/utils';

const primaryNav = [
  { to: '/', label: '首页', icon: Home, end: true },
  { to: '/matches', label: '比赛', icon: CalendarDays, end: false },
  { to: '/venues', label: '球场', icon: Landmark, end: false },
  { to: '/timeline', label: '时间线', icon: Clock3, end: false },
  { to: '/settings', label: '设置', icon: Settings, end: false },
];

function isNavActive(pathname: string, to: string, end?: boolean): boolean {
  if (to === '/') return pathname === '/';
  if (to === '/matches') {
    return pathname === '/matches' || (pathname.startsWith('/matches/') && !pathname.startsWith('/matches/new'));
  }
  return end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
}

function SearchForm({
  inputRef,
  onSubmitted,
  autoFocus = false,
}: {
  inputRef?: RefObject<HTMLInputElement | null>;
  onSubmitted?: () => void;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/matches?q=${encodeURIComponent(trimmed)}` : '/matches');
    onSubmitted?.();
  };
  return (
    <form onSubmit={submit} role="search" className="relative w-full">
      <Search
        size={17}
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
      />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        type="search"
        placeholder="搜索球队、球员、球场、城市、赛事、备注…"
        aria-label="全局搜索比赛"
        autoFocus={autoFocus}
        className="w-full rounded-full border border-line/80 bg-surface/80 py-2.5 pl-10 pr-12 text-sm text-ink shadow-[inset_0_1px_0_rgba(27,42,35,0.02)] transition placeholder:text-muted/65 focus:border-leaf focus:bg-white focus:outline-none focus:ring-4 focus:ring-leaf/10"
      />
      <kbd className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted sm:block">
        /
      </kbd>
    </form>
  );
}

function Sidebar() {
  const { pathname } = useLocation();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col overflow-hidden bg-forest text-paper lg:flex">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -right-20 top-8 h-64 w-64 rounded-full border border-paper/10" />
        <div className="absolute -right-6 top-24 h-40 w-40 rounded-full border border-paper/10" />
        <div className="absolute bottom-20 left-6 h-24 w-24 rounded-full bg-amber/10 blur-2xl" />
        <svg className="absolute inset-x-0 bottom-0 h-64 w-full opacity-[0.07]" viewBox="0 0 264 260" fill="none">
          <path d="M0 190c66-46 132-46 198 0s132 46 198 0" stroke="#F6F1E7" strokeWidth="1" />
          <path d="M0 220c66-46 132-46 198 0s132 46 198 0" stroke="#F6F1E7" strokeWidth="1" />
          <path d="M132 0v260" stroke="#F6F1E7" strokeWidth="1" />
          <circle cx="132" cy="130" r="44" stroke="#F6F1E7" strokeWidth="1" />
        </svg>
      </div>
      <div className="relative flex h-full flex-col px-6 py-7">
        <Link to="/" className="flex items-center" aria-label="回到首页">
          <BrandLockup tone="dark" />
        </Link>
        <p className="mt-5 max-w-[190px] text-xs leading-5 text-paper/55">{APP_SUBTITLE}</p>

        <Link
          to="/matches/new"
          className="mt-7 flex items-center justify-between rounded-2xl bg-amber px-4 py-3 text-sm font-semibold text-[#1c2a23] shadow-[0_16px_35px_-18px_rgba(0,0,0,0.7)] transition hover:bg-[#d99542]"
        >
          <span className="flex items-center gap-2">
            <Plus size={17} strokeWidth={2.4} aria-hidden />
            记录一场现场比赛
          </span>
          <ArrowUpRight size={15} aria-hidden />
        </Link>

        <nav className="mt-8 space-y-1.5" aria-label="主导航">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.to, item.end);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'group flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition',
                  active
                    ? 'bg-paper/[0.11] text-paper'
                    : 'text-paper/65 hover:bg-paper/[0.06] hover:text-paper',
                )}
                aria-current={active ? 'page' : undefined}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    size={18}
                    strokeWidth={active ? 2.1 : 1.7}
                    className={active ? 'text-amber' : 'text-paper/50 group-hover:text-paper/80'}
                    aria-hidden
                  />
                  {item.label}
                </span>
                <ChevronRight
                  size={14}
                  className={cn('transition', active ? 'text-amber/80' : 'text-transparent')}
                  aria-hidden
                />
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <div className="rounded-2xl border border-paper/10 bg-paper/[0.055] p-4">
            <div className="flex items-center gap-2 text-paper/85">
              <ShieldCheck size={16} className="text-amber" aria-hidden />
              <span className="text-xs font-semibold tracking-wide">本地存储</span>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-paper/50">
              数据和照片只保存在此浏览器，不会上传到服务器。
            </p>
            <Link
              to="/settings"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-amber transition hover:text-[#e3ac68]"
            >
              去导出备份
              <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
          <div className="flex items-center justify-between px-1 text-[11px] text-paper/35">
            <span className="inline-flex items-center gap-1.5">
              <Database size={12} aria-hidden />
              IndexedDB
            </span>
            <span>手动录入版</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

function MobileHeader({
  onSearchToggle,
  onMenuOpen,
  searchOpen,
}: {
  onSearchToggle: () => void;
  onMenuOpen: () => void;
  searchOpen: boolean;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line/65 bg-paper/90 backdrop-blur-xl lg:hidden">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="看台手记首页">
          <LogoMark className="h-9 w-9" />
          <span className="font-display text-[20px] font-semibold tracking-[0.08em] text-ink">看台手记</span>
            <span className="mt-0.5 hidden rounded-full bg-moss px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-forest min-[390px]:inline-flex">
            Notes
          </span>
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSearchToggle}
            aria-label={searchOpen ? '关闭搜索' : '打开搜索'}
            aria-expanded={searchOpen}
            className="rounded-full p-2.5 text-ink-soft transition hover:bg-ink/5"
          >
            {searchOpen ? <X size={19} aria-hidden /> : <Search size={19} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={onMenuOpen}
            aria-label="打开更多入口"
            className="rounded-full p-2.5 text-ink-soft transition hover:bg-ink/5"
          >
            <Menu size={20} aria-hidden />
          </button>
        </div>
      </div>
      {searchOpen ? (
        <div className="border-t border-line/60 px-4 pb-4 pt-3 sm:px-6">
          <SearchForm autoFocus onSubmitted={onSearchToggle} />
        </div>
      ) : null}
    </header>
  );
}

function DesktopHeader({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  return (
    <header className="sticky top-0 z-30 hidden border-b border-line/65 bg-paper/80 backdrop-blur-xl lg:block">
      <div className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between gap-8 px-8">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber">Personal Stadium Journal</p>
          <p className="mt-1 truncate font-display text-[17px] font-medium text-ink">把去过的球场，写成自己的主场。</p>
        </div>
        <div className="w-full max-w-[420px]">
          <SearchForm inputRef={inputRef} />
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const location = useLocation();
  const { pathname, hash } = location;
  const onHome = pathname === '/';
  const onMatches = pathname === '/matches' || (pathname.startsWith('/matches/') && pathname !== '/matches/new');
  const onNew = pathname === '/matches/new';
  const onSettings = pathname === '/settings' || pathname.startsWith('/settings/');
  const onStats = onHome && hash === '#stats';

  const itemClass = (active: boolean) =>
    cn(
      'flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-medium transition',
      active ? 'text-forest' : 'text-muted hover:text-ink-soft',
    );

  return (
    <nav
      aria-label="移动端底部导航"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line/80 bg-[#fbf8f1]/95 px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-18px_40px_-28px_rgba(27,42,35,0.45)] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex max-w-md items-end">
        <Link
          to="/"
          className={itemClass(onHome && !onStats)}
          aria-current={onHome && !onStats ? 'page' : undefined}
        >
          <Home size={20} strokeWidth={onHome && !onStats ? 2.2 : 1.7} aria-hidden />
          首页
        </Link>
        <Link to="/matches" className={itemClass(onMatches)} aria-current={onMatches ? 'page' : undefined}>
          <CalendarDays size={20} strokeWidth={onMatches ? 2.2 : 1.7} aria-hidden />
          比赛
        </Link>
        <Link
          to="/matches/new"
          className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 text-[10px] font-semibold text-forest"
          aria-current={onNew ? 'page' : undefined}
        >
          <span
            className={cn(
              '-mt-5 flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#fbf8f1] text-paper shadow-[0_12px_24px_-12px_rgba(20,53,38,0.8)] transition',
              onNew ? 'bg-amber text-[#1c2a23]' : 'bg-forest hover:bg-forest-deep',
            )}
          >
            <Plus size={22} strokeWidth={2.3} aria-hidden />
          </span>
          添加
        </Link>
        <Link
          to="/#stats"
          className={itemClass(onStats)}
          aria-current={onStats ? 'page' : undefined}
          onClick={() => {
            window.setTimeout(() => {
              document.getElementById('stats')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
          }}
        >
          <BarChart3 size={20} strokeWidth={onStats ? 2.2 : 1.7} aria-hidden />
          统计
        </Link>
        <Link to="/settings" className={itemClass(onSettings)} aria-current={onSettings ? 'page' : undefined}>
          <Settings size={20} strokeWidth={onSettings ? 2.2 : 1.7} aria-hidden />
          设置
        </Link>
      </div>
    </nav>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const entries = [
    { to: '/matches/new', label: '添加比赛', description: '手动记录一场现场观赛', icon: Plus },
    { to: '/venues', label: '球场收集', description: '按球场回看去过的比赛', icon: MapPin },
    { to: '/timeline', label: '观赛时间线', description: '沿着时间回看每一场', icon: Clock3 },
    { to: '/teams', label: '球队名称', description: '合并同队异名、管理曾用名', icon: Users },
    { to: '/settings', label: '设置与备份', description: '导入导出、偏好与本地数据', icon: Settings },
  ];
  return (
    <Modal open={open} onClose={onClose} title="更多入口" description="把每一场比赛放回它的时间与地点。" size="sm">
      <div className="space-y-2">
        {entries.map((entry) => {
          const Icon = entry.icon;
          return (
            <button
              key={entry.to}
              type="button"
              onClick={() => {
                onClose();
                navigate(entry.to);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-line/70 bg-[#fffdf9] px-4 py-3 text-left transition hover:border-forest/25 hover:bg-white"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-moss/70 text-forest">
                <Icon size={17} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{entry.label}</span>
                <span className="mt-0.5 block text-xs text-muted">{entry.description}</span>
              </span>
              <ChevronRight size={16} className="text-muted" aria-hidden />
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-2xl bg-moss/35 px-4 py-3 text-xs leading-5 text-ink-soft">
        <CircleUserRound size={16} className="shrink-0 text-forest" aria-hidden />
        单用户本地工具，不需要登录，数据不会上传。
      </div>
    </Modal>
  );
}

function ScrollManager() {
  const location = useLocation();
  const prevPath = useRef(location.pathname);
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => window.clearTimeout(timer);
    }
    if (prevPath.current !== location.pathname) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
    prevPath.current = location.pathname;
  }, [location.pathname, location.hash]);
  return null;
}

export function AppLayout() {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const location = useLocation();

  useEffect(() => {
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (window.matchMedia('(min-width: 1024px)').matches) {
        event.preventDefault();
        desktopSearchRef.current?.focus();
      } else {
        event.preventDefault();
        setMobileSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen lg:flex">
      <ScrollManager />
      <Sidebar />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[264px]">
        <MobileHeader
          searchOpen={mobileSearchOpen}
          onSearchToggle={() => setMobileSearchOpen((open) => !open)}
          onMenuOpen={() => setMobileMenuOpen(true)}
        />
        <div className="hidden lg:block">
          <DesktopHeader inputRef={desktopSearchRef} />
        </div>
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-14 lg:pt-8">
          <div key={location.pathname} className="page-enter">
            <Suspense
              fallback={
                <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-sm text-muted">
                  <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-forest/40 border-t-forest" aria-hidden />
                  正在翻开这一页…
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </main>
        <BottomNav />
        <MobileMenu open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      </div>
    </div>
  );
}
