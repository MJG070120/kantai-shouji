import { Link, useParams } from 'react-router-dom';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAppStore } from '../store/AppStore';
import { PageHeader, EmptyState } from '../components/ui';
import { MatchForm } from '../components/MatchForm';

export function EditMatchPage() {
  usePageTitle('编辑比赛');
  const { matchId } = useParams();
  const { state } = useAppStore();
  const match = state.matches.find((item) => item.id === matchId);

  if (!match) {
    return (
      <>
        <PageHeader
          backTo="/matches"
          backLabel="返回比赛列表"
          eyebrow="MATCH NOT FOUND"
          title="找不到这场比赛"
        />
        <EmptyState
          title="这场比赛可能已经被删除"
          description="它可能已经从当前浏览器中删除，或者这个地址不属于本机上的比赛记录。"
          action={
            <Link to="/matches" className="btn-primary">
              查看所有比赛
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        backTo={`/matches/${match.id}`}
        backLabel="返回比赛详情"
        eyebrow="EDIT MATCH"
        title="编辑比赛记录"
        description="修改后保存，仪表盘和列表会立即按最新内容重新统计。"
      />
      <MatchForm key={match.id} existing={match} />
    </>
  );
}
