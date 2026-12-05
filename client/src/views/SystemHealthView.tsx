import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  HeartPulse,
  RefreshCw,
  Server,
  Terminal,
} from 'lucide-react';
import { api } from '../api/client';
import { HealthResponse } from '../types';
import { formatNumber, formatUptime } from '../utils/format';

export const SystemHealthView: React.FC = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metricsText, setMetricsText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [h, m] = await Promise.all([api.getHealth(), api.getPrometheusMetricsText()]);
      setHealth(h);
      setMetricsText(m);
    } catch (err) {
      console.error('Failed to fetch health/metrics:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(metricsText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Service Status</span>
            <HeartPulse className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <span className="text-xl font-bold text-slate-900 dark:text-white uppercase">
              {health?.status ?? 'Loading'}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono">
            env: {health?.environment ?? '—'} • v{health?.version ?? '1.0.0'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Database Engine</span>
            <Database className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900 dark:text-white font-mono">
            {health?.database.backend ?? '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Query latency: <span className="font-semibold">{health?.database.latencyMs ?? 0} ms</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Runtime & Memory</span>
            <Server className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {health ? formatUptime(health.uptimeSeconds) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Heap: {health?.memory.heapUsedMb ?? 0} MB / RSS: {health?.memory.rssMb ?? 0} MB
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Persisted Records</span>
            <Terminal className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {health
              ? formatNumber(
                  health.database.businessRowCount + health.database.telemetrySampleCount
                )
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {health?.database.businessRowCount ?? 0} KPI rows •{' '}
            {health?.database.telemetrySampleCount ?? 0} telemetry
          </div>
        </div>
      </div>

      {/* Live /metrics Exposition Preview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Prometheus Exporter Output (<code className="font-mono text-indigo-500">GET /metrics</code>)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Standard Prometheus text exposition format ready for Render / Prometheus scraping
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Scrape
            </button>
          </div>
        </div>

        <pre className="max-h-[420px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-400">
          {metricsText || '# Loading /metrics...'}
        </pre>
      </div>
    </div>
  );
};
