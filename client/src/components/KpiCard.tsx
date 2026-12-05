import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { KpiSummary } from '../types';

interface KpiCardProps {
  title: string;
  formattedValue: string;
  formattedTarget: string;
  kpi: KpiSummary;
  deltaSuffix?: string;
  accentColor: string;
  gradientId: string;
  icon: React.ReactNode;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  formattedValue,
  formattedTarget,
  kpi,
  deltaSuffix = '%',
  accentColor,
  gradientId,
  icon,
}) => {
  const isPositive = kpi.deltaPercent >= 0;
  const progressClamped = Math.min(100, Math.max(0, kpi.attainmentPercent));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {icon}
          </span>
          <span>{title}</span>
        </div>

        <span
          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
            isPositive
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
          }`}
        >
          {isPositive ? (
            <ArrowUpRight className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5" />
          )}
          {isPositive ? '+' : ''}
          {kpi.deltaPercent}
          {deltaSuffix}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {formattedValue}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            vs prev period
          </div>
        </div>

        <div className="h-12 w-28 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={kpi.sparkline} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={accentColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <Tooltip
                cursor={false}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as { date: string; value: number };
                  return (
                    <div className="rounded bg-slate-900 px-2 py-1 text-[10px] font-mono text-white shadow">
                      {pt.date}: {Number(pt.value).toLocaleString()}
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={accentColor}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Target Progress Bar */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-slate-500 dark:text-slate-400">
            Target: <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">{formattedTarget}</span>
          </span>
          <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
            {kpi.attainmentPercent.toFixed(1)}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progressClamped}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>
      </div>
    </div>
  );
};
