import { useEffect, useState } from 'react';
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
import { useTheme } from '../theme/ThemeContext';
import type { AnalyticsData } from '../types';
import { Pane } from './Pane';

export function AnalyticsView() {
  const { theme } = useTheme();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    window.api.analytics.get().then(setData);
  }, []);

  if (!data) {
    return (
      <Pane title="htop — stats" active className="flex-1" bodyClassName="flex items-center justify-center text-xs text-th-subtext">
        загрузка статистики...
      </Pane>
    );
  }

  const siteColors = [
    theme.colors.red,
    theme.colors.magenta,
    theme.colors.yellow,
    theme.colors.green,
  ];

  const tooltipStyle = {
    backgroundColor: theme.colors.mantle,
    borderColor: theme.colors.surface0,
    borderRadius: '8px',
    fontSize: '12px',
    color: theme.colors.text,
  };

  return (
    <Pane title="htop — stats" active className="flex-1" bodyClassName="p-4 space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5">
          <div className="text-[11px] text-th-subtext">всего спарсено</div>
          <div className="text-2xl font-bold text-th-text mt-1 tabular-nums">{data.totalLeads}</div>
        </div>
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5">
          <div className="text-[11px] text-th-subtext">в базе CRM</div>
          <div className="text-2xl font-bold text-th-accent mt-1 tabular-nums">{data.inBaseCount}</div>
        </div>
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5">
          <div className="text-[11px] text-th-subtext">без сайта / соцсети</div>
          <div className="text-2xl font-bold text-th-red mt-1 tabular-nums">
            {(data.bySiteStatus.find((x) => x.status === 'no_site')?.count ?? 0) +
              (data.bySiteStatus.find((x) => x.status === 'socials_only')?.count ?? 0)}
          </div>
        </div>
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5">
          <div className="text-[11px] text-th-subtext">закрыто в клиентов</div>
          <div className="text-2xl font-bold text-th-green mt-1 tabular-nums">
            {data.byCrmStatus.find((x) => x.status === 'client')?.count ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5 h-[300px] flex flex-col">
          <div className="text-[11px] text-th-overlay uppercase mb-2">распределение по сайтам</div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.bySiteStatus}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {data.bySiteStatus.map((_, idx) => (
                    <Cell key={idx} fill={siteColors[idx % siteColors.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5 h-[300px] flex flex-col">
          <div className="text-[11px] text-th-overlay uppercase mb-2">воронка CRM</div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byCrmStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.surface0} />
                <XAxis dataKey="label" stroke={theme.colors.subtext} fontSize={11} />
                <YAxis stroke={theme.colors.subtext} fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill={theme.colors.accent} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5 h-[280px] flex flex-col">
          <div className="text-[11px] text-th-overlay uppercase mb-2">топ городов</div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topCities} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.surface0} />
                <XAxis type="number" stroke={theme.colors.subtext} fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="city" stroke={theme.colors.subtext} fontSize={11} width={110} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill={theme.colors.cyan} radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5 h-[280px] flex flex-col">
          <div className="text-[11px] text-th-overlay uppercase mb-2">топ категорий</div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topCategories} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.surface0} />
                <XAxis type="number" stroke={theme.colors.subtext} fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="category" stroke={theme.colors.subtext} fontSize={11} width={120} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill={theme.colors.magenta} radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </Pane>
  );
}
