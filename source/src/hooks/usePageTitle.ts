import { useEffect } from 'react';
import { APP_NAME } from '../lib/constants';

export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : `${APP_NAME} · 我的现场观赛记录`;
  }, [title]);
}
