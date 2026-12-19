import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  CalendarRange,
  ChartNoAxesColumn,
  ChevronRight,
  CircleCheck,
  Database,
  Flame,
  Goal,
  Landmark,
  MapPin,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Swords,
  Ticket,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import type { Match } from '../types';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import { computeStats, type NameCount } from '../lib/stats';
import type { FunStats, TicketRecord } from '../lib/funStats';
import {
  ATTENDANCE_LABELS,
  RESULT_LABELS,
  TICKET_CNY_RATES_DATE,
} from '../lib/constants';
import {
  cn,
  formatDateShort,
  formatMoney,
} from '../lib/utils';
import { incompleteReasons, scoreComplete } from '../lib/domain';
import { awayTeamDisplayName, homeTeamDisplayName } from '../lib/teams';
import { getBackupReminder } from '../lib/reminder';
import {
  Alert,
  EmptyState,
  Modal,
  PageHeader,
  SectionHeading,
} from '../components/ui';
import { MatchRow } from '../components/MatchRow';
import {
  AnnualBarChart,
  DistributionDonut,
} from '../components/StatsCharts';

const COMPETITION_COLORS = [
  '#2e7d58',
  '#c9822b',
  '#4a6f8a',
  '#a64f3f',
  '#7a5f80',
  '#8a7a54',
  '#b9a68a',
  '#9aab98',
];

const ATTENDANCE_COLORS = ['#2e7d58', '#4a6f8a', '#b4a58d'];
const RESULT_COLORS = ['#2e7d58', '#c9822b', '#a64f3f'];

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Landmark;
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card-flat bg-surface/90 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wide text-muted">{label}</p>
        <Icon size={16} className="text-amber" aria-hidden />
      </div>
      <p className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-ink">
        {value}
      </p>
      {hint ? <p className="mt-2.5 text-[11px] leading-5 text-muted">{hint}</p> : null}
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
  className,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section className={`card p-5 sm:p-6 ${className || ''}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-semibold text-ink">{title}</h3>
          {description ? <p className="mt-1 text-xs text-muted">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function TableLikeList({
  rows,
  max,
  empty,
}: {
  rows: { key: string; label: string; count: number }[];
  max: number;
  empty: string;
}) {
  if (rows.length === 0) return <p className="px-1 py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line/60">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
          <span className="min-w-0 flex-1 truncate text-sm text-ink-soft">{row.label}</span>
          <span className="h-1.5 w-24 overflow-hidden rounded-full bg-paper-deep/70 sm:w-36">
            <span
              className="block h-full rounded-full bg-leaf/75"
              style={{ width: `${max > 0 ? Math.max(6, (row.count / max) * 100) : 0}%` }}
            />
          </span>
          <span className="w-8 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
            {row.count}
          </span>
        </li>
      ))}
    </ul>
  );
}

const FUN_CARD_TONES = {
  amber: 'bg-amber-soft text-[#7a511e]',
  forest: 'bg-moss text-forest',
  blue: 'bg-[#e7eef5] text-[#42627d]',
  brick: 'bg-[#f8ece8] text-brick',
  plum: 'bg-[#f0e9f2] text-[#795a7f]',
} as const;

function FunHighlightCard({
  testId,
  icon: Icon,
  title,
  value,
  unit,
  tone,
  footer,
  children,
}: {
  testId: string;
  icon: typeof Landmark;
  title: string;
  value: ReactNode;
  unit?: string;
  tone: keyof typeof FUN_CARD_TONES;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-fun-card={testId} className="card flex flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-medium tracking-wide text-muted">{title}</h3>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl',
            FUN_CARD_TONES[tone],
          )}
        >
          <Icon size={15} aria-hidden />
        </span>
      </div>
      <div className="mt-4 flex min-w-0 items-baseline gap-1.5">
        <p
          data-fun-value
          className="min-w-0 break-words font-display text-[30px] font-semibold leading-none tracking-tight text-ink"
        >
          {value}
        </p>
        {unit ? <span className="shrink-0 text-xs text-muted">{unit}</span> : null}
      </div>
      <div className="mt-3 text-xs leading-5 text-muted">{children}</div>
      <div className="mt-auto pt-4 text-[10px] leading-4 text-muted/85">{footer}</div>
    </section>
  );
}

function FunMatchLink({ match }: { match: Match }) {
  const { state } = useAppStore();
  const hasScore = scoreComplete(match);
  return (
    <Link to={`/matches/${match.id}`} className="group block min-w-0">
      <span className="block break-words text-xs font-medium leading-5 text-ink-soft transition group-hover:text-forest">
        {homeTeamDisplayName(state, match)}
        <span className="mx-1.5 font-display text-sm font-semibold text-ink">
          {hasScore ? `${match.homeScore}–${match.awayScore}` : '比分待补'}
        </span>
        {awayTeamDisplayName(state, match)}
      </span>
      <span className="mt-0.5 block text-[10px] leading-4 text-muted">
        {formatDateShort(match.date)} · 查看比赛
      </span>
    </Link>
  );
}

function FunRankingList({
  rows,
  empty,
  accent = 'amber',
  unit = '球',
}: {
  rows: { key: string; label: string; count: number; sublabel?: string }[];
  empty: string;
  accent?: 'amber' | 'forest';
  unit?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-line bg-paper/25 px-4 py-7 text-center text-xs leading-5 text-muted">
        {empty}
      </p>
    );
  }
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ol className="divide-y divide-line/60">
      {rows.map((row, index) => (
        <li key={row.key} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-1">
          <span
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
              index === 0
                ? accent === 'forest'
                  ? 'bg-forest text-paper'
                  : 'bg-amber text-[#1c2a23]'
                : 'bg-paper-deep/60 text-muted',
            )}
          >
            {index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink-soft">{row.label}</span>
            {row.sublabel ? (
              <span className="mt-0.5 block truncate text-[10px] text-muted">{row.sublabel}</span>
            ) : null}
          </span>
          <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-paper-deep/70 sm:block">
            <span
              className={cn(
                'block h-full rounded-full',
                accent === 'forest' ? 'bg-forest/60' : 'bg-amber/70',
              )}
              style={{ width: `${Math.max(5, (row.count / max) * 100)}%` }}
            />
          </span>
          <span className="w-14 shrink-0 text-right font-display text-lg font-semibold leading-none tabular-nums text-ink">
            {row.count}
            <span className="ml-0.5 font-sans text-[10px] font-medium text-muted">{unit}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

type FunBoardKind = 'team-goals' | 'player-goals' | 'clean-sheets' | 'red-cards' | 'fixtures';

const FUN_BOARD_TABS: { kind: FunBoardKind; label: string }[] = [
  { kind: 'team-goals', label: '球队进球榜' },
  { kind: 'player-goals', label: '球员进球榜' },
  { kind: 'clean-sheets', label: '零封榜' },
  { kind: 'red-cards', label: '红牌球员榜' },
  { kind: 'fixtures', label: '对阵榜' },
];

const FUN_BOARD_INFO: Record<
  FunBoardKind,
  { label: string; description: string; empty: string; unit: string; accent: 'amber' | 'forest' }
> = {
  'team-goals': {
    label: '球队进球榜',
    description: '完整榜单：按完整全场比分汇总的球队进球数；同队异名合并后只算一支球队。',
    empty: '还没有球队取得进球。',
    unit: '球',
    accent: 'forest',
  },
  'player-goals': {
    label: '球员进球榜',
    description: '完整榜单：按比赛事件里的球员姓名统计；点球大战和乌龙球不计，同名球员合并计数。',
    empty: '在比赛事件里填写球员姓名和进球类型后，这里会出现球员进球榜。',
    unit: '球',
    accent: 'amber',
  },
  'clean-sheets': {
    label: '零封榜',
    description: '完整榜单：按完整全场比分统计零失球场次；0–0 时双方各记一次零封。',
    empty: '还没有球队完成零封。',
    unit: '场',
    accent: 'forest',
  },
  'red-cards': {
    label: '红牌球员榜',
    description: '完整榜单：按比赛事件里填写的球员姓名统计红牌与两黄变红。',
    empty: '还没有填写球员姓名的红牌。',
    unit: '张',
    accent: 'amber',
  },
  fixtures: {
    label: '对阵榜',
    description: '完整榜单：同一对球队不分主客场，合计看过的比赛场次；包含待补全比赛。',
    empty: '还没有对阵记录。',
    unit: '次',
    accent: 'forest',
  },
};

function funBoardRows(kind: FunBoardKind, fun: FunStats) {
  switch (kind) {
    case 'team-goals':
      return fun.teamGoalRanking.map((entry) => ({
        key: entry.teamId,
        label: entry.name,
        count: entry.goals,
        sublabel: `${entry.scoredMatches} 场有比分`,
      }));
    case 'player-goals':
      return fun.playerGoalRanking.map((entry) => ({
        key: entry.player,
        label: entry.player,
        count: entry.goals,
      }));
    case 'clean-sheets':
      return fun.cleanSheetRanking.map((entry) => ({
        key: entry.teamId,
        label: entry.name,
        count: entry.cleanSheets,
        sublabel: `${entry.scoredMatches} 场有比分`,
      }));
    case 'red-cards':
      return fun.redCards.byPlayer.map((entry) => ({
        key: entry.player,
        label: entry.player,
        count: entry.count,
      }));
    case 'fixtures':
      return fun.fixtureRanking.map((entry) => ({
        key: entry.key,
        label: entry.label,
        count: entry.count,
      }));
  }
}

function FunRecordMatches({ matches }: { matches: Match[] }) {
  return (
    <div>
      {matches.length > 1 ? (
        <p className="mb-2 inline-flex rounded-full bg-amber-soft/70 px-2 py-0.5 text-[10px] font-medium text-[#7a511e]">
          并列 {matches.length} 场
        </p>
      ) : null}
      <ul className="space-y-3">
        {matches.map((match) => (
          <li key={match.id}>
            <FunMatchLink match={match} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FunTicketMatches({ records }: { records: TicketRecord[] }) {
  return (
    <div>
      {records.length > 1 ? (
        <p className="mb-2 inline-flex rounded-full bg-amber-soft/70 px-2 py-0.5 text-[10px] font-medium text-[#7a511e]">
          并列 {records.length} 场
        </p>
      ) : null}
      <ul className="space-y-3">
        {records.map((record) => (
          <li key={record.match.id}>
            <FunMatchLink match={record.match} />
            {record.currency !== 'CNY' ? (
              <p className="mt-1 text-[10px] leading-4 text-muted">
                原价 {formatMoney(record.priceCents, record.currency)}，折合人民币{' '}
                {formatMoney(record.cnyCents, 'CNY')}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FunStreakList({
  streaks,
  empty,
}: {
  streaks: { length: number; start: string; end: string }[];
  empty: string;
}) {
  if (streaks.length === 0) return <p>{empty}</p>;
  return (
    <div>
      {streaks.length > 1 ? (
        <p className="mb-2 inline-flex rounded-full bg-amber-soft/70 px-2 py-0.5 text-[10px] font-medium text-[#7a511e]">
          并列 {streaks.length} 段
        </p>
      ) : null}
      <ul className="space-y-1.5">
        {streaks.map((streak) => (
          <li key={`${streak.start}-${streak.end}-${streak.length}`}>
            {formatDateShort(streak.start)} — {formatDateShort(streak.end)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DashboardEmpty() {
  const steps = [
    {
      icon: Ticket,
      title: '记下第一场',
      text: '日期、主客队和比分，慢慢补齐球场、事件、照片与当时的心情。',
    },
    {
      icon: ChartNoAxesColumn,
      title: '看见自己的足迹',
      text: '球场、城市、球队、赛事和胜平负，会随着每一场比赛自动汇总。',
    },
    {
      icon: Database,
      title: '把记忆握在手里',
      text: '所有数据只存在这个浏览器里；导出 JSON 就能带走完整数据与照片。',
    },
  ];
  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[2rem] bg-forest text-paper shadow-lift">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-paper/10" />
          <div className="absolute right-10 top-4 h-48 w-48 rounded-full border border-paper/10" />
          <svg className="absolute -bottom-8 right-0 h-64 w-full opacity-[0.08]" viewBox="0 0 900 260" fill="none">
            <path d="M0 170c150-100 300-100 450 0s300 100 450 0" stroke="#F6F1E7" />
            <path d="M0 210c150-100 300-100 450 0s300 100 450 0" stroke="#F6F1E7" />
            <path d="M450 0v260" stroke="#F6F1E7" />
            <circle cx="450" cy="130" r="74" stroke="#F6F1E7" />
          </svg>
        </div>
        <div className="relative grid grid-cols-1 gap-8 px-6 py-9 sm:px-10 sm:py-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <p className="eyebrow text-amber">FIRST WHISTLE</p>
            <h2 className="mt-4 max-w-xl font-display text-[clamp(2.1rem,4.5vw,3.5rem)] font-semibold leading-[1.12] tracking-[-0.02em]">
              把第一场现场看球，
              <br />
              写进你的看台手记。
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-paper/65">
              这是一个只属于你的现场观赛档案。没有账号，没有排行榜，也不会替你编造赛况。
              每一笔都来自你亲自到场后的记录。
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              <Link
                to="/matches/new"
                className="inline-flex items-center gap-2 rounded-full bg-amber px-5 py-3 text-sm font-semibold text-[#1c2a23] transition hover:bg-[#d99542]"
              >
                <Plus size={17} aria-hidden />
                记录第一场比赛
              </Link>
              <Link
                to="/settings"
                className="inline-flex items-center gap-2 rounded-full border border-paper/20 px-5 py-3 text-sm font-medium text-paper transition hover:bg-paper/10"
              >
                从 JSON 导入备份
                <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-paper/10 bg-paper/[0.06] p-5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper/40">本版本特点</p>
            <ul className="mt-4 space-y-3.5">
              {[
                '纯手动录入，不调用任何外部接口',
                '照片、事件、心情与球场一起保存',
                'JSON 备份可完整导出和导入',
                '无 Google Fonts、无境外 CDN 依赖',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs leading-5 text-paper/75">
                  <CircleCheck size={15} className="mt-0.5 shrink-0 text-amber" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <div key={step.title} className="card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-moss/70 text-forest">
                  <Icon size={18} aria-hidden />
                </span>
                <span className="font-display text-2xl text-line">0{index + 1}</span>
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
            </div>
          );
        })}
      </div>
      <Alert tone="info">
        <span className="font-medium">数据存在哪里？</span>{' '}
        所有比赛、照片都存在你当前浏览器的本地数据库里，不会上传到 GitHub 或任何服务器。
        换手机或电脑时，请在设置里导出 JSON，再到另一台设备导入。
      </Alert>
    </div>
  );
}

export function DashboardPage() {
  usePageTitle('观赛总览');
  const { state } = useAppStore();
  const [boardKind, setBoardKind] = useState<FunBoardKind | null>(null);
  const closeBoardModal = useCallback(() => setBoardKind(null), []);
  const stats = computeStats(state);
  const { summary } = stats;
  const reminder = getBackupReminder(state.settings);
  const hasMatches = summary.totalMatches > 0;

  const resultData: NameCount[] = stats.resultCounts.map((item) => ({
    name: RESULT_LABELS[item.result],
    count: item.count,
  }));
  const attendanceData: NameCount[] = stats.attendanceCounts.map((item) => ({
    name: ATTENDANCE_LABELS[item.type],
    count: item.count,
  }));
  const namedCompetitionTotal = stats.competitionCounts.reduce((sum, item) => sum + item.count, 0);
  const competitionTableRows = [
    ...stats.competitionCounts.map((item) => ({
      key: item.id || item.name,
      label: item.name,
      count: item.count,
    })),
    ...(summary.totalMatches - namedCompetitionTotal > 0
      ? [{ key: 'missing', label: '未填写赛事', count: summary.totalMatches - namedCompetitionTotal }]
      : []),
  ];
  const competitionMax = Math.max(1, ...competitionTableRows.map((row) => row.count));
  const yearMax = Math.max(1, ...stats.yearCounts.map((row) => row.count));
  const cityMax = Math.max(1, ...stats.cityCounts.map((row) => row.count));
  const pendingShown = stats.pendingMatches.slice(0, 4);
  const fun = stats.fun;
  const averageGoalsText =
    fun.averageGoalsPerScoredMatch === null ? '—' : fun.averageGoalsPerScoredMatch.toFixed(2);
  const topTicket = fun.topTicketRecords[0];
  const cleanSheetLeaders =
    fun.cleanSheetRanking.length > 0
      ? fun.cleanSheetRanking.filter(
          (entry) => entry.cleanSheets === fun.cleanSheetRanking[0].cleanSheets,
        )
      : [];
  const biggestMargin = fun.biggestMargins[0];
  const highestScoring = fun.highestScoringMatches[0];
  const topPhotos = fun.mostPhotosMatches[0];
  const longestWin = fun.longestWinStreaks[0];
  const longestUnbeaten = fun.longestUnbeatenStreaks[0];
  const boardInfo = boardKind ? FUN_BOARD_INFO[boardKind] : null;
  const boardRows = boardKind ? funBoardRows(boardKind, fun) : [];

  return (
    <>
      <PageHeader
        eyebrow="MATCHDAY JOURNAL"
        title="观赛总览"
        description={
          hasMatches
            ? `已经到场看过 ${summary.totalMatches} 场比赛，走过 ${summary.venueCount} 座球场、${summary.cityCount} 座城市。`
            : '记录每一场到场的比赛，让去过的球场和看过的球慢慢长成自己的看台地图。'
        }
        actions={
          <Link to="/matches/new" className="btn-primary">
            <Plus size={16} aria-hidden />
            记录比赛
          </Link>
        }
      />

      {!hasMatches ? <DashboardEmpty /> : null}

      {hasMatches ? (
        <>
          {reminder.level !== 'ok' ? (
            <div className="mb-5">
              <Alert
                tone={reminder.level === 'overdue' ? 'warning' : 'info'}
                action={
                  <Link to="/settings" className="link-quiet whitespace-nowrap">
                    去备份
                    <ArrowUpRight size={13} aria-hidden />
                  </Link>
                }
              >
                {reminder.level === 'never'
                  ? '还没有导出过备份。JSON 备份包含照片，换设备或清理浏览器数据前记得导出一份。'
                  : `距离上次备份已经 ${reminder.daysSince} 天，建议现在导出一份 JSON 备份。`}
              </Alert>
            </div>
          ) : null}

          <section className="relative mb-5 overflow-hidden rounded-[2rem] bg-forest text-paper shadow-lift">
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              <div className="absolute -right-16 -top-28 h-80 w-80 rounded-full border border-paper/10" />
              <div className="absolute right-12 top-16 h-40 w-40 rounded-full border border-paper/10" />
              <div className="absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-amber/10 blur-3xl" />
              <svg className="absolute bottom-0 right-0 h-44 w-2/3 opacity-[0.07]" viewBox="0 0 700 176" fill="none">
                <path d="M0 120c120-80 230-80 350 0s230 80 350 0" stroke="#F6F1E7" />
                <path d="M0 154c120-80 230-80 350 0s230 80 350 0" stroke="#F6F1E7" />
              </svg>
            </div>
            <div className="relative flex flex-col gap-8 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="eyebrow text-amber">TOTAL ATTENDED</p>
                <div className="mt-4 flex items-end gap-3">
                  <span className="font-display text-[84px] font-semibold leading-[0.78] tracking-[-0.04em] text-paper">
                    {summary.totalMatches}
                  </span>
                  <span className="mb-2.5 text-sm text-paper/55">场现场观赛</span>
                </div>
                <p className="mt-5 max-w-md text-xs leading-6 text-paper/55">
                  所有数字都来自你保存在当前浏览器里的现场记录。
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Link
                    to="/matches/new"
                    className="inline-flex items-center gap-2 rounded-full bg-amber px-4 py-2.5 text-xs font-semibold text-[#1c2a23] transition hover:bg-[#d99542]"
                  >
                    <Plus size={15} aria-hidden />
                    记录下一场
                  </Link>
                  <Link
                    to="/matches"
                    className="inline-flex items-center gap-2 rounded-full border border-paper/20 px-4 py-2.5 text-xs font-medium text-paper transition hover:bg-paper/10"
                  >
                    全部比赛
                    <ArrowRight size={14} aria-hidden />
                  </Link>
                </div>
              </div>

              <div className="w-full max-w-md rounded-2xl border border-paper/10 bg-paper/[0.055] p-4 backdrop-blur-sm sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper/40">
                    我的球队战绩
                  </p>
                  <span className="text-[10px] text-paper/35">
                    覆盖 {summary.resultCounted} 场
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  {[
                    { label: '胜', value: summary.win, tone: 'bg-[#E8F2EA] text-forest' },
                    { label: '平', value: summary.draw, tone: 'bg-[#FBF1E3] text-[#7a511e]' },
                    { label: '负', value: summary.loss, tone: 'bg-[#F8ECE8] text-brick' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl bg-paper/[0.07] px-3 py-3.5 text-center">
                      <div className={`mx-auto inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${item.tone}`}>
                        {item.label}
                      </div>
                      <p className="mt-2.5 font-display text-[32px] font-semibold leading-none text-paper">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[11px] leading-5 text-paper/45">
                  以“我支持的球队”为视角。未填支持球队或比分不完整的比赛不计入胜平负
                  {summary.resultExcluded > 0 ? `（当前有 ${summary.resultExcluded} 场未计入）` : ''}。
                  加时后的平局计为平，点球大战不计入胜平负。
                </p>
              </div>
            </div>
          </section>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard
              icon={Landmark}
              label="独立球场"
              value={summary.venueCount}
              hint="不同球场数量"
            />
            <StatCard
              icon={MapPin}
              label="独立城市"
              value={summary.cityCount}
              hint="按城市与国家去重"
            />
            <StatCard
              icon={Users}
              label="独立球队"
              value={summary.teamCount}
              hint="主队与客队去重"
            />
            <StatCard
              icon={Trophy}
              label="独立赛事"
              value={summary.competitionCount}
              hint="不同赛事 / 联赛"
            />
            <StatCard
              icon={Goal}
              label="总进球"
              value={summary.totalGoals}
              hint={
                summary.missingScoreMatches > 0
                  ? `另有 ${summary.missingScoreMatches} 场比分待补，未计入`
                  : '含加时，不含点球大战'
              }
            />
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[1.1fr_0.9fr]">
            <div className="card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-[#7a511e]">
                  <CalendarRange size={20} aria-hidden />
                </span>
                <div>
                  <p className="text-[11px] font-medium tracking-wide text-muted">最长连续观赛</p>
                  <p className="mt-1 text-ink">
                    <span className="font-display text-3xl font-semibold leading-none">{summary.streak.days}</span>
                    <span className="ml-1 text-sm text-muted">天</span>
                    {summary.streak.start && summary.streak.end ? (
                      <span className="ml-3 text-xs text-muted">
                        {formatDateShort(summary.streak.start)} — {formatDateShort(summary.streak.end)}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
              <p className="max-w-sm text-[11px] leading-5 text-muted">
                按自然日连续性计算：同一天多场只算 1 天；相邻日期正好相差 1 天才算连续，
                不要求球队、赛事或比分完整。
              </p>
            </div>
            <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-[11px] font-medium tracking-wide text-muted">快捷入口</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { href: '#recent', label: '最近比赛' },
                  { href: '#pending', label: '待补全比赛' },
                  { href: '#venue-top', label: '球场排行' },
                  { href: '#fun-stats', label: '趣味统计' },
                ].map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="rounded-full border border-line/80 bg-paper/35 px-3 py-1.5 text-[11px] font-medium text-ink-soft transition hover:border-forest/25 hover:bg-white hover:text-forest"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="mb-10 grid grid-cols-1 gap-5 lg:grid-cols-[1.12fr_0.88fr]">
            <section id="recent" className="card scroll-mt-28 p-5 sm:p-6">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow mb-1.5">RECENT FIVE</p>
                  <h2 className="font-display text-2xl font-semibold text-ink">最近 5 场</h2>
                </div>
                <Link to="/matches" className="link-quiet">
                  全部比赛
                  <ArrowUpRight size={14} aria-hidden />
                </Link>
              </div>
              {stats.recentMatches.length > 0 ? (
                <div className="space-y-2.5">
                  {stats.recentMatches.map((match) => (
                    <MatchRow key={match.id} match={match} className="bg-paper/25" />
                  ))}
                </div>
              ) : (
                <EmptyState compact icon={Ticket} title="还没有比赛记录" />
              )}
            </section>

            <div className="space-y-5">
              <section id="pending" className="card scroll-mt-28 p-5 sm:p-6">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow mb-1.5">TO COMPLETE</p>
                    <h2 className="font-display text-2xl font-semibold text-ink">待补全比赛</h2>
                  </div>
                  <span className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-semibold text-[#7a511e]">
                    {stats.pendingMatches.length} 场
                  </span>
                </div>
                {pendingShown.length > 0 ? (
                  <div className="space-y-2">
                    {pendingShown.map((match) => {
                      const reasons = incompleteReasons(state, match);
                      return (
                        <Link
                          key={match.id}
                          to={`/matches/${match.id}/edit`}
                          className="group flex items-center gap-3 rounded-2xl border border-line/70 bg-paper/25 px-3.5 py-3 transition hover:border-amber/40 hover:bg-white"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">
                              {formatDateShort(match.date)} ·{' '}
                              {homeTeamDisplayName(state, match)} vs {awayTeamDisplayName(state, match)}
                            </p>
                            <p className="mt-1 text-[11px] text-muted">缺少：{reasons.join('、')}</p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-amber">
                            去补全
                            <ChevronRight size={13} aria-hidden />
                          </span>
                        </Link>
                      );
                    })}
                    {stats.pendingMatches.length > pendingShown.length ? (
                      <Link
                        to="/matches?incomplete=1"
                        className="link-quiet mt-1 inline-flex px-1 pt-1"
                      >
                        查看其余 {stats.pendingMatches.length - pendingShown.length} 场
                        <ArrowUpRight size={13} aria-hidden />
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl bg-moss/35 px-4 py-4 text-sm text-forest-deep">
                    <CircleCheck size={18} aria-hidden />
                    正式记录的赛事、球场、城市和全场比分都已补齐。
                  </div>
                )}
              </section>

              <section id="venue-top" className="card scroll-mt-28 p-5 sm:p-6">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow mb-1.5">GROUND RANKING</p>
                    <h2 className="font-display text-2xl font-semibold text-ink">球场排行</h2>
                  </div>
                  <Link to="/venues" className="link-quiet">
                    全部球场
                    <ArrowUpRight size={14} aria-hidden />
                  </Link>
                </div>
                {stats.topVenues.length > 0 ? (
                  <ol className="divide-y divide-line/60">
                    {stats.topVenues.map((venue, index) => (
                      <li key={venue.venueId}>
                        <Link
                          to={`/venues/${venue.venueId}`}
                          className="group flex items-center gap-3 py-3 first:pt-1 last:pb-1"
                        >
                          <span className="font-display text-lg text-line">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-ink group-hover:text-forest">
                              {venue.name}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted">
                              {[venue.city, `最近 ${formatDateShort(venue.lastDate)}`].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-moss/60 px-2.5 py-1 text-[11px] font-semibold text-forest">
                            {venue.count} 场
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                    填上球场名后，这里会出现你的球场排行。
                  </p>
                )}
              </section>
            </div>
          </div>

          <section id="stats" className="scroll-mt-28">
            <SectionHeading
              eyebrow="NUMBERS & PATTERNS"
              title="数据里的看台"
              description="除了年份、赛事、主客场与战绩，再看看进球、红牌、票价和那些属于你的比赛之最。"
            />

            <div id="fun-stats" className="mb-6 scroll-mt-28">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow mb-1.5">FUN FACTS</p>
                  <h2 className="font-display text-2xl font-semibold text-ink">看台之最</h2>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    从比分、事件、票价和照片里，翻出属于你的比赛纪录。
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber/25 bg-amber-soft/55 px-3 py-1.5 text-[11px] text-[#7a511e]"
                    title="只统计填写了完整全场比分的比赛"
                  >
                    <span className="font-semibold">场均进球 {averageGoalsText}</span>
                  </span>
                  <span className="inline-flex items-center rounded-full border border-line/70 bg-surface/60 px-3 py-1.5 text-[11px] text-muted">
                    有比分 {fun.scoredMatches}/{summary.totalMatches} 场
                  </span>
                  <button
                    type="button"
                    onClick={() => setBoardKind('team-goals')}
                    className="btn-secondary px-3.5 py-1.5 text-[11px]"
                  >
                    <Trophy size={13} aria-hidden />
                    全部榜单
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section data-fun-card="team-goals" className="card p-5 sm:p-6">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow mb-1.5">GOAL MACHINES</p>
                      <h3 className="font-display text-xl font-semibold text-ink">球队进球榜</h3>
                      <p className="mt-1 text-xs leading-5 text-muted">
                        按完整全场比分汇总；同队异名合并后只算一支球队。
                      </p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-moss text-forest">
                      <Trophy size={16} aria-hidden />
                    </span>
                  </div>
                  <FunRankingList
                    accent="forest"
                    rows={fun.teamGoalRanking.slice(0, 5).map((entry) => ({
                      key: entry.teamId,
                      label: entry.name,
                      count: entry.goals,
                      sublabel: `${entry.scoredMatches} 场有比分`,
                    }))}
                    empty={
                      fun.scoredMatches > 0
                        ? '有比分的比赛里还没有球队进球。'
                        : '补全全场比分后，这里会出现球队进球排行。'
                    }
                  />
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] leading-4 text-muted/85">
                      只统计已填写全场比分的比赛，含加时进球，不含点球大战。
                    </p>
                    <button
                      type="button"
                      onClick={() => setBoardKind('team-goals')}
                      aria-label="查看球队进球全榜"
                      className="link-quiet shrink-0 text-xs"
                    >
                      查看全榜
                      <ArrowUpRight size={13} aria-hidden />
                    </button>
                  </div>
                </section>

                <section data-fun-card="player-goals" className="card p-5 sm:p-6">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow mb-1.5">TOP SCORERS</p>
                      <h3 className="font-display text-xl font-semibold text-ink">球员进球榜</h3>
                      <p className="mt-1 text-xs leading-5 text-muted">
                        从比赛事件里填写的球员和进球类型统计。
                      </p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-[#7a511e]">
                      <Goal size={16} aria-hidden />
                    </span>
                  </div>
                  <FunRankingList
                    rows={fun.playerGoalRanking.slice(0, 5).map((entry) => ({
                      key: entry.player,
                      label: entry.player,
                      count: entry.goals,
                    }))}
                    empty="在比赛事件里填写球员姓名和进球类型后，这里会出现球员进球榜。"
                  />
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] leading-4 text-muted/85">
                      进球、点球进球计入，点球大战与乌龙球不计；同名球员合并计数。
                    </p>
                    <button
                      type="button"
                      onClick={() => setBoardKind('player-goals')}
                      aria-label="查看球员进球全榜"
                      className="link-quiet shrink-0 text-xs"
                    >
                      查看全榜
                      <ArrowUpRight size={13} aria-hidden />
                    </button>
                  </div>
                </section>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <FunHighlightCard
                  testId="biggest-margin"
                  tone="forest"
                  icon={Swords}
                  title="最大分差"
                  value={biggestMargin ? biggestMargin.margin : '—'}
                  unit={biggestMargin ? '球' : undefined}
                  footer="按全场比分计算；并列的比赛全部列出。"
                >
                  {biggestMargin ? (
                    <FunRecordMatches matches={fun.biggestMargins.map((record) => record.match)} />
                  ) : (
                    <p>补全全场比分后显示。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="highest-scoring-match"
                  tone="amber"
                  icon={Goal}
                  title="最多进球"
                  value={highestScoring ? highestScoring.totalGoals : '—'}
                  unit={highestScoring ? '球' : undefined}
                  footer="双方全场进球之和；并列的比赛全部列出。"
                >
                  {highestScoring ? (
                    <FunRecordMatches
                      matches={fun.highestScoringMatches.map((record) => record.match)}
                    />
                  ) : (
                    <p>补全全场比分后显示。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="most-expensive-ticket"
                  tone="amber"
                  icon={Ticket}
                  title="最贵票价"
                  value={topTicket ? formatMoney(topTicket.cnyCents, 'CNY') : '—'}
                  footer={`多币种按 ${TICKET_CNY_RATES_DATE} 中国外汇交易中心人民币汇率中间价折算为人民币后统一比较，仅作趣味参考。`}
                >
                  {topTicket ? (
                    <>
                      <FunTicketMatches records={fun.topTicketRecords} />
                      {fun.unconvertedTicketCount > 0 ? (
                        <p className="mt-1 text-[10px] leading-4 text-muted">
                          另有 {fun.unconvertedTicketCount} 条票价的货币未内置汇率，未参与排序。
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p>填写票价后，会按参考汇率折算成人民币统一比较。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="red-cards"
                  tone="brick"
                  icon={ShieldAlert}
                  title="红牌统计"
                  value={fun.redCards.total}
                  unit="张"
                  footer={
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <span>按比赛事件统计 · 黄牌共 {fun.redCards.yellowTotal} 张，两黄变红也计入红牌。</span>
                      <button
                        type="button"
                        onClick={() => setBoardKind('red-cards')}
                        aria-label="查看红牌球员全榜"
                        className="link-quiet shrink-0 text-[11px]"
                      >
                        查看全榜
                        <ArrowUpRight size={12} aria-hidden />
                      </button>
                    </div>
                  }
                >
                  {fun.redCards.byPlayer.length > 0 ? (
                    <ul className="space-y-1.5">
                      {fun.redCards.byPlayer.slice(0, 3).map((item, index) => (
                        <li key={item.player} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate">
                            <span className="mr-1.5 text-[10px] text-muted">{index + 1}.</span>
                            {item.player}
                          </span>
                          <span className="shrink-0 font-medium text-ink-soft">{item.count} 张</span>
                        </li>
                      ))}
                    </ul>
                  ) : fun.redCards.total > 0 ? (
                    <p>已记录红牌，但还没有填写球员。</p>
                  ) : (
                    <p>还没有记录红牌。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="longest-win-streak"
                  tone="plum"
                  icon={Flame}
                  title="最长连胜"
                  value={longestWin ? longestWin.length : '—'}
                  unit={longestWin ? '连胜' : undefined}
                  footer="以我支持的球队为视角；未计入胜平负的比赛不打断连胜。"
                >
                  <FunStreakList streaks={fun.longestWinStreaks} empty="还没有可计入的胜场。" />
                </FunHighlightCard>

                <FunHighlightCard
                  testId="longest-unbeaten-streak"
                  tone="blue"
                  icon={CircleCheck}
                  title="最长不败"
                  value={longestUnbeaten ? longestUnbeaten.length : '—'}
                  unit={longestUnbeaten ? '场不败' : undefined}
                  footer="以我支持的球队为视角；失利才中断，平局算不败；未计入胜平负的比赛不打断。"
                >
                  <FunStreakList
                    streaks={fun.longestUnbeatenStreaks}
                    empty="还没有可计入的不败场次。"
                  />
                </FunHighlightCard>

                <FunHighlightCard
                  testId="most-clean-sheets"
                  tone="blue"
                  icon={ShieldCheck}
                  title="零封最多"
                  value={cleanSheetLeaders.length > 0 ? cleanSheetLeaders[0].cleanSheets : '—'}
                  unit={cleanSheetLeaders.length > 0 ? '场' : undefined}
                  footer={
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <span>按完整全场比分统计零失球场次；0–0 时双方各记一次。</span>
                      <button
                        type="button"
                        onClick={() => setBoardKind('clean-sheets')}
                        aria-label="查看零封全榜"
                        className="link-quiet shrink-0 text-[11px]"
                      >
                        查看全榜
                        <ArrowUpRight size={12} aria-hidden />
                      </button>
                    </div>
                  }
                >
                  {cleanSheetLeaders.length > 0 ? (
                    <>
                      {cleanSheetLeaders.length > 1 ? (
                        <p className="mb-2 inline-flex rounded-full bg-amber-soft/70 px-2 py-0.5 text-[10px] font-medium text-[#7a511e]">
                          并列 {cleanSheetLeaders.length} 支球队
                        </p>
                      ) : null}
                      <ul className="space-y-1.5">
                        {cleanSheetLeaders.map((entry) => (
                          <li key={entry.teamId} className="flex items-center justify-between gap-3">
                            <span className="min-w-0 truncate text-sm font-medium text-ink-soft">
                              {entry.name}
                            </span>
                            <span className="shrink-0 font-medium text-ink-soft">
                              {entry.cleanSheets} 场
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>还没有球队完成零封。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="total-ticket-spend"
                  tone="forest"
                  icon={Wallet}
                  title="累计票价"
                  value={topTicket ? formatMoney(fun.totalTicketCnyCents, 'CNY') : '—'}
                  footer={`按 ${TICKET_CNY_RATES_DATE} 参考汇率统一折算为人民币后累加，仅作趣味参考。`}
                >
                  {topTicket ? (
                    <>
                      <p>共 {fun.ticketRecords.length} 场有票价记录</p>
                      {fun.unconvertedTicketCount > 0 ? (
                        <p className="mt-1 text-[10px] leading-4 text-muted">
                          另有 {fun.unconvertedTicketCount} 条票价未内置汇率，未计入合计。
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p>填写票价后显示。</p>
                  )}
                </FunHighlightCard>

                <FunHighlightCard
                  testId="most-photographed-match"
                  tone="blue"
                  icon={Camera}
                  title="最出片的一战"
                  value={topPhotos ? topPhotos.count : '—'}
                  unit={topPhotos ? '张' : undefined}
                  footer="上传照片最多的比赛；并列的比赛全部列出。"
                >
                  {topPhotos ? (
                    <FunRecordMatches matches={fun.mostPhotosMatches.map((record) => record.match)} />
                  ) : (
                    <p>还没有上传比赛照片。</p>
                  )}
                </FunHighlightCard>
              </div>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ChartCard
                title="年度场次"
                description={
                  stats.yearSeries.length > 0
                    ? `${stats.yearSeries[0].name}–${stats.yearSeries[stats.yearSeries.length - 1].name} 年 · 无记录年份按 0 展示`
                    : undefined
                }
              >
                <AnnualBarChart data={stats.yearSeries} />
              </ChartCard>
              <ChartCard title="赛事分布" description="前 6 个赛事单独展示，其余合并为“其他赛事”">
                <DistributionDonut
                  data={stats.competitionChart}
                  colors={COMPETITION_COLORS}
                  centerLabel="场"
                  centerValue={summary.totalMatches}
                  emptyText="记录赛事名称后显示分布"
                />
              </ChartCard>
              <ChartCard
                title="主客场 / 中立分布"
                description="中立场或未填写支持球队时归为中立"
              >
                <DistributionDonut
                  data={attendanceData}
                  colors={ATTENDANCE_COLORS}
                  centerLabel="场"
                  centerValue={summary.totalMatches}
                  emptyText="记录比赛后显示分布"
                />
              </ChartCard>
              <ChartCard
                title="胜平负分布"
                description="只统计填写了支持球队且比分完整的比赛"
              >
                <DistributionDonut
                  data={resultData}
                  colors={RESULT_COLORS}
                  centerLabel="计入战绩"
                  centerValue={summary.resultCounted}
                  emptyText="补全支持球队与全场比分后显示"
                />
                {summary.resultExcluded > 0 ? (
                  <p className="mt-3 rounded-xl bg-paper/45 px-3 py-2 text-[11px] leading-5 text-muted">
                    另有 {summary.resultExcluded} 场未计入胜平负（未设置支持球队、比分不完整或支持球队不在本场）。
                  </p>
                ) : null}
              </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section className="card p-5 sm:p-6">
                <h3 className="font-display text-xl font-semibold text-ink">按年份场次</h3>
                <p className="mt-1 text-xs text-muted">合计 {summary.totalMatches} 场</p>
                <div className="mt-4">
                  <TableLikeList
                    rows={[...stats.yearCounts].reverse().map((row) => ({
                      key: row.name,
                      label: `${row.name} 年`,
                      count: row.count,
                    }))}
                    max={yearMax}
                    empty="暂无年份数据"
                  />
                </div>
              </section>
              <section className="card p-5 sm:p-6">
                <h3 className="font-display text-xl font-semibold text-ink">按赛事场次</h3>
                <p className="mt-1 text-xs text-muted">未填写赛事的比赛单独列出，合计 {summary.totalMatches} 场</p>
                <div className="mt-4">
                  <TableLikeList
                    rows={competitionTableRows}
                    max={competitionMax}
                    empty="暂无赛事数据"
                  />
                </div>
              </section>
              <section className="card p-5 sm:p-6 lg:col-span-2">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-ink">城市排行</h3>
                    <p className="mt-1 text-xs text-muted">
                      按观赛次数排序；只统计已填写城市的球场，共 {summary.cityCount} 座城市
                    </p>
                  </div>
                  <Link to="/venues" className="link-quiet">
                    去球场收集
                    <ArrowRight size={14} aria-hidden />
                  </Link>
                </div>
                {stats.cityCounts.length > 0 ? (
                  <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                    {stats.cityCounts.map((city) => (
                      <div key={city.key} className="flex items-center gap-3 border-b border-line/50 py-3 last:border-0">
                        <MapPin size={14} className="shrink-0 text-amber" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-sm text-ink-soft">
                          {city.city}
                          {city.country ? <span className="ml-1.5 text-[11px] text-muted">{city.country}</span> : null}
                        </span>
                        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-paper-deep/70">
                          <span
                            className="block h-full rounded-full bg-amber/70"
                            style={{ width: `${Math.max(6, (city.count / cityMax) * 100)}%` }}
                          />
                        </span>
                        <span className="w-7 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                          {city.count}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                    还没填写球场城市。
                  </p>
                )}
              </section>
            </div>
          </section>
        </>
      ) : null}

      <Modal
        open={boardKind !== null}
        onClose={closeBoardModal}
        title="全部榜单"
        description="查看完整排行。并列的队伍、球员或对阵都会完整列出。"
        size="lg"
        footer={
          <button
            type="button"
            aria-label="关闭全部榜单"
            className="btn-secondary"
            onClick={closeBoardModal}
          >
            关闭
          </button>
        }
      >
        {boardInfo ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="选择榜单">
              {FUN_BOARD_TABS.map((tab) => {
                const active = tab.kind === boardKind;
                return (
                  <button
                    key={tab.kind}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBoardKind(tab.kind)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-[11px] font-medium transition',
                      active
                        ? 'border-forest bg-forest text-paper'
                        : 'border-line/80 bg-paper/30 text-ink-soft hover:border-forest/30 hover:bg-white',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-semibold text-ink">{boardInfo.label}</h3>
                <span className="text-[11px] text-muted">{boardRows.length} 条记录</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted">{boardInfo.description}</p>
            </div>
            <FunRankingList
              rows={boardRows}
              empty={boardInfo.empty}
              accent={boardInfo.accent}
              unit={boardInfo.unit}
            />
            {boardKind === 'red-cards' && fun.redCards.unnamedTotal > 0 ? (
              <p className="rounded-2xl bg-paper/40 px-3.5 py-2.5 text-[11px] leading-5 text-muted">
                另有 {fun.redCards.unnamedTotal} 张红牌没有填写球员姓名，因此没有出现在红牌球员榜中。
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
