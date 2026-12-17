import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CircleCheck,
  CloudUpload,
  Database,
  FileJson,
  FileSpreadsheet,
  HardDriveDownload,
  Info,
  Settings2,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Users,
} from 'lucide-react';
import type { AppState, BackupBundle } from '../types';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import {
  buildBackupBundle,
  buildCsv,
  mergeBackup,
  mergePreviewCounts,
  parseBackupText,
  replaceFromBackup,
} from '../lib/backup';
import {
  clearAllData,
  getStorageEstimate,
  putCrestBlobs,
  putPhotoBlobs,
} from '../lib/db';
import { createDefaultState } from '../lib/defaults';
import { dataUrlToBlob } from '../lib/photos';
import { getBackupReminder } from '../lib/reminder';
import {
  CURRENCY_OPTIONS,
} from '../lib/constants';
import {
  downloadBlob,
  fileStamp,
  formatDateTime,
  nowIso,
} from '../lib/utils';
import {
  Alert,
  ConfirmDialog,
  Modal,
  PageHeader,
  Spinner,
} from '../components/ui';

function SettingsSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Settings2;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-moss/70 text-forest">
          <Icon size={19} aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-[22px] font-semibold leading-tight text-ink">{title}</h2>
          {description ? <p className="mt-1.5 text-xs leading-5 text-muted">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

type ImportMode = 'merge' | 'replace';
type ActionMessage = { tone: 'success' | 'warning' | 'danger' | 'info'; text: string };

export function SettingsPage() {
  usePageTitle('设置与备份');
  const { state, setState } = useAppStore();
  const [actionMessage, setActionMessage] = useState<ActionMessage | null>(null);
  const [exportingJson, setExportingJson] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importBundle, setImportBundle] = useState<BackupBundle | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [importParsing, setImportParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reminder = getBackupReminder(state.settings);
  const photoCount = state.matches.reduce((sum, match) => sum + match.photos.length, 0);

  useEffect(() => {
    const refresh = () => {
      void getStorageEstimate().then(setEstimate);
    };
    refresh();
  }, [state.matches.length, photoCount]);

  const updateSettings = (patch: Partial<AppState['settings']>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    setActionMessage(null);
    try {
      const { bundle, missingPhotos, missingCrests } = await buildBackupBundle(state);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      downloadBlob(`看台手记-备份-${fileStamp()}.json`, blob);
      updateSettings({ lastBackupAt: nowIso() });
      const missingParts: string[] = [];
      if (missingPhotos > 0) missingParts.push(`${missingPhotos} 张照片`);
      if (missingCrests > 0) missingParts.push(`${missingCrests} 个队徽`);
      setActionMessage({
        tone: missingParts.length > 0 ? 'warning' : 'success',
        text:
          missingParts.length > 0
            ? `JSON 已导出，但有 ${missingParts.join('、')}的本地文件缺失，未包含在备份中。`
            : `JSON 备份已导出：${state.matches.length} 场比赛，${photoCount} 张照片。`,
      });
    } catch (error) {
      setActionMessage({
        tone: 'danger',
        text: `导出 JSON 失败：${error instanceof Error ? error.message : '未知错误'}`,
      });
    } finally {
      setExportingJson(false);
    }
  };

  const handleExportCsv = () => {
    setExportingCsv(true);
    setActionMessage(null);
    try {
      const csv = buildCsv(state);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      downloadBlob(`看台手记-比赛-${fileStamp()}.csv`, blob);
      setActionMessage({
        tone: 'success',
        text: 'CSV 已导出。它适合用表格软件查看，不包含照片，也不能重新导入；完整备份请用 JSON。',
      });
    } catch (error) {
      setActionMessage({
        tone: 'danger',
        text: `导出 CSV 失败：${error instanceof Error ? error.message : '未知错误'}`,
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const resetImportDialog = () => {
    setImportDialogOpen(false);
    setImportBundle(null);
    setImportErrors([]);
    setImportWarnings([]);
    setImportMode('merge');
    setReplaceConfirmed(false);
    setImportParsing(false);
    setImporting(false);
  };

  const handleImportFile = async (file: File) => {
    resetImportDialog();
    setImportDialogOpen(true);
    setImportParsing(true);
    if (file.size > 300 * 1024 * 1024) {
      setImportErrors(['文件超过 300MB，浏览器可能无法安全处理。请拆分备份后再试。']);
      setImportParsing(false);
      return;
    }
    try {
      const text = await file.text();
      const result = parseBackupText(text);
      setImportWarnings(result.warnings);
      if (!result.bundle) {
        setImportErrors(result.errors);
      } else {
        setImportBundle(result.bundle);
      }
    } catch (error) {
      setImportErrors([
        `读取文件失败：${error instanceof Error ? error.message : '未知错误'}`,
      ]);
    } finally {
      setImportParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importBundle) return;
    if (importMode === 'replace' && !replaceConfirmed) return;
    setImporting(true);
    try {
      const currentState = state;
      if (importMode === 'replace') {
        const blobs = importBundle.photoFiles.map((file) => ({
          id: file.id,
          blob: dataUrlToBlob(file.dataUrl),
        }));
        await putPhotoBlobs(blobs);
        const crestBlobs = importBundle.crestFiles.map((file) => ({
          id: file.id,
          blob: dataUrlToBlob(file.dataUrl),
        }));
        await putCrestBlobs(crestBlobs);
        setState(replaceFromBackup(importBundle));
        setActionMessage({
          tone: 'success',
          text: `已用备份覆盖当前数据：${importBundle.data.matches.length} 场比赛。`,
        });
      } else {
        const outcome = mergeBackup(currentState, importBundle);
        const currentMatchIds = new Set(currentState.matches.map((match) => match.id));
        const acceptedPhotoIds = new Set(
          outcome.state.matches
            .filter((match) => !currentMatchIds.has(match.id))
            .flatMap((match) => match.photos.map((photo) => photo.id)),
        );
        const blobs = importBundle.photoFiles
          .filter((file) => acceptedPhotoIds.has(file.id))
          .map((file) => ({ id: file.id, blob: dataUrlToBlob(file.dataUrl) }));
        await putPhotoBlobs(blobs);
        const crestBlobs = outcome.crestFiles.map((file) => ({
          id: file.id,
          blob: dataUrlToBlob(file.dataUrl),
        }));
        await putCrestBlobs(crestBlobs);
        setState(outcome.state);
        setActionMessage({
          tone: 'success',
          text:
            `合并导入完成：新增 ${outcome.addedMatches} 场，跳过 ${outcome.skippedMatches} 场已存在的比赛。` +
            (outcome.warnings.length > 0 ? ` ${outcome.warnings.length} 条提示，详见导入结果。` : ''),
        });
      }
      resetImportDialog();
    } catch (error) {
      setImportErrors([
        `导入失败，未改动现有数据：${error instanceof Error ? error.message : '未知错误'}`,
      ]);
      setImporting(false);
    }
  };

  const handleClearAll = async () => {
    setClearing(true);
    try {
      await clearAllData();
      setState(createDefaultState());
      setClearOpen(false);
      setActionMessage({ tone: 'success', text: '已清空当前浏览器中的全部比赛、照片和设置。' });
    } catch (error) {
      setActionMessage({
        tone: 'danger',
        text: `清空失败：${error instanceof Error ? error.message : '未知错误'}`,
      });
    } finally {
      setClearing(false);
    }
  };

  const mergeCounts = importBundle ? mergePreviewCounts(state, importBundle) : null;
  const reminderOptions = Array.from(
    new Set([7, 14, 30, 60, 90, 180, 365, state.settings.backupReminderDays]),
  ).sort((a, b) => a - b);

  return (
    <>
      <PageHeader
        eyebrow="LOCAL & PRIVATE"
        title="设置与备份"
        description="偏好设置、数据导入导出与本地存储管理。这里没有账号，也没有云端同步。"
        actions={
          <span className="chip border-leaf/25 bg-moss/45 text-forest">
            <ShieldCheck size={12} aria-hidden />
            仅存于此浏览器
          </span>
        }
      />

      {actionMessage ? (
        <div className="mb-5">
          <Alert tone={actionMessage.tone}>{actionMessage.text}</Alert>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <div className="min-w-0 space-y-5">
          <SettingsSection
            icon={HardDriveDownload}
            title="备份与导入导出"
            description="JSON 是完整备份，包含比赛、事件和照片；CSV 适合在表格里查看。"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                disabled={exportingJson}
                className="group flex items-start gap-3 rounded-2xl border border-forest/25 bg-forest px-4 py-4 text-left text-paper transition hover:bg-forest-deep disabled:opacity-60"
              >
                <FileJson size={21} className="mt-0.5 shrink-0 text-amber" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    {exportingJson ? '正在打包备份…' : '导出 JSON 备份'}
                  </span>
                  <span className="mt-1 block text-[11px] leading-5 text-paper/55">
                    含比赛、事件、全部照片数据
                  </span>
                </span>
                {exportingJson ? <Spinner className="ml-auto mt-1 shrink-0" /> : null}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exportingCsv}
                className="group flex items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-4 text-left transition hover:border-forest/25 hover:bg-white disabled:opacity-60"
              >
                <FileSpreadsheet size={21} className="mt-0.5 shrink-0 text-amber" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {exportingCsv ? '正在生成 CSV…' : '导出 CSV 表格'}
                  </span>
                  <span className="mt-1 block text-[11px] leading-5 text-muted">
                    每场比赛一行，可用表格软件打开
                  </span>
                </span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                ref={fileInputRef}
                id="import-json-input"
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleImportFile(file);
                  event.target.value = '';
                }}
              />
              <label
                htmlFor="import-json-input"
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-4 text-left transition hover:border-forest/25 hover:bg-white"
              >
                <CloudUpload size={21} className="mt-0.5 shrink-0 text-amber" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">导入 JSON 备份</span>
                  <span className="mt-1 block text-[11px] leading-5 text-muted">
                    先校验和预览，再选择合并或覆盖
                  </span>
                </span>
              </label>
              <div className="rounded-2xl border border-line/70 bg-paper/30 px-4 py-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  上次 JSON 备份
                </p>
                <p className="mt-1.5 text-sm font-medium text-ink">
                  {state.settings.lastBackupAt ? formatDateTime(state.settings.lastBackupAt) : '尚未备份'}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  {reminder.level === 'never'
                    ? '建议现在导出一份，避免浏览器数据被清理后无法找回。'
                    : reminder.level === 'overdue'
                      ? `已经 ${reminder.daysSince} 天没有备份，超过了你设置的 ${state.settings.backupReminderDays} 天提醒间隔。`
                      : `距离提醒还有 ${reminder.daysUntilDue} 天。`}
                </p>
              </div>
            </div>
            <p className="mt-4 text-[11px] leading-5 text-muted">
              JSON 备份包含照片数据，因此文件会比较大。CSV 不包含照片，也不支持重新导入。
              备份文件包含你所有的比赛笔记，请只保存在自己信任的地方。
            </p>
          </SettingsSection>

          <SettingsSection
            icon={Settings2}
            title="显示偏好"
            description="这里的更改会自动保存到当前浏览器。"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">比赛列表默认视图</span>
                <select
                  className="field-input"
                  value={state.settings.defaultView}
                  onChange={(event) =>
                    updateSettings({ defaultView: event.target.value as AppState['settings']['defaultView'] })
                  }
                >
                  <option value="cards">卡片视图</option>
                  <option value="table">表格视图</option>
                </select>
              </label>
              <label className="block">
                <span className="field-label">新比赛默认货币</span>
                <select
                  className="field-input"
                  value={state.settings.defaultCurrency}
                  onChange={(event) => updateSettings({ defaultCurrency: event.target.value })}
                >
                  {CURRENCY_OPTIONS.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">备份提醒间隔</span>
                <select
                  className="field-input"
                  value={state.settings.backupReminderDays}
                  onChange={(event) => updateSettings({ backupReminderDays: Number(event.target.value) })}
                >
                  {reminderOptions.map((days) => (
                    <option key={days} value={days}>
                      每 {days} 天提醒一次
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-5 text-muted">
                  超过间隔没有导出 JSON 备份时，首页和设置页会出现提醒。不会发送任何通知。
                </p>
              </label>
            </div>
          </SettingsSection>

          <SettingsSection
            icon={Users}
            title="球队名称"
            description="同一支球队在不同年份可能使用不同名字，也可能使用不同队徽。"
          >
            <p className="text-sm leading-6 text-ink-soft">
              合并球队或添加曾用名后，统计、筛选和独立球队数会按同一个球队身份计算；
              每场比赛仍保留当时记录的队名，并可展示对应的球队队徽或曾用队徽。
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-paper/30 px-4 py-3.5">
              <p className="text-xs text-muted">
                当前有 <span className="font-semibold text-ink">{state.teams.length}</span> 支球队、
                <span className="font-semibold text-ink">{state.teamAliases.length}</span> 个曾用名
              </p>
              <Link to="/teams" className="btn-secondary px-3.5 py-2 text-xs">
                管理球队名称
                <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
          </SettingsSection>
        </div>

        <aside className="min-w-0 space-y-5">
          <SettingsSection
            icon={Database}
            title="本地数据"
            description="所有内容保存在此浏览器的 IndexedDB 中，不会上传到 GitHub。"
          >
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div className="rounded-2xl bg-paper/35 px-3.5 py-3">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-muted">比赛</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-ink">{state.matches.length}</dd>
              </div>
              <div className="rounded-2xl bg-paper/35 px-3.5 py-3">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-muted">照片</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-ink">{photoCount}</dd>
              </div>
              <div className="rounded-2xl bg-paper/35 px-3.5 py-3">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-muted">球队</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-ink">{state.teams.length}</dd>
              </div>
              <div className="rounded-2xl bg-paper/35 px-3.5 py-3">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-muted">球场 / 赛事</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-ink">
                  {state.venues.length} / {state.competitions.length}
                </dd>
              </div>
            </dl>
            <div className="mt-4 rounded-2xl border border-line/70 px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>浏览器占用空间</span>
                <span className="tabular-nums">
                  {formatBytes(estimate.usage)}
                  {estimate.quota ? ` / ${formatBytes(estimate.quota)}` : ''}
                </span>
              </div>
              {estimate.usage !== undefined && estimate.quota ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-deep/70">
                  <div
                    className="h-full rounded-full bg-leaf/70"
                    style={{ width: `${Math.min(100, Math.max(1, (estimate.usage / estimate.quota) * 100))}%` }}
                  />
                </div>
              ) : null}
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted">
              数据属于当前浏览器配置文件下的当前网址。清除浏览器网站数据、使用无痕模式或更换浏览器/域名，
              都可能导致看不到原来的记录。请定期导出 JSON。
            </p>
          </SettingsSection>

          <SettingsSection
            icon={Info}
            title="关于这个版本"
            description="一个独立的个人工具，不做社交，也不主动联网。"
          >
            <ul className="space-y-2.5 text-xs leading-5 text-muted">
              {[
                '纯手动录入，没有自动赛况获取或网络请求',
                '视觉、文案与图标均为独立设计；仅使用 lucide 通用图标',
                '字体使用本机系统字体，不加载 Google Fonts',
                '照片在浏览器内压缩并移除 EXIF/GPS 后保存',
                'GitHub Pages 只托管页面代码，不接收你的比赛和照片',
                '手机和电脑的数据不会自动同步，需通过 JSON 导入导出',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CircleCheck size={14} className="mt-0.5 shrink-0 text-leaf" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </SettingsSection>

          <section className="rounded-3xl border border-danger/20 bg-[#fbf1ee] p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger/10 text-danger">
                <Trash2 size={17} aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">清空全部数据</h2>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  删除当前浏览器中的全部比赛、照片和设置，且无法撤销。建议先导出 JSON 备份。
                </p>
                <button
                  type="button"
                  onClick={() => setClearOpen(true)}
                  className="mt-3 rounded-full border border-danger/25 px-3.5 py-2 text-xs font-medium text-danger transition hover:bg-danger hover:text-white"
                >
                  清空数据
                </button>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={importDialogOpen}
        onClose={() => {
          if (!importing) resetImportDialog();
        }}
        title={
          importParsing
            ? '正在校验备份文件'
            : importErrors.length > 0
              ? '导入校验未通过'
              : importBundle
                ? '导入预览'
                : '导入 JSON 备份'
        }
        description={
          importBundle
            ? '校验通过。导入前请确认数据范围和导入方式。'
            : importParsing
              ? '正在读取并检查字段、引用关系和图片数据…'
              : undefined
        }
        size="lg"
        footer={
          importBundle && importErrors.length === 0 ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={resetImportDialog}
                disabled={importing}
              >
                取消
              </button>
              <button
                type="button"
                className={importMode === 'replace' ? 'btn-danger' : 'btn-primary'}
                onClick={() => void handleConfirmImport()}
                disabled={
                  importing || (importMode === 'replace' && !replaceConfirmed)
                }
              >
                {importing
                  ? '正在导入…'
                  : importMode === 'replace'
                    ? '覆盖当前数据'
                    : '合并导入'}
              </button>
            </>
          ) : (
            <button type="button" className="btn-secondary" onClick={resetImportDialog}>
              关闭
            </button>
          )
        }
      >
        {importParsing ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-muted">
            <Spinner className="h-6 w-6" />
            正在读取备份内容…
          </div>
        ) : importErrors.length > 0 ? (
          <div>
            <Alert tone="danger">
              未写入任何数据。请根据下方提示修正文件，或重新导出备份。
            </Alert>
            <ul className="mt-3 max-h-72 space-y-1.5 overflow-auto rounded-2xl border border-line/70 bg-paper/25 p-3.5 text-xs leading-5 text-ink-soft">
              {importErrors.map((error, index) => (
                <li key={`${error}-${index}`} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-danger" aria-hidden />
                  {error}
                </li>
              ))}
            </ul>
            {importWarnings.length > 0 ? (
              <p className="mt-3 text-[11px] leading-5 text-muted">
                另有 {importWarnings.length} 条警告。
              </p>
            ) : null}
          </div>
        ) : importBundle && mergeCounts ? (
          <div className="space-y-4">
            {importWarnings.length > 0 ? (
              <Alert tone="warning">
                校验通过，但有 {importWarnings.length} 条提示：
                <span className="mt-1 block text-[11px]">
                  {importWarnings.slice(0, 3).join('；')}
                  {importWarnings.length > 3 ? '…' : ''}
                </span>
              </Alert>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {[
                ['比赛', importBundle.data.matches.length],
                ['球队', importBundle.data.teams.length],
                ['赛事', importBundle.data.competitions.length],
                ['球场', importBundle.data.venues.length],
                ['照片', importBundle.photoFiles.length],
                ['队徽', importBundle.crestFiles.length],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-paper/35 px-3 py-3 text-center">
                  <p className="font-display text-2xl font-semibold leading-none text-ink">{value}</p>
                  <p className="mt-1.5 text-[10px] text-muted">{label}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-5 text-muted">
              导出时间：{formatDateTime(importBundle.exportedAt)} · 备份格式版本{' '}
              {importBundle.version}
            </p>

            <div className="space-y-2.5" role="radiogroup" aria-label="导入方式">
              <button
                type="button"
                role="radio"
                aria-checked={importMode === 'merge'}
                onClick={() => setImportMode('merge')}
                className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                  importMode === 'merge'
                    ? 'border-forest/40 bg-moss/30'
                    : 'border-line/75 bg-surface hover:border-forest/20'
                }`}
                aria-pressed={importMode === 'merge'}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    importMode === 'merge' ? 'border-forest bg-forest text-paper' : 'border-line'
                  }`}
                >
                  {importMode === 'merge' ? <Check size={11} aria-hidden /> : null}
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">合并导入（推荐）</span>
                  <span className="mt-1 block text-[11px] leading-5 text-muted">
                    保留当前数据。新增 {mergeCounts.newMatches} 场、跳过 {mergeCounts.existingMatches}{' '}
                    场已存在的比赛；球队、赛事、球场按需补充。当前偏好设置不变。
                  </span>
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={importMode === 'replace'}
                onClick={() => setImportMode('replace')}
                className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                  importMode === 'replace'
                    ? 'border-danger/40 bg-[#fbefec]'
                    : 'border-line/75 bg-surface hover:border-danger/20'
                }`}
                aria-pressed={importMode === 'replace'}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    importMode === 'replace' ? 'border-danger bg-danger text-white' : 'border-line'
                  }`}
                >
                  {importMode === 'replace' ? <Check size={11} aria-hidden /> : null}
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">覆盖当前数据</span>
                  <span className="mt-1 block text-[11px] leading-5 text-muted">
                    用备份中的 {importBundle.data.matches.length}{' '}
                    场比赛、照片和设置替换当前浏览器里的全部数据。适用于换设备恢复或回滚。
                  </span>
                </span>
              </button>
            </div>

            {importMode === 'replace' ? (
              <div className="rounded-2xl border border-danger/25 bg-[#fbf1ee] p-4">
                <div className="flex items-start gap-2.5 text-xs leading-5 text-danger">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
                  当前浏览器中的数据会被完全替换，无法撤销。建议先取消并导出一份当前备份。
                </div>
                <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs text-ink-soft">
                  <input
                    type="checkbox"
                    checked={replaceConfirmed}
                    onChange={(event) => setReplaceConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#a13d33]"
                  />
                  我确认覆盖当前全部数据，并且已经了解此操作无法撤销。
                </label>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="py-6 text-sm text-muted">没有可预览的内容。</div>
        )}
      </Modal>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => {
          if (!clearing) setClearOpen(false);
        }}
        onConfirm={handleClearAll}
        title="清空全部本地数据？"
        description="当前浏览器里的所有比赛、事件、照片和偏好设置都会被删除，无法恢复。如果还需要这些记录，请先取消并导出 JSON 备份。"
        confirmLabel="确认清空"
        tone="danger"
        busy={clearing}
      />
    </>
  );
}
