import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { AppState } from '../types';
import { loadState, pruneCrestBlobs, prunePhotoBlobs, saveState } from '../lib/db';
import { createDefaultState, DEFAULT_SETTINGS } from '../lib/defaults';
import { backfillTeamNameSnapshots } from '../lib/teams';

interface AppStoreValue {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  storageError: string | null;
  clearStorageError: () => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

function normalizeLoadedState(raw: AppState): AppState {
  if (!raw || raw.schemaVersion !== 1 || !Array.isArray(raw.matches)) {
    return createDefaultState();
  }
  return backfillTeamNameSnapshots({
    ...createDefaultState(),
    ...raw,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    teams: raw.teams || [],
    teamAliases: raw.teamAliases || [],
    competitions: raw.competitions || [],
    venues: raw.venues || [],
    matches: raw.matches || [],
  });
}

let loadingStatePromise: Promise<AppState> | null = null;
function loadInitialState(): Promise<AppState> {
  if (!loadingStatePromise) {
    loadingStatePromise = (async () => {
      const stored = await loadState();
      return stored ? normalizeLoadedState(stored) : createDefaultState();
    })();
  }
  return loadingStatePromise;
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setRawState] = useState<AppState | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const setState = useCallback<Dispatch<SetStateAction<AppState>>>((action) => {
    setRawState((prev) => {
      if (!prev) return prev;
      return typeof action === 'function' ? (action as (previous: AppState) => AppState)(prev) : action;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadInitialState()
      .then((loaded) => {
        if (!cancelled) setRawState(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFatalError(error instanceof Error ? error.message : '无法读取本地数据');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    saveState(state).catch((error: unknown) => {
      setStorageError(
        `保存到浏览器本地数据库失败：${error instanceof Error ? error.message : '未知错误'}`,
      );
    });
    const keep = new Set<string>();
    for (const match of state.matches) {
      for (const photo of match.photos) keep.add(photo.id);
    }
    prunePhotoBlobs(keep).catch(() => undefined);
    const keepCrests = new Set<string>();
    for (const team of state.teams) {
      if (team.crestId) keepCrests.add(team.crestId);
    }
    for (const alias of state.teamAliases) {
      if (alias.crestId) keepCrests.add(alias.crestId);
    }
    pruneCrestBlobs(keepCrests).catch(() => undefined);
  }, [state]);

  const value = useMemo<AppStoreValue | null>(() => {
    if (!state) return null;
    return {
      state,
      setState,
      storageError,
      clearStorageError: () => setStorageError(null),
    };
  }, [state, storageError]);

  if (fatalError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-sm">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-amber">看台手记</p>
          <h1 className="text-xl font-semibold text-ink">无法打开本地数据</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{fatalError}</p>
          <p className="mt-4 text-sm leading-6 text-muted">
            请确认浏览器没有禁用本地存储，并关闭无痕/隐私模式后重试。如果你之前导出过 JSON
            备份，可以在其他浏览器中导入恢复。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-forest px-5 py-2.5 text-sm font-medium text-paper transition hover:bg-forest-deep"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }

  if (!value) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-forest text-2xl text-paper shadow-lg shadow-forest/20">
            <span className="font-display">看</span>
          </div>
          <p className="mt-4 text-sm tracking-[0.22em] text-muted">正在打开你的看台手记…</p>
        </div>
      </div>
    );
  }

  return (
    <AppStoreContext.Provider value={value}>
      {storageError ? (
        <div className="fixed left-1/2 top-4 z-[100] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-2xl border border-amber/30 bg-[#FFF8EA] px-4 py-3 text-sm text-ink shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <span>{storageError}</span>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              className="shrink-0 text-xs font-medium text-forest underline-offset-4 hover:underline"
            >
              知道了
            </button>
          </div>
        </div>
      ) : null}
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreValue {
  const value = useContext(AppStoreContext);
  if (!value) throw new Error('useAppStore must be used inside AppStoreProvider');
  return value;
}
