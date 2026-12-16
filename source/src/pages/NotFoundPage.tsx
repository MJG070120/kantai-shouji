import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { EmptyState } from '../components/ui';

export function NotFoundPage() {
  usePageTitle('页面不存在');
  return (
    <div className="mx-auto max-w-2xl py-10">
      <EmptyState
        icon={Compass}
        title="这条看台通道不存在"
        description="你访问的页面可能已经移动。回到首页，或者去看看已经记录的比赛。"
        action={
          <>
            <Link to="/" className="btn-primary">
              回到总览
            </Link>
            <Link to="/matches" className="btn-secondary">
              查看比赛
            </Link>
          </>
        }
      />
    </div>
  );
}
