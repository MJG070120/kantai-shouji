import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartNoAxesColumn, ChartPie } from 'lucide-react';
import type { NameCount } from '../lib/stats';

const TOOLTIP_STYLE = {
  border: '1px solid #dfd5c4',
  borderRadius: 14,
  background: '#fcfaf5',
  boxShadow: '0 16px 36px -24px rgba(27,42,35,0.45)',
  padding: '10px 12px',
  fontSize: 12,
  color: '#1b2a23',
};

function ChartTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { name?: string; value?: number; payload?: { name?: string; count?: number } }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0];
  const name = first?.payload?.name ?? first?.name ?? label ?? '';
  const value = first?.value ?? first?.payload?.count ?? 0;
  return (
    <div style={TOOLTIP_STYLE}>
      <div style={{ color: '#707569', marginBottom: 4 }}>{label ?? name}</div>
      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: '#2e7d58',
            display: 'inline-block',
          }}
        />
        {first?.name === 'count' ? '场次' : name}：{value}
      </div>
    </div>
  );
}

function ChartEmpty({ title, icon }: { title: string; icon?: ReactNode }) {
  return (
    <div className="flex h-[230px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-paper/30 text-center">
      <span className="text-muted/70">{icon ?? <ChartNoAxesColumn size={24} aria-hidden />}</span>
      <p className="text-xs text-muted">{title}</p>
    </div>
  );
}

export function AnnualBarChart({ data }: { data: NameCount[] }) {
  if (data.length === 0) return <ChartEmpty title="记录比赛后，这里会按年份长成柱状图" />;
  const max = Math.max(...data.map((item) => item.count));
  return (
    <div
      className="h-[260px] w-full"
      role="img"
      aria-label={`年度场次柱状图：${data.map((item) => `${item.name}年${item.count}场`).join('，')}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 14, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e8dfd0" strokeDasharray="3 6" />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#707569' }}
            tickMargin={10}
            minTickGap={12}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#707569' }}
            width={42}
          />
          <Tooltip cursor={{ fill: 'rgba(30,75,56,0.045)' }} content={<ChartTooltip />} />
          <Bar
            dataKey="count"
            name="count"
            radius={[7, 7, 2, 2]}
            maxBarSize={46}
            isAnimationActive={false}
          >
            {data.map((item) => (
              <Cell key={item.name} fill={item.count === max && max > 0 ? '#c9822b' : '#2e7d58'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistributionDonut({
  data,
  colors,
  centerLabel,
  centerValue,
  emptyText = '暂无数据',
}: {
  data: NameCount[];
  colors: string[];
  centerLabel: string;
  centerValue: string | number;
  emptyText?: string;
}) {
  const filtered = data.filter((item) => item.count > 0);
  const total = filtered.reduce((sum, item) => sum + item.count, 0);
  if (filtered.length === 0 || total === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center gap-3">
        <ChartEmpty title={emptyText} icon={<ChartPie size={24} aria-hidden />} />
      </div>
    );
  }
  return (
    <div>
      <div
        className="relative h-[210px] w-full"
        role="img"
        aria-label={`${centerLabel}分布：${filtered.map((item) => `${item.name}${item.count}`).join('，')}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={filtered}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={88}
              paddingAngle={filtered.length > 1 ? 2.5 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {filtered.map((item, index) => (
                <Cell key={item.name} fill={colors[index % colors.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
            <text
              x="50%"
              y="48%"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#1b2a23"
              style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 600 }}
            >
              {centerValue}
            </text>
            <text
              x="50%"
              y="61%"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#707569"
              style={{ fontSize: 11 }}
            >
              {centerLabel}
            </text>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs min-[420px]:grid-cols-2">
        {filtered.map((item, index) => (
          <li key={item.name} className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: colors[index % colors.length] }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-ink-soft">{item.name}</span>
            <span className="shrink-0 font-medium tabular-nums text-ink">{item.count}</span>
            <span className="w-9 shrink-0 text-right text-[10px] tabular-nums text-muted">
              {Math.round((item.count / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
