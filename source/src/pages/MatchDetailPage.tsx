import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarDays,
  Camera,
  ChevronDown,
  CircleDot,
  CircleX,
  Clock3,
  Heart,
  Info,
  Landmark,
  MapPin,
  Pencil,
  Sun,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import type { AppState, Match, MatchEvent } from '../types';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import {
  ATTENDANCE_LABELS,
  EVENT_TYPE_LABELS,
  PHASE_LABELS,
  PHASE_ORDER,
} from '../lib/constants';
import {
  attendanceType,
  getCompetition,
  getTeam,
  getVenue,
  halfScoreComplete,
  matchResult,
  scoreComplete,
  sortEvents,
  venueLocation,
} from '../lib/domain';
import {
  awayTeamDisplayName,
  getMatchTeamIdentity,
  homeTeamDisplayName,
  supportedTeamDisplayName,
} from '../lib/teams';
import {
  formatDateWithWeekday,
  formatDateTime,
  formatEventMinute,
  formatMoney,
  cn,
} from '../lib/utils';
import { removeMatch } from '../lib/matchForm';
import {
  Alert,
  ConfirmDialog,
  EmptyState,
  ResultBadge,
  Stars,
} from '../components/ui';
import { TeamCrest } from '../components/TeamCrest';
import { PhotoGallery } from '../components/PhotoGallery';

function EventGlyph({ event }: { event: MatchEvent }) {
  if (event.type === 'yellow') {
    return <span className="inline-block h-4 w-3 rounded-[2px] bg-[#e5b53a] shadow-sm" aria-hidden />;
  }
  if (event.type === 'second_yellow' || event.type === 'red') {
    return (
      <span className="relative inline-flex h-4 w-3" aria-hidden>
        <span
          className={cn(
            'absolute left-0 top-0 h-4 w-3 rounded-[2px] shadow-sm',
            event.type === 'red' ? 'bg-[#b84235]' : 'bg-[#e5b53a]',
          )}
        />
        {event.type === 'second_yellow' ? (
          <span className="absolute bottom-0 right-[-4px] h-4 w-3 rounded-[2px] bg-[#b84235] shadow-sm" />
        ) : null}
      </span>
    );
  }
  if (event.type === 'substitution') return <ArrowLeftRight size={17} aria-hidden />;
  if (event.type === 'penalty_missed') return <CircleX size={18} aria-hidden />;
  if (event.type === 'other') return <Info size={18} aria-hidden />;
  return <CircleDot size={18} aria-hidden />;
}

function EventGroup({
  phase,
  events,
  match,
  state,
}: {
  phase: MatchEvent['phase'];
  events: MatchEvent[];
  match: Match;
  state: AppState;
}) {
  if (events.length === 0) return null;
  return (
    <details open className="group rounded-2xl border border-line/70 bg-paper/25">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
        <span className="flex items-center gap-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber">
            {PHASE_LABELS[phase]}
          </span>
          <span className="rounded-full bg-paper-deep/70 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
            {events.length} 条
          </span>
        </span>
        <ChevronDown
          size={16}
          className="text-muted transition group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-line/60 px-4 pb-4 pt-1">
        <ol className="relative space-y-0 before:absolute before:bottom-3 before:left-[39px] before:top-3 before:w-px before:bg-line/80 sm:before:left-[47px]">
          {events.map((event) => {
            const teamLabel =
              event.side === 'home'
                ? homeTeamDisplayName(state, match)
                : awayTeamDisplayName(state, match);
            const isGoalLike =
              event.type === 'goal' || event.type === 'penalty_goal' || event.type === 'own_goal';
            return (
              <li key={event.id} className="relative flex items-start gap-3 py-3 sm:gap-4">
                <div className="z-10 w-14 shrink-0 text-right font-display text-[15px] font-semibold leading-5 text-ink sm:w-[62px]">
                  {event.phase === 'penalty_shootout'
                    ? `第 ${event.order ?? '?'} 脚`
                    : formatEventMinute(event.minute, event.stoppage)}
                </div>
                <div
                  className={cn(
                    'z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-ink-soft shadow-[0_0_0_3px_#fbf8f2]',
                    isGoalLike
                      ? 'border-leaf/30 bg-[#E8F2EA] text-forest'
                      : event.type === 'red' || event.type === 'second_yellow'
                        ? 'border-brick/30 bg-[#f8ece8] text-brick'
                        : 'border-line bg-surface',
                  )}
                >
                  <EventGlyph event={event} />
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{EVENT_TYPE_LABELS[event.type]}</span>
                    <span className="rounded-full bg-paper-deep/60 px-2 py-0.5 text-[10px] text-ink-soft">
                      {teamLabel}
                    </span>
                    {event.side === 'home' ? (
                      <span className="text-[10px] text-muted">主队</span>
                    ) : (
                      <span className="text-[10px] text-muted">客队</span>
                    )}
                  </div>
                  {event.description ? (
                    <p className="mt-1.5 text-xs leading-5 text-muted">
                      <span className="text-muted/70">球员 · </span>
                      {event.description}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </details>
  );
}

function InfoRow({
  label,
  children,
  icon: Icon,
}: {
  label: string;
  children: ReactNode;
  icon?: typeof Ticket;
}) {
  return (
    <div className="flex items-start gap-3">
      {Icon ? <Icon size={15} className="mt-0.5 shrink-0 text-amber" aria-hidden /> : null}
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">{label}</p>
        <div className="mt-1 text-sm leading-6 text-ink-soft">{children}</div>
      </div>
    </div>
  );
}

export function MatchDetailPage() {
  const { matchId } = useParams();
  const { state, setState } = useAppStore();
  const navigate = useNavigate();
  const match = state.matches.find((item) => item.id === matchId);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  usePageTitle(
    match
      ? `${homeTeamDisplayName(state, match)} vs ${awayTeamDisplayName(state, match)}`
      : '找不到比赛',
  );

  if (!match) {
    return (
      <>
        <Link
          to="/matches"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-forest"
        >
          <ArrowLeft size={15} aria-hidden />
          返回比赛列表
        </Link>
        <EmptyState
          title="找不到这场比赛"
          description="它可能已经被删除，或者只存在于另一个浏览器里。"
          action={
            <Link to="/matches" className="btn-primary">
              查看所有比赛
            </Link>
          }
        />
      </>
    );
  }

  const homeIdentity = getMatchTeamIdentity(state, match, 'home');
  const awayIdentity = getMatchTeamIdentity(state, match, 'away');
  const homeCanonical = homeIdentity.canonicalName;
  const awayCanonical = awayIdentity.canonicalName;
  const homeName = homeIdentity.displayName;
  const awayName = awayIdentity.displayName;
  const homeHistorical = homeName !== homeCanonical;
  const awayHistorical = awayName !== awayCanonical;
  const competition = getCompetition(state, match.competitionId);
  const venue = getVenue(state, match.venueId);
  const supported = getTeam(state, match.supportedTeamId);
  const supportedName = supportedTeamDisplayName(state, match);
  const result = matchResult(match);
  const attendance = attendanceType(match);
  const hasScore = scoreComplete(match);
  const hasHalf = halfScoreComplete(match);
  const orderedEvents = sortEvents(match.events);
  const phases = Array.from(new Set(orderedEvents.map((event) => event.phase))).sort(
    (a, b) => PHASE_ORDER[a] - PHASE_ORDER[b],
  );
  const createdAt = formatDateTime(match.createdAt);
  const updatedAt = formatDateTime(match.updatedAt);

  const handleDelete = () => {
    setDeleting(true);
    setState((prev) => removeMatch(prev, match.id));
    setDeleting(false);
    navigate('/matches');
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-forest"
        >
          <ArrowLeft size={15} aria-hidden />
          全部比赛
        </Link>
        <div className="flex items-center gap-2">
          <Link to={`/matches/${match.id}/edit`} className="btn-secondary px-3.5 py-2">
            <Pencil size={14} aria-hidden />
            编辑
          </Link>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="btn-secondary px-3.5 py-2 text-brick hover:border-brick/30 hover:bg-[#fbf3f1]"
          >
            <Trash2 size={14} aria-hidden />
            删除
          </button>
        </div>
      </div>

      <section className="relative mb-5 overflow-hidden rounded-[2rem] bg-forest text-paper shadow-lift">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full border border-paper/10" />
          <div className="absolute right-16 top-10 h-40 w-40 rounded-full border border-paper/10" />
          <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-amber/10 blur-3xl" />
          <svg className="absolute bottom-0 left-0 h-40 w-full opacity-[0.06]" viewBox="0 0 1000 160" fill="none">
            <path d="M0 100c160-70 330-70 500 0s340 70 500 0" stroke="#F6F1E7" />
            <path d="M0 134c160-70 330-70 500 0s340 70 500 0" stroke="#F6F1E7" />
          </svg>
        </div>
        <div className="relative p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-paper/55">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={13} className="text-amber" aria-hidden />
              {formatDateWithWeekday(match.date)}
              {match.kickoffTime ? <span>· {match.kickoffTime}</span> : null}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Ticket size={13} className="text-amber" aria-hidden />
              {competition?.name || '未填写赛事'}
              {match.season ? ` · ${match.season}` : ''}
              {match.round ? ` · ${match.round}` : ''}
            </span>
          </div>

          <div className="mt-8 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 sm:gap-6">
            <div className="flex min-w-0 flex-col items-center text-center">
              <TeamCrest
                crestId={homeIdentity.crestId}
                fallbackName={homeCanonical}
                label={homeName}
                size="lg"
              />
              <h1 className="mt-4 max-w-full break-words font-display text-lg font-semibold leading-tight text-paper sm:text-2xl">
                {homeName}
              </h1>
              <p className="mt-1 text-[10px] tracking-wider text-paper/40">主队</p>
              {homeHistorical ? (
                <p className="mt-1.5 rounded-full border border-paper/10 px-2 py-0.5 text-[9px] text-paper/45">
                  统计归属 · {homeCanonical}
                </p>
              ) : null}
            </div>
            <div className="flex min-w-[94px] flex-col items-center pt-2 sm:min-w-[150px]">
              {hasScore ? (
                <div className="flex items-baseline gap-2 font-display text-[48px] font-semibold leading-none tracking-[-0.05em] text-paper sm:text-[68px]">
                  <span>{match.homeScore}</span>
                  <span className="text-2xl font-normal text-paper/35 sm:text-3xl">:</span>
                  <span>{match.awayScore}</span>
                </div>
              ) : (
                <div className="rounded-full border border-dashed border-paper/25 px-4 py-2 text-xs text-paper/55">
                  比分待补充
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {hasHalf ? (
                  <span className="rounded-full border border-paper/10 bg-paper/[0.06] px-2.5 py-1 text-[10px] text-paper/55">
                    半场 {match.homeHalfScore}–{match.awayHalfScore}
                  </span>
                ) : null}
                {match.wentExtraTime ? (
                  <span className="rounded-full border border-amber/30 bg-amber/10 px-2.5 py-1 text-[10px] text-amber">
                    加时
                  </span>
                ) : null}
                {match.wentPenalties ? (
                  <span className="rounded-full border border-amber/30 bg-amber/10 px-2.5 py-1 text-[10px] text-amber">
                    点球大战
                    {match.homePenaltyScore !== undefined && match.awayPenaltyScore !== undefined
                      ? ` ${match.homePenaltyScore}–${match.awayPenaltyScore}`
                      : ''}
                  </span>
                ) : null}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {supported && supportedName ? (
                  <>
                    <span className="text-[10px] text-paper/45">我支持 {supportedName}</span>
                    {result ? <ResultBadge result={result} size="md" /> : null}
                  </>
                ) : (
                  <span className="rounded-full border border-paper/15 px-2.5 py-1 text-[10px] text-paper/45">
                    未设置支持球队 · 不计入胜平负
                  </span>
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-col items-center text-center">
              <TeamCrest
                crestId={awayIdentity.crestId}
                fallbackName={awayCanonical}
                label={awayName}
                size="lg"
              />
              <h2 className="mt-4 max-w-full break-words font-display text-lg font-semibold leading-tight text-paper sm:text-2xl">
                {awayName}
              </h2>
              <p className="mt-1 text-[10px] tracking-wider text-paper/40">客队</p>
              {awayHistorical ? (
                <p className="mt-1.5 rounded-full border border-paper/10 px-2 py-0.5 text-[9px] text-paper/45">
                  统计归属 · {awayCanonical}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 pt-5 text-[11px] text-paper/55">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} className="text-amber" aria-hidden />
              {venue ? (
                <>
                  {venue.name || '未命名球场'}
                  {venueLocation(venue) ? ` · ${venueLocation(venue)}` : ''}
                </>
              ) : (
                '未填写球场'
              )}
              {match.isNeutralVenue ? (
                <span className="ml-1 rounded-full border border-paper/15 px-2 py-0.5 text-[10px]">中立场</span>
              ) : null}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart size={13} className="text-amber" aria-hidden />
              {ATTENDANCE_LABELS[attendance]}观赛 · 现场到场
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(290px,0.65fr)]">
        <div className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow mb-1.5">MATCH TIMELINE</p>
                <h2 className="font-display text-2xl font-semibold text-ink">比赛事件</h2>
              </div>
              {match.events.length > 0 ? (
                <span className="text-[11px] text-muted">共 {match.events.length} 条 · 按时间排序</span>
              ) : null}
            </div>
            {phases.length > 0 ? (
              <div className="space-y-3">
                {phases.map((phase) => (
                  <EventGroup
                    key={phase}
                    phase={phase}
                    events={orderedEvents.filter((event) => event.phase === phase)}
                    match={match}
                    state={state}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-line bg-paper/25 px-5 py-8 text-center">
                <p className="text-sm text-muted">这场比赛还没有记录事件。</p>
                <Link to={`/matches/${match.id}/edit`} className="link-quiet mt-3">
                  去补录事件
                </Link>
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow mb-1.5">PHOTO ALBUM</p>
                <h2 className="font-display text-2xl font-semibold text-ink">现场照片</h2>
              </div>
              {match.photos.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <Camera size={13} aria-hidden />
                  {match.photos.length} 张
                </span>
              ) : null}
            </div>
            {match.photos.length > 0 ? (
              <PhotoGallery photos={match.photos} />
            ) : (
              <div className="rounded-2xl border border-dashed border-line bg-paper/25 px-5 py-8 text-center">
                <p className="text-sm text-muted">还没有上传照片。</p>
                <Link to={`/matches/${match.id}/edit`} className="link-quiet mt-3">
                  去添加照片
                </Link>
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-3">
              <p className="eyebrow mb-1.5">NOTES</p>
              <h2 className="font-display text-2xl font-semibold text-ink">备注</h2>
            </div>
            {match.notes ? (
              <p className="whitespace-pre-wrap text-sm leading-7 text-ink-soft">{match.notes}</p>
            ) : (
              <p className="text-sm text-muted">没有填写备注。</p>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">球场与位置</h2>
              <Landmark size={17} className="text-amber" aria-hidden />
            </div>
            {venue ? (
              <div className="space-y-4">
                <InfoRow label="球场">
                  {venue.name.trim() ? (
                    <Link to={`/venues/${venue.id}`} className="font-medium text-forest hover:text-amber">
                      {venue.name}
                    </Link>
                  ) : (
                    <span className="text-muted">待补充球场名</span>
                  )}
                </InfoRow>
                <InfoRow label="城市 / 国家" icon={MapPin}>
                  {venueLocation(venue) || <span className="text-muted">未填写</span>}
                </InfoRow>
                <InfoRow label="场地性质">
                  {match.isNeutralVenue ? '中立场地' : '非中立场地'}
                </InfoRow>
                {venue.latitude !== undefined && venue.longitude !== undefined ? (
                  <InfoRow label="坐标">
                    <span className="tabular-nums">
                      {venue.latitude.toFixed(4)}, {venue.longitude.toFixed(4)}
                    </span>
                  </InfoRow>
                ) : (
                  <InfoRow label="坐标">
                    <span className="text-muted">未定位</span>
                  </InfoRow>
                )}
              </div>
            ) : (
              <div className="text-sm text-muted">
                <p>还没有填写球场信息。</p>
                <Link to={`/matches/${match.id}/edit`} className="link-quiet mt-3">
                  去补全球场
                </Link>
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">个人体验</h2>
              <Heart size={17} className="text-amber" aria-hidden />
            </div>
            <div className="space-y-4">
              <InfoRow label="个人评分">
                {match.personalRating ? (
                  <span className="inline-flex items-center gap-2">
                    <Stars value={match.personalRating} size={16} label={`个人评分 ${match.personalRating} 星`} />
                    <span className="text-xs text-muted">{match.personalRating} / 5</span>
                  </span>
                ) : (
                  <span className="text-muted">未评分</span>
                )}
              </InfoRow>
              <InfoRow label="心情">{match.mood || <span className="text-muted">未填写</span>}</InfoRow>
              <InfoRow label="座位区域">{match.seatArea || <span className="text-muted">未填写</span>}</InfoRow>
              <InfoRow label="票价" icon={Ticket}>
                {match.ticketPriceCents !== undefined ? (
                  formatMoney(match.ticketPriceCents, match.currency)
                ) : (
                  <span className="text-muted">未填写</span>
                )}
              </InfoRow>
              <InfoRow label="天气" icon={Sun}>
                {match.weather || <span className="text-muted">未填写</span>}
              </InfoRow>
              <InfoRow label="观赛伙伴" icon={Users}>
                {match.companions || <span className="text-muted">未填写</span>}
              </InfoRow>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">记录信息</h2>
              <Clock3 size={17} className="text-amber" aria-hidden />
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">来源</span>
                <span className="rounded-full bg-moss/55 px-2.5 py-1 font-medium text-forest">手动录入</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">状态</span>
                <span className="font-medium text-ink-soft">正式记录</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">创建时间</span>
                <span className="tabular-nums text-ink-soft">{createdAt}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">更新时间</span>
                <span className="tabular-nums text-ink-soft">{updatedAt}</span>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <Link to={`/matches/${match.id}/edit`} className="btn-secondary flex-1 py-2 text-xs">
                <Pencil size={13} aria-hidden />
                编辑记录
              </Link>
            </div>
          </section>

          {!supported ? (
            <Alert tone="info">
              这场比赛没有设置“我支持的球队”，因此不会计入胜平负统计。
              <Link to={`/matches/${match.id}/edit`} className="ml-1 font-medium text-forest underline underline-offset-2">
                去设置
              </Link>
            </Alert>
          ) : null}
          {supported && !hasScore ? (
            <Alert tone="warning">
              比分尚未填写，因此这场比赛暂不计入胜平负和总进球。
              <Link to={`/matches/${match.id}/edit`} className="ml-1 font-medium underline underline-offset-2">
                去补全
              </Link>
            </Alert>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="删除这场比赛？"
        description="比赛、事件和照片记录都会从这个浏览器中删除，且无法恢复。建议先到设置页导出 JSON 备份。"
        confirmLabel="删除比赛"
        tone="danger"
        busy={deleting}
      />
    </>
  );
}
