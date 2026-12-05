import React, { useState } from 'react';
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
import { ChannelBreakdownItem, TierBreakdownItem } from '../types';
import { formatCurrency, formatNumber, formatPercent } from '../utils/format';

interface BreakdownChartsProps {
  channels: ChannelBreakdownItem[];
  tiers: TierBreakdownItem[];
}

const COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ec4899'];

export const BreakdownCharts: React.FC<BreakdownChartsProps> = ({ channels, tiers }) => {
  const [barMetric, setBarMetric] = useState<'revenue' | 'activeUsers' | 'netMargin'>('revenue');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
      {/* Channel Grouped Bar Chart (3 cols) */}
      <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Channel Performance Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Revenue, user volume, and margin across acquisition channels
            </p>
          </div>
          <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
            {[
              { id: 'revenue', label: 'Revenue' },
              { id: 'activeUsers', label: 'Users' },
              { id: 'netMargin', label: 'Margin %' },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setBarMetric(opt.id as typeof barMetric)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  barMetric === opt.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={channels} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
              <XAxis dataKey="channel" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v) =>
                  barMetric === 'revenue'
                    ? formatCurrency(Number(v), true)
                    : barMetric === 'activeUsers'
                      ? formatNumber(Number(v), true)
                      : `${Number(v).toFixed(0)}%`
                }
                width={58}
              />
              <Tooltip
                cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as ChannelBreakdownItem;
                  return (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg text-xs">
                      <div className="font-bold text-slate-900 dark:text-white mb-1.5">
                        {item.channel}
                      </div>
                      <div className="space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                        <div className="flex justify-between gap-4">
                          <span>Revenue:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(item.revenue)} ({formatPercent(item.sharePercent)})
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span>Active Users:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatNumber(item.activeUsers)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span>Conv. Rate:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatPercent(item.conversionRate, 2)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span>Net Margin:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatPercent(item.netMargin, 1)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey={barMetric} radius={[6, 6, 0, 0]} maxBarSize={54}>
                {channels.map((entry, idx) => (
                  <Cell key={entry.channel} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Product Tier Donut Chart (2 cols) */}
      <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col">
        <div className="mb-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Product Tier Revenue Mix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Share of revenue across subscription tiers
          </p>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={tiers}
                dataKey="revenue"
                nameKey="tier"
                innerRadius={56}
                outerRadius={82}
                paddingAngle={3}
              >
                {tiers.map((entry, idx) => (
                  <Cell key={entry.tier} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as TierBreakdownItem;
                  return (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 shadow-lg text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">{item.tier}</div>
                      <div className="mt-1 text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatCurrency(item.revenue)} ({formatPercent(item.sharePercent)})
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Margin: {formatPercent(item.netMargin)}
                      </div>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-auto space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {tiers.map((t, idx) => (
            <div key={t.tier} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">{t.tier}</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">
                  {formatPercent(t.sharePercent)}
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(t.revenue, true)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
