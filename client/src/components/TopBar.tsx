import React from 'react';
import {
  Calendar,
  FileDown,
  Filter,
  Menu,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { DateRangePreset, FilterState } from '../types';

interface TopBarProps {
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onExportPdf: () => void;
  exportingPdf?: boolean;
  onRefresh: () => void;
  loading?: boolean;
  onOpenMobileNav: () => void;
  activeRangeLabel?: string;
}

const REGIONS = ['All Regions', 'North America', 'Europe', 'APAC', 'LATAM'];
const SEGMENTS = ['All Segments', 'Enterprise', 'Mid-Market', 'Self-Serve'];
const PRESETS: Array<{ value: DateRangePreset; label: string }> = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: 'custom', label: 'Custom' },
];

export const TopBar: React.FC<TopBarProps> = ({
  filters,
  onChangeFilters,
  theme,
  onToggleTheme,
  onExportPdf,
  exportingPdf,
  onRefresh,
  loading,
  onOpenMobileNav,
  activeRangeLabel,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
        {/* Left: Mobile Menu + Global Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenMobileNav}
            className="lg:hidden rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          {/* Date range segmented control */}
          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5">
            <Calendar className="ml-2 mr-1.5 h-3.5 w-3.5 text-slate-400" />
            {PRESETS.map((preset) => {
              const active = filters.range === preset.value;
              return (
                <button
                  key={preset.value}
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      range: preset.value,
                      startDate:
                        preset.value === 'custom' && !filters.startDate
                          ? new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
                          : filters.startDate,
                      endDate:
                        preset.value === 'custom' && !filters.endDate
                          ? new Date().toISOString().slice(0, 10)
                          : filters.endDate,
                    })
                  }
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {filters.range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={filters.startDate ?? ''}
                onChange={(e) => onChangeFilters({ ...filters, startDate: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={filters.endDate ?? ''}
                onChange={(e) => onChangeFilters({ ...filters, endDate: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
              />
            </div>
          )}

          {/* Region Filter */}
          <div className="relative flex items-center">
            <Filter className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Filter by region"
              value={filters.region}
              onChange={(e) => onChangeFilters({ ...filters, region: e.target.value })}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Segment Filter */}
          <select
            aria-label="Filter by segment"
            value={filters.segment}
            onChange={(e) => onChangeFilters({ ...filters, segment: e.target.value })}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {SEGMENTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {activeRangeLabel && (
            <span className="hidden xl:inline-block text-xs text-slate-500 dark:text-slate-400 font-mono">
              {activeRangeLabel}
            </span>
          )}
        </div>

        {/* Right: Refresh, Export PDF, Theme Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
            title="Refresh analytics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={onExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingPdf ? 'Exporting...' : 'Export PDF Report'}</span>
          </button>

          <button
            onClick={onToggleTheme}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label="Toggle theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
