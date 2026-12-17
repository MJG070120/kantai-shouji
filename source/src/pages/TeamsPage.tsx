import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import {
  addTeamAlias,
  mergeTeams,
  removeTeamAlias,
  setTeamAliasCrest,
  setTeamCrest,
  teamAliasesFor,
  teamMatchCount,
  validateNewTeamAlias,
  validateTeamMerge,
} from '../lib/teams';
import { CREST_MAX_INPUT_BYTES } from '../lib/constants';
import { processCrestImage } from '../lib/photos';
import { putCrestBlob } from '../lib/db';
import { newId, normalizeName } from '../lib/utils';
import {
  Alert,
  ConfirmDialog,
  EmptyState,
  FieldError,
  Modal,
  PageHeader,
  Spinner,
} from '../components/ui';
import { TeamCrest } from '../components/TeamCrest';

interface AliasRemovalTarget {
  id: string;
  alias: string;
  teamName: string;
}

type CrestTarget =
  | { kind: 'team'; teamId: string }
  | { kind: 'alias'; teamId: string; aliasId: string };

interface PendingCrest {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

export function TeamsPage() {
  usePageTitle('球队名称');
  const { state, setState } = useAppStore();
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const [aliasTeamId, setAliasTeamId] = useState<string | null>(null);
  const [aliasValue, setAliasValue] = useState('');
  const [aliasError, setAliasError] = useState<string | null>(null);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeError, setMergeError] = useState<string | null>(null);

  const [removingAlias, setRemovingAlias] = useState<AliasRemovalTarget | null>(null);

  const [crestTarget, setCrestTarget] = useState<CrestTarget | null>(null);
  const [crestPending, setCrestPending] = useState<PendingCrest | null>(null);
  const [crestError, setCrestError] = useState<string | null>(null);
  const [crestBusy, setCrestBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (crestPending) URL.revokeObjectURL(crestPending.previewUrl);
    };
  }, [crestPending]);

  const teams = useMemo(
    () =>
      state.teams
        .map((team) => ({
          team,
          count: teamMatchCount(state, team.id),
          aliases: teamAliasesFor(state, team.id),
        }))
        .sort((a, b) => {
          if (b.count !== a.count) return b.count - a.count;
          return a.team.name.localeCompare(b.team.name, 'zh-CN');
        }),
    [state],
  );
  const searchKey = normalizeName(query);
  const filteredTeams = searchKey
    ? teams.filter((item) =>
        [item.team.name, ...item.aliases.map((alias) => alias.alias)]
          .map(normalizeName)
          .some((name) => name.includes(searchKey)),
      )
    : teams;
  const aliasCount = state.teamAliases.length;
  const totalMatches = state.matches.length;

  const aliasTeam = aliasTeamId
    ? state.teams.find((team) => team.id === aliasTeamId)
    : undefined;
  const mergeSource = state.teams.find((team) => team.id === mergeSourceId);
  const mergeTarget = state.teams.find((team) => team.id === mergeTargetId);
  const mergeProblem =
    mergeSourceId && mergeTargetId
      ? validateTeamMerge(state, mergeSourceId, mergeTargetId)
      : null;
  const canMerge = Boolean(
    mergeSource && mergeTarget && mergeSourceId !== mergeTargetId && !mergeProblem,
  );
  const mergeSourceCount = mergeSource ? teamMatchCount(state, mergeSource.id) : 0;
  const mergeTargetCount = mergeTarget ? teamMatchCount(state, mergeTarget.id) : 0;
  const crestTeam = crestTarget
    ? state.teams.find((team) => team.id === crestTarget.teamId)
    : undefined;
  const crestAlias =
    crestTarget?.kind === 'alias'
      ? state.teamAliases.find((alias) => alias.id === crestTarget.aliasId)
      : undefined;
  const crestOwnId = crestTarget?.kind === 'alias' ? crestAlias?.crestId : crestTeam?.crestId;
  const crestPreviewId =
    crestTarget?.kind === 'alias' ? crestAlias?.crestId || crestTeam?.crestId : crestTeam?.crestId;
  const crestLabel = crestAlias?.alias || crestTeam?.name || '球队';
  const crestMaxMb = Math.round(CREST_MAX_INPUT_BYTES / 1024 / 1024);

  const openAliasModal = (teamId: string) => {
    setAliasTeamId(teamId);
    setAliasValue('');
    setAliasError(null);
    setMessage(null);
  };

  const closeAliasModal = () => {
    if (!aliasTeamId) return;
    setAliasTeamId(null);
    setAliasValue('');
    setAliasError(null);
  };

  const handleAddAlias = (event: FormEvent) => {
    event.preventDefault();
    if (!aliasTeam) return;
    const error = validateNewTeamAlias(state, aliasTeam.id, aliasValue);
    if (error) {
      setAliasError(error);
      return;
    }
    setState((prev) => addTeamAlias(prev, aliasTeam.id, aliasValue));
    setMessage({
      tone: 'success',
      text: `已为「${aliasTeam.name}」添加曾用名「${aliasValue.trim()}」。以后用这个名字录入比赛时，会自动归入该球队。`,
    });
    closeAliasModal();
  };

  const handleRemoveAlias = () => {
    if (!removingAlias) return;
    setState((prev) => removeTeamAlias(prev, removingAlias.id));
    setMessage({
      tone: 'success',
      text: `已移除「${removingAlias.teamName}」的曾用名「${removingAlias.alias}」。已有比赛仍保留当时的队名。`,
    });
    setRemovingAlias(null);
  };

  const openCrestModal = (target: CrestTarget) => {
    setCrestTarget(target);
    setCrestPending(null);
    setCrestError(null);
    setCrestBusy(false);
    setMessage(null);
  };

  const resetCrestModal = () => {
    setCrestTarget(null);
    setCrestPending(null);
    setCrestError(null);
    setCrestBusy(false);
  };

  const requestCloseCrestModal = () => {
    if (crestBusy) return;
    resetCrestModal();
  };

  const handleCrestFile = async (file: File) => {
    setCrestError(null);
    setCrestBusy(true);
    try {
      const processed = await processCrestImage(file);
      setCrestPending({
        ...processed,
        previewUrl: URL.createObjectURL(processed.blob),
      });
    } catch (error) {
      setCrestError(error instanceof Error ? error.message : '无法处理这张图片');
    } finally {
      setCrestBusy(false);
    }
  };

  const handleSaveCrest = async () => {
    if (!crestTarget || !crestPending || !crestTeam) return;
    const target = crestTarget;
    const teamName = crestTeam.name;
    const aliasName = crestAlias?.alias;
    setCrestBusy(true);
    setCrestError(null);
    try {
      const crestId = newId();
      await putCrestBlob(crestId, crestPending.blob);
      setState((prev) =>
        target.kind === 'team'
          ? setTeamCrest(prev, target.teamId, crestId)
          : setTeamAliasCrest(prev, target.aliasId, crestId),
      );
      setMessage({
        tone: 'success',
        text:
          target.kind === 'team'
            ? `已为「${teamName}」保存队徽。`
            : `已为曾用名「${aliasName}」保存曾用队徽。`,
      });
      resetCrestModal();
    } catch (error) {
      setCrestError(error instanceof Error ? `保存队徽失败：${error.message}` : '保存队徽失败，请重试');
      setCrestBusy(false);
    }
  };

  const handleRemoveCrest = () => {
    if (!crestTarget || !crestOwnId) return;
    const target = crestTarget;
    const teamName = crestTeam?.name;
    const aliasName = crestAlias?.alias;
    setState((prev) =>
      target.kind === 'team'
        ? setTeamCrest(prev, target.teamId, undefined)
        : setTeamAliasCrest(prev, target.aliasId, undefined),
    );
    setMessage({
      tone: 'success',
      text:
        target.kind === 'team'
          ? `已移除「${teamName}」的当前队徽。`
          : `已移除曾用名「${aliasName}」的曾用队徽，比赛会回退显示球队当前队徽。`,
    });
    resetCrestModal();
  };

  const openMergeModal = () => {
    setMergeSourceId('');
    setMergeTargetId('');
    setMergeError(null);
    setMergeOpen(true);
    setMessage(null);
  };

  const closeMergeModal = () => {
    setMergeOpen(false);
    setMergeSourceId('');
    setMergeTargetId('');
    setMergeError(null);
  };

  const handleMerge = () => {
    if (!mergeSource || !mergeTarget || !canMerge) return;
    try {
      setState((prev) => mergeTeams(prev, mergeSource.id, mergeTarget.id));
      setMessage({
        tone: 'success',
        text: `已合并：「${mergeSource.name}」的 ${mergeSourceCount} 场比赛归入「${mergeTarget.name}」，「${mergeSource.name}」已保留为曾用名。`,
      });
      closeMergeModal();
    } catch (error) {
      setMergeError(error instanceof Error ? error.message : '合并失败，请重试');
    }
  };

  return (
    <>
      <PageHeader
        backTo="/settings"
        backLabel="返回设置"
        eyebrow="TEAM IDENTITIES"
        title="球队名称"
        description="同一支球队在不同年份可能使用不同名字和队徽。合并球队或添加曾用名后，统计、筛选和球队数会按同一个身份计算；每场比赛仍保留当时记录的队名和对应队徽。"
        actions={
          teams.length >= 2 ? (
            <button type="button" onClick={openMergeModal} className="btn-primary">
              <ArrowLeftRight size={16} aria-hidden />
              合并球队
            </button>
          ) : null
        }
      />

      {message ? (
        <div className="mb-5">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card p-5">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>统计中的球队</span>
            <Users size={15} className="text-amber" aria-hidden />
          </div>
          <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">{teams.length}</p>
          <p className="mt-2 text-[11px] text-muted">合并后只保留一个统计身份</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>曾用名</span>
            <Check size={15} className="text-amber" aria-hidden />
          </div>
          <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">{aliasCount}</p>
          <p className="mt-2 text-[11px] text-muted">录入时可直接输入，自动归入球队</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>关联比赛</span>
            <ArrowRight size={15} className="text-amber" aria-hidden />
          </div>
          <p className="mt-2 font-display text-4xl font-semibold leading-none text-ink">{totalMatches}</p>
          <p className="mt-2 text-[11px] text-muted">历史比赛保留当时的队名</p>
        </div>
      </div>

      <Alert tone="info">
        <span className="font-medium">怎么使用？</span>{' '}
        如果过去两支“球队”其实是同一支球队在不同年份的名称，用「合并球队」把它们并成一个统计身份。
        合并后，旧名称会变成曾用名；以后在比赛里输入旧名称，也会自动归入保留的球队。
        每支球队和每个曾用名都可以上传自己的队徽，比赛比分会按当时记录的名称显示对应队徽。
      </Alert>

      {teams.length > 0 ? (
        <div className="card mt-5 flex items-center gap-2 p-2.5">
          <Search size={16} className="ml-2 shrink-0 text-muted" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索球队或曾用名…"
            aria-label="搜索球队或曾用名"
            className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-ink outline-none placeholder:text-muted/60"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
              aria-label="清空搜索"
            >
              <X size={14} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {teams.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={Users}
            title="还没有球队"
            description="先记录一场比赛，球队会自动出现在这里；之后就可以合并不同年份的名称或添加曾用名。"
            action={
              <Link to="/matches/new" className="btn-primary">
                <Plus size={16} aria-hidden />
                记录比赛
              </Link>
            }
          />
        </div>
      ) : filteredTeams.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={Search}
            title="没有找到对应的球队"
            description="试试球队当前名称或曾用名中的一部分。"
            action={
              <button type="button" className="btn-secondary" onClick={() => setQuery('')}>
                清空搜索
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredTeams.map(({ team, count, aliases }) => (
            <article key={team.id} className="card p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <TeamCrest
                    crestId={team.crestId}
                    fallbackName={team.name}
                    label={team.name}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <h2 className="break-words font-display text-2xl font-semibold leading-tight text-ink">
                      {team.name}
                    </h2>
                    <p className="mt-1.5 text-xs text-muted">
                      {count} 场比赛 · {aliases.length} 个曾用名
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => openCrestModal({ kind: 'team', teamId: team.id })}
                    aria-label={`为 ${team.name} 设置队徽`}
                    className="btn-secondary px-3 py-1.5 text-[11px]"
                  >
                    <ImagePlus size={13} aria-hidden />
                    队徽
                  </button>
                  <button
                    type="button"
                    onClick={() => openAliasModal(team.id)}
                    aria-label={`为 ${team.name} 添加曾用名`}
                    className="btn-secondary px-3 py-1.5 text-[11px]"
                  >
                    <Plus size={13} aria-hidden />
                    曾用名
                  </button>
                </div>
              </div>
              <div className="mt-4 border-t border-dashed border-line/80 pt-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  曾用名
                </p>
                {aliases.length > 0 ? (
                  <div className="space-y-2">
                    {aliases.map((alias) => (
                      <div
                        key={alias.id}
                        className="flex items-center gap-2 rounded-2xl border border-amber/20 bg-amber-soft/25 px-2.5 py-2"
                      >
                        <TeamCrest
                          crestId={alias.crestId || team.crestId}
                          fallbackName={team.name}
                          label={alias.alias}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#734a1e]">
                          {alias.alias}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openCrestModal({ kind: 'alias', teamId: team.id, aliasId: alias.id })
                          }
                          aria-label={`为 ${team.name} 的曾用名 ${alias.alias} 设置队徽`}
                          title="设置曾用队徽"
                          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium text-forest transition hover:bg-white/70"
                        >
                          <ImagePlus size={11} aria-hidden />
                          {alias.crestId ? '换队徽' : '队徽'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRemovingAlias({ id: alias.id, alias: alias.alias, teamName: team.name })
                          }
                          aria-label={`移除 ${team.name} 的曾用名 ${alias.alias}`}
                          title="移除此曾用名"
                          className="rounded-full p-1 text-[#734a1e]/60 transition hover:bg-white/60 hover:text-danger"
                        >
                          <X size={11} aria-hidden />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs leading-5 text-muted">还没有曾用名。</p>
                )}
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  以后录入比赛时输入曾用名，会自动归入这支球队；已有比赛仍显示当时记录的队名，
                  并优先显示曾用队徽（未设置时沿用当前队徽）。
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(aliasTeamId)}
        onClose={closeAliasModal}
        title="添加曾用名"
        description={aliasTeam ? `为「${aliasTeam.name}」添加在不同年份使用过的名称。` : undefined}
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={closeAliasModal}>
              取消
            </button>
            <button type="submit" form="team-alias-form" className="btn-primary">
              <Plus size={15} aria-hidden />
              添加曾用名
            </button>
          </>
        }
      >
        <form id="team-alias-form" onSubmit={handleAddAlias} className="space-y-3">
          <label className="block">
            <span className="field-label">曾用名 *</span>
            <input
              className={`field-input ${aliasError ? 'field-input-error' : ''}`}
              value={aliasValue}
              maxLength={100}
              autoFocus
              placeholder="例如：天津泰达"
              aria-invalid={Boolean(aliasError)}
              onChange={(event) => {
                setAliasValue(event.target.value);
                setAliasError(null);
              }}
            />
            <FieldError>{aliasError}</FieldError>
          </label>
          <p className="text-[11px] leading-5 text-muted">
            以后在比赛里输入这个名称，会自动归入「{aliasTeam?.name}」。曾用名不会改变已有比赛上记录的队名。
          </p>
        </form>
      </Modal>

      <Modal
        open={Boolean(crestTarget)}
        onClose={requestCloseCrestModal}
        title={crestTarget?.kind === 'alias' ? '曾用队徽' : '球队队徽'}
        description={
          crestTarget?.kind === 'alias'
            ? `为曾用名「${crestAlias?.alias || ''}」设置旧队徽。用这个名称记录的比赛会优先显示它；不设置时沿用「${crestTeam?.name || ''}」的当前队徽。`
            : `为「${crestTeam?.name || ''}」设置当前队徽，会显示在比分牌、比赛卡片和球队页面中。`
        }
        size="md"
        footer={
          crestTarget ? (
            <>
              {crestOwnId ? (
                <button
                  type="button"
                  className="btn-ghost mr-auto text-danger hover:bg-danger/5"
                  onClick={handleRemoveCrest}
                  disabled={crestBusy}
                >
                  <Trash2 size={14} aria-hidden />
                  移除队徽
                </button>
              ) : null}
              <button
                type="button"
                className="btn-secondary"
                onClick={requestCloseCrestModal}
                disabled={crestBusy}
              >
                取消
              </button>
              <button
                type="submit"
                form="team-crest-form"
                className="btn-primary"
                disabled={!crestPending || crestBusy}
              >
                {crestBusy ? <Spinner /> : <ImagePlus size={15} aria-hidden />}
                {crestBusy ? '正在保存…' : '保存队徽'}
              </button>
            </>
          ) : null
        }
      >
        {crestTarget && crestTeam ? (
          <form
            id="team-crest-form"
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSaveCrest();
            }}
          >
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-paper/30 px-4 py-6 text-center">
              <TeamCrest
                crestId={crestPreviewId}
                previewUrl={crestPending?.previewUrl}
                fallbackName={crestTeam.name}
                label={crestLabel}
                size="xl"
              />
              <div>
                <p className="text-sm font-medium text-ink">{crestLabel}</p>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  {crestPending
                    ? '新队徽预览，保存后生效。'
                    : crestTarget.kind === 'alias' && !crestAlias?.crestId
                      ? crestTeam.crestId
                        ? '尚未设置曾用队徽，当前显示球队当前队徽。'
                        : '尚未设置曾用队徽。'
                      : crestOwnId
                        ? '当前队徽'
                        : '尚未设置队徽。'}
                </p>
              </div>
            </div>

            <div>
              <input
                id="crest-file-input"
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={crestBusy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleCrestFile(file);
                  event.target.value = '';
                }}
              />
              <label
                htmlFor="crest-file-input"
                className={`btn-secondary inline-flex cursor-pointer px-4 py-2.5 ${
                  crestBusy ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {crestBusy ? <Spinner /> : <ImagePlus size={15} aria-hidden />}
                {crestBusy ? '正在处理图片…' : crestPending || crestOwnId ? '更换图片' : '选择图片'}
              </label>
              <p className="mt-2 text-[11px] leading-5 text-muted">
                支持 PNG、JPG、WebP、SVG 等图片，单张不超过 {crestMaxMb}MB。
                会自动压缩到 512px 内并保留透明背景，建议使用透明底 PNG；图片只保存在当前浏览器。
              </p>
            </div>

            {crestError ? <Alert tone="danger">{crestError}</Alert> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={mergeOpen}
        onClose={closeMergeModal}
        title="合并球队"
        description="把对同一支球队的不同年份名称合并成一个统计身份。球队和曾用名不会丢失。"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={closeMergeModal}>
              取消
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleMerge}
              disabled={!canMerge}
            >
              <ArrowLeftRight size={15} aria-hidden />
              确认合并
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="warning">
            合并前建议先在设置中导出 JSON 备份。合并没有一键撤销按钮；如果记录把这两支球队写成了对手，需要先修正那些比赛，否则无法合并。
          </Alert>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">被合并的球队（名称会变成曾用名）</span>
              <select
                className="field-input"
                value={mergeSourceId}
                onChange={(event) => {
                  setMergeSourceId(event.target.value);
                  setMergeError(null);
                }}
              >
                <option value="">选择一支球队</option>
                {teams.map(({ team, count }) => (
                  <option key={team.id} value={team.id}>
                    {team.name}（{count} 场）
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">保留的球队（统计归入这支球队）</span>
              <select
                className="field-input"
                value={mergeTargetId}
                onChange={(event) => {
                  setMergeTargetId(event.target.value);
                  setMergeError(null);
                }}
              >
                <option value="">选择一支球队</option>
                {teams.map(({ team, count }) => (
                  <option key={team.id} value={team.id}>
                    {team.name}（{count} 场）
                  </option>
                ))}
              </select>
            </label>
          </div>

          {mergeProblem ? (
            <Alert tone="danger">
              <TriangleAlert size={15} className="mr-1 inline" aria-hidden />
              {mergeProblem}
            </Alert>
          ) : null}
          {mergeError ? <Alert tone="danger">{mergeError}</Alert> : null}

          {mergeSource && mergeTarget && mergeSourceId !== mergeTargetId && !mergeProblem ? (
            <div className="rounded-2xl border border-forest/15 bg-moss/30 p-4 text-xs leading-6 text-ink-soft">
              <p className="font-medium text-ink">合并预览</p>
              <p className="mt-1">
                「{mergeSource.name}」的 {mergeSourceCount} 场比赛将归入「{mergeTarget.name}」；
                合并后「{mergeTarget.name}」共 {mergeSourceCount + mergeTargetCount} 场比赛。
              </p>
              <p className="mt-1">
                「{mergeSource.name}」以及它的 {teamAliasesFor(state, mergeSource.id).length} 个曾用名会成为「
                {mergeTarget.name}」的曾用名；历史比赛仍显示当时记录的队名。
              </p>
              {mergeSource.crestId || teamAliasesFor(state, mergeSource.id).some((alias) => alias.crestId) ? (
                <p className="mt-1">被合并球队的队徽会保留为对应曾用名的曾用队徽，不会被丢弃。</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(removingAlias)}
        onClose={() => setRemovingAlias(null)}
        onConfirm={handleRemoveAlias}
        title="移除这个曾用名？"
        description={
          removingAlias
            ? `移除「${removingAlias.teamName}」的曾用名「${removingAlias.alias}」后，新录入比赛输入这个名称时不再自动归入该球队；已经记录的比赛仍显示当时的队名。`
            : undefined
        }
        confirmLabel="移除曾用名"
        tone="danger"
      />
    </>
  );
}
