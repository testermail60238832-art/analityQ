import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from 'lucide-react';
import { KpiTableRow, OverviewResponse } from '../types';
import { downloadKpiCsv } from '../utils/csv';
import { formatCurrency, formatNumber, formatPercent } from '../utils/format';

interface KpiReportsViewProps {
  data: OverviewResponse;
}

type SortKey = keyof Pick<
  KpiTableRow,
  | 'region'
  | 'segment'
  | 'channel'
  | 'tier'
  | 'revenue'
  | 'activeUsers'
  | 'conversionRate'
  | 'netMargin'
  | 'attainmentPercent'
>;

export const KpiReportsView: React.FC<KpiReportsViewProps> = ({ data }) => {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(typeof data.tableRows[0]?.[key] === 'string' ? 'asc' : 'desc');
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = q
      ? data.tableRows.filter((r) =>
          [r.region, r.segment, r.channel, r.tier].some((v) => v.toLowerCase().includes(q))
        )
      : data.tableRows;

    return [...rows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [data.tableRows, search, sortKey, sortDir]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.revenue += r.revenue;
        acc.activeUsers += r.activeUsers;
        acc.sessions += r.sessions;
        acc.conversions += r.conversions;
        acc.cost += r.cost;
        acc.targetRevenue += r.targetRevenue;
        return acc;
      },
      { revenue: 0, activeUsers: 0, sessions: 0, conversions: 0, cost: 0, targetRevenue: 0 }
    );
  }, [filteredRows]);

  const SortHeader: React.FC<{ label: string; field: SortKey; align?: 'left' | 'right' }> = ({
    label,
    field,
    align = 'left',
  }) => {
    const active = sortKey === field;
    return (
      <th
        className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
          align === 'right' ? 'text-right' : 'text-left'
        }`}
        onClick={() => handleSort(field)}
      >
        <span className="inline-flex items-center gap-1">
          {label}
          {active ? (
            sortDir === 'asc' ? (
              <ArrowUp className="h-3.5 w-3.5 text-indigo-500" />
            ) : (
              <ArrowDown className="h-3.5 w-3.5 text-indigo-500" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-40" />
          )}
        </span>
      </th>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              KPI Segment & Channel Breakdown
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredRows.length} cohort combinations for {data.filters.startDate} to{' '}
              {data.filters.endDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search region, channel, tier..."
                className="w-60 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              onClick={() =>
                downloadKpiCsv(
                  filteredRows,
                  `analytiq-kpi-report-${data.filters.startDate}-to-${data.filters.endDate}.csv`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-indigo-500" />
              Download CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <SortHeader label="Region" field="region" />
                <SortHeader label="Segment" field="segment" />
                <SortHeader label="Channel" field="channel" />
                <SortHeader label="Tier" field="tier" />
                <SortHeader label="Revenue" field="revenue" align="right" />
                <SortHeader label="User-Days" field="activeUsers" align="right" />
                <SortHeader label="Conv. Rate" field="conversionRate" align="right" />
                <SortHeader label="Net Margin" field="netMargin" align="right" />
                <SortHeader label="Target %" field="attainmentPercent" align="right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {row.region}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium">
                      {row.segment}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.channel}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.tier}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(row.revenue)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatNumber(row.activeUsers)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatPercent(row.conversionRate, 2)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatPercent(row.netMargin, 1)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                        row.attainmentPercent >= 100
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                          : row.attainmentPercent >= 92
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                      }`}
                    >
                      {formatPercent(row.attainmentPercent, 1)}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                    No matching cohorts found.
                  </td>
                </tr>
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot className="bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 font-semibold text-xs">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-slate-700 dark:text-slate-200">
                    Filtered Totals ({filteredRows.length} cohorts)
                  </td>
                  <td className="px-4 py-3 text-right text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(totals.revenue)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200 tabular-nums">
                    {formatNumber(totals.activeUsers)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200 tabular-nums">
                    {formatPercent(
                      totals.sessions > 0 ? (totals.conversions / totals.sessions) * 100 : 0,
                      2
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200 tabular-nums">
                    {formatPercent(
                      totals.revenue > 0 ? ((totals.revenue - totals.cost) / totals.revenue) * 100 : 0,
                      1
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-900 dark:text-white tabular-nums">
                    {formatPercent(
                      totals.targetRevenue > 0 ? (totals.revenue / totals.targetRevenue) * 100 : 0,
                      1
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
