import { Pencil } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { PageHeader } from '../components/ui';
import { MatchForm } from '../components/MatchForm';

export function NewMatchPage() {
  usePageTitle('添加比赛');
  return (
    <>
      <PageHeader
        backTo="/matches"
        backLabel="返回比赛列表"
        eyebrow="MANUAL ENTRY"
        title="添加现场比赛"
        description="六块内容按你的节奏填写：信息、比分、球场、个人体验、事件和照片。只有日期、主客队是必填，其余可以之后慢慢补全。"
        actions={
          <span className="chip border-leaf/25 bg-moss/45 text-forest">
            <Pencil size={12} aria-hidden />
            纯手动录入
          </span>
        }
      />
      <MatchForm />
    </>
  );
}
