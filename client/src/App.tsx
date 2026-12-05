import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { FilterState, NavSection, OverviewResponse } from './types';
import { generateExecutivePdfReport } from './utils/pdf';
import { KpiReportsView } from './views/KpiReportsView';
import { OverviewView } from './views/OverviewView';
import { PdfExportsView } from './views/PdfExportsView';
import { SystemHealthView } from './views/SystemHealthView';
import { TelemetryView } from './views/TelemetryView';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('analytiq-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [filters, setFilters] = useState<FilterState>({
    range: '30d',
    region: 'All Regions',
    segment: 'All Segments',
  });

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbBackend, setDbBackend] = useState<string | undefined>(undefined);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('analytiq-theme', theme);
  }, [theme]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const res = await api.getOverview(filters);
      setOverview(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load analytics');
    } finally {
      setLoadingOverview(false);
    }
  }, [filters]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => setDbBackend(h.database.backend))
      .catch(() => {});
  }, []);

  const handleQuickPdfExport = async () => {
    if (!overview) return;
    setExportingPdf(true);
    try {
      generateExecutivePdfReport(overview);
      await api.saveReport({
        title: `Executive Snapshot (${overview.filters.region})`,
        filters: overview.filters,
        summary: {
          revenue: overview.kpis.revenue.value,
          activeUsers: overview.kpis.activeUsers.value,
          conversionRate: overview.kpis.conversionRate.value,
          netMargin: overview.kpis.netMargin.value,
          rowCount: overview.tableRows.length,
        },
      });
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        dbBackend={dbBackend}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopBar
          filters={filters}
          onChangeFilters={setFilters}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onExportPdf={handleQuickPdfExport}
          exportingPdf={exportingPdf}
          onRefresh={loadOverview}
          loading={loadingOverview}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          activeRangeLabel={
            overview ? `${overview.filters.startDate} → ${overview.filters.endDate}` : undefined
          }
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
              Failed to load data: {error}
            </div>
          )}

          {activeSection === 'telemetry' ? (
            <TelemetryView />
          ) : activeSection === 'system-health' ? (
            <SystemHealthView />
          ) : !overview ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
                />
              ))}
            </div>
          ) : activeSection === 'overview' ? (
            <OverviewView data={overview} />
          ) : activeSection === 'kpi-reports' ? (
            <KpiReportsView data={overview} />
          ) : (
            <PdfExportsView data={overview} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
