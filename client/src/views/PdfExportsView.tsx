import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileDown, FileText, History } from 'lucide-react';
import { api } from '../api/client';
import { OverviewResponse, ReportExportRecord } from '../types';
import { formatCurrency, formatNumber, formatPercent } from '../utils/format';
import { generateExecutivePdfReport } from '../utils/pdf';

interface PdfExportsViewProps {
  data: OverviewResponse;
  onReportRecorded?: () => void;
}

export const PdfExportsView: React.FC<PdfExportsViewProps> = ({ data, onReportRecorded }) => {
  const [title, setTitle] = useState('AnalytiQ Executive Analytics Report');
  const [includeChannels, setIncludeChannels] = useState(true);
  const [includeTiers, setIncludeTiers] = useState(true);
  const [includeTableSnapshot, setIncludeTableSnapshot] = useState(true);
  const [maxTableRows, setMaxTableRows] = useState(12);
  const [exporting, setExporting] = useState(false);
  const [lastExportedFile, setLastExportedFile] = useState<string | null>(null);
  const [history, setHistory] = useState<ReportExportRecord[]>([]);

  const loadHistory = async () => {
    try {
      const res = await api.getReports();
      setHistory(res.reports);
    } catch (err) {
      console.error('Failed to load report history:', err);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleGenerate = async () => {
    setExporting(true);
    setLastExportedFile(null);
    try {
      const { filename } = generateExecutivePdfReport(data, {
        title: title.trim() || 'AnalytiQ Executive Analytics Report',
        includeChannels,
        includeTiers,
        includeTableSnapshot,
        maxTableRows,
      });
      await api.saveReport({
        title: title.trim() || 'AnalytiQ Executive Analytics Report',
        filters: data.filters,
        summary: {
          revenue: data.kpis.revenue.value,
          activeUsers: data.kpis.activeUsers.value,
          conversionRate: data.kpis.conversionRate.value,
          netMargin: data.kpis.netMargin.value,
          rowCount: data.tableRows.length,
        },
      });
      setLastExportedFile(filename);
      await loadHistory();
      onReportRecorded?.();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* Builder Card */}
      <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-500" />
              Executive PDF Report Builder
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Generates a formatted A4 PDF report directly in your browser using the currently active global filters.
            </p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            {exporting ? 'Generating...' : 'Generate & Download PDF'}
          </button>
        </div>

        {lastExportedFile && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Downloaded <code className="font-mono font-semibold">{lastExportedFile}</code> and logged to export history.
            </span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Report Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Active Filter Scope
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-slate-400">Date Window</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100 font-mono">
                  {data.filters.startDate} → {data.filters.endDate}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Region</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {data.filters.region}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Segment</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {data.filters.segment}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Cohorts Included</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                  {data.tableRows.length} rows
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                label: 'Channel Performance Breakdown',
                checked: includeChannels,
                onChange: setIncludeChannels,
              },
              {
                label: 'Product Tier Mix Table',
                checked: includeTiers,
                onChange: setIncludeTiers,
              },
              {
                label: 'KPI Breakdown Table Snapshot',
                checked: includeTableSnapshot,
                onChange: setIncludeTableSnapshot,
              },
            ].map((opt) => (
              <label
                key={opt.label}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <input
                  type="checkbox"
                  checked={opt.checked}
                  onChange={(e) => opt.onChange(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {opt.label}
                </span>
              </label>
            ))}

            <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Snapshot Row Limit
              </span>
              <select
                value={maxTableRows}
                onChange={(e) => setMaxTableRows(Number(e.target.value))}
                className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-mono"
              >
                <option value={8}>8 rows</option>
                <option value={12}>12 rows</option>
                <option value={25}>25 rows</option>
              </select>
            </div>
          </div>

          {/* Snapshot preview */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
              Included Executive Metrics Preview
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="rounded-md bg-slate-50 dark:bg-slate-800 p-3">
                <div className="text-slate-500">Revenue</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {formatCurrency(data.kpis.revenue.value)}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800 p-3">
                <div className="text-slate-500">Active Users / Day</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {formatNumber(data.kpis.activeUsers.value)}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800 p-3">
                <div className="text-slate-500">Conversion Rate</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {formatPercent(data.kpis.conversionRate.value, 2)}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800 p-3">
                <div className="text-slate-500">Net Margin</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {formatPercent(data.kpis.netMargin.value, 1)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Export History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <History className="h-4.5 w-4.5 text-indigo-500" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Export History</h2>
        </div>

        <div className="space-y-3">
          {history.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1.5"
            >
              <div className="font-semibold text-slate-900 dark:text-white">{item.title}</div>
              <div className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                {item.filters.startDate} → {item.filters.endDate} • {item.filters.region}
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {formatCurrency(item.summary.revenue, true)} rev
                </span>
                <span className="text-slate-400">
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <div className="text-xs text-slate-500 py-4 text-center">No exports recorded yet.</div>
          )}
        </div>
      </div>
    </div>
  );
};
