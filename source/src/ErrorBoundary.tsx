import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message?: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, message: error instanceof Error ? error.message : '页面渲染出错' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('页面渲染出错', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-paper px-5 py-10">
          <div className="card max-w-lg p-7 text-center">
            <p className="eyebrow mb-3">SOMETHING WENT WRONG</p>
            <h1 className="font-display text-3xl font-semibold text-ink">页面暂时出了点问题</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              你的比赛和照片仍保存在当前浏览器里。可以先刷新页面重试；如果仍然无法打开，请换一个浏览器。
            </p>
            {this.state.message ? (
              <p className="mt-4 rounded-xl bg-paper/45 px-3 py-2 text-left text-[11px] leading-5 text-muted">
                {this.state.message}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
                刷新页面
              </button>
              <a href={import.meta.env.BASE_URL} className="btn-secondary">
                回到应用首页
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
