import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendPoint } from '../types';
import { formatCurrency, formatNumber, formatShortDate } from '../utils/format';

interface TrendChartProps {
  data: TrendPoint[];
}

type MetricKey = 'revenue' | 'activeUsers' | 'conversionRate' | 'netMargin';

const SERIES_CONFIG: Record<
  MetricKey,
  { label: string; color: string; axis: 'left' | 'right'; format: (v: number) => string }
> = {
  revenue: {
    label: 'Revenue ($)',
    color: '#4f46e5',
    axis: 'left',
    format: (v) => formatCurrency(v),
  },
  activeUsers: {
    label: 'Active Users',
    color: '#06b6d4',
    axis: 'right',
    format: (v) => formatNumber(v),
  },
  conversionRate: {
    label: 'Conversion Rate (%)',
    color: '#10b981',
    axis: 'right',
    format: (v) => `${v.toFixed(2)}%`,
  },
  netMargin: {
    label: 'Net Margin (%)',
    color: '#f59e0b',
    axis: 'right',
    format: (v) => `${v.toFixed(1)}%`,
  },
};

export const TrendChart: React.FC<TrendChartProps> = ({ data }) => {
  const [chartType, setChartType] = useState<'area' | 'line'>('area');
  const [visibleSeries, setVisibleSeries] = useState<Record<MetricKey, boolean>>({
    revenue: true,
    activeUsers: true,
    conversionRate: false,
    netMargin: false,
  });

  const toggleSeries = (key: MetricKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev; // keep at least 1 active
      return next;
    });
  };

  const activeKeys = (Object.keys(SERIES_CONFIG) as MetricKey[]).filter((k) => visibleSeries[k]);
  const hasLeftAxis = activeKeys.some((k) => SERIES_CONFIG[k].axis === 'left');
  const hasRightAxis = activeKeys.some((k) => SERIES_CONFIG[k].axis === 'right');

  const CustomTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: Array<{ dataKey: string; value: number; color: string }>;
    label?: string;
  }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg backdrop-blur">
        <div className="mb-1.5 text-xs font-semibold text-slate-900 dark:text-white font-mono">
          {label}
        </div>
        <div className="space-y-1">
          {payload.map((entry) => {
            const cfg = SERIES_CONFIG[entry.dataKey as MetricKey];
            if (!cfg) return null;
            return (
              <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cfg.color }}
                  />
                  {cfg.label}
                </span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {cfg.format(Number(entry.value))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Multi-Metric Performance Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Toggle metrics to compare revenue, user activity, conversion efficiency, and net margin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(SERIES_CONFIG) as MetricKey[]).map((key) => {
            const cfg = SERIES_CONFIG[key];
            const active = visibleSeries[key];
            return (
              <button
                key={key}
                onClick={() => toggleSeries(key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border transition-colors ${
                  active
                    ? 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? cfg.color : '#94a3b8' }}
                />
                {cfg.label}
              </button>
            );
          })}

          <div className="ml-1 flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
            <button
              onClick={() => setChartType('area')}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                chartType === 'area'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Area
            </button>
            <button
              onClick={() => setChartType('line')}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                chartType === 'line'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Line
            </button>
          </div>
        </div>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <defs>
                {(Object.keys(SERIES_CONFIG) as MetricKey[]).map((key) => (
                  <linearGradient key={key} id={`trend-${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={SERIES_CONFIG[key].color} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={SERIES_CONFIG[key].color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tick={{ fontSize: 11, fill: '#64748b' }}
                minTickGap={24}
              />
              {hasLeftAxis && (
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v) => formatCurrency(Number(v), true)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={62}
                />
              )}
              {hasRightAxis && (
                <YAxis
                  yAxisId="right"
                  orientation={hasLeftAxis ? 'right' : 'left'}
                  tickFormatter={(v) =>
                    visibleSeries.activeUsers
                      ? formatNumber(Number(v), true)
                      : `${Number(v).toFixed(1)}%`
                  }
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={52}
                />
              )}
              <Tooltip content={<CustomTooltip />} />
              {activeKeys.map((key) => (
                <Area
                  key={key}
                  yAxisId={SERIES_CONFIG[key].axis}
                  type="monotone"
                  dataKey={key}
                  stroke={SERIES_CONFIG[key].color}
                  strokeWidth={2.2}
                  fill={`url(#trend-${key})`}
                  activeDot={{ r: 4 }}
                />
              ))}
            </AreaChart>
          ) : (
            <LineChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tick={{ fontSize: 11, fill: '#64748b' }}
                minTickGap={24}
              />
              {hasLeftAxis && (
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v) => formatCurrency(Number(v), true)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={62}
                />
              )}
              {hasRightAxis && (
                <YAxis
                  yAxisId="right"
                  orientation={hasLeftAxis ? 'right' : 'left'}
                  tickFormatter={(v) =>
                    visibleSeries.activeUsers
                      ? formatNumber(Number(v), true)
                      : `${Number(v).toFixed(1)}%`
                  }
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={52}
                />
              )}
              <Tooltip content={<CustomTooltip />} />
              {activeKeys.map((key) => (
                <Line
                  key={key}
                  yAxisId={SERIES_CONFIG[key].axis}
                  type="monotone"
                  dataKey={key}
                  stroke={SERIES_CONFIG[key].color}
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
