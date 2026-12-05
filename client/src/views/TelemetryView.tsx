import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Play,
  RefreshCw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { TelemetryResponse, TelemetrySample } from '../types';
import { formatTimeShort } from '../utils/format';

type RefreshIntervalOption = 0 | 5 | 15 | 30;

interface PanelThreshold {
  warning: number;
  critical: number;
  unit: string;
  label: string;
  color: string;
}

const DEFAULT_THRESHOLDS: Record<string, PanelThreshold> = {
  analytiq_api_latency_p95_ms: {
    warning: 180,
    critical: 240,
    unit: 'ms',
    label: 'API Latency (p95)',
    color: '#6366f1',
  },
  analytiq_error_rate_percent: {
    warning: 1.0,
    critical: 2.0,
    unit: '%',
    label: '5xx Error Rate',
    color: '#ef4444',
  },
  analytiq_throughput_rps: {
    warning: 680,
    critical: 780,
    unit: 'rps',
    label: 'Ingestion Throughput',
    color: '#06b6d4',
  },
  analytiq_db_pool_utilization_percent: {
    warning: 70,
    critical: 85,
    unit: '%',
    label: 'DB Pool Utilization',
    color: '#f59e0b',
  },
  analytiq_checkout_queue_depth: {
    warning: 20,
    critical: 30,
    unit: 'jobs',
    label: 'Billing Queue Depth',
    color: '#10b981',
  },
};

export const TelemetryView: React.FC = () => {
  const [telemetry, setTelemetry] = useState<TelemetryResponse | null>(null);
  const [recentSamples, setRecentSamples] = useState<TelemetrySample[]>([]);
  const [selectedMetric, setSelectedMetric] = useState<string>('all');
  const [windowHours, setWindowHours] = useState<number>(24);
  const [refreshSec, setRefreshSec] = useState<RefreshIntervalOption>(15);
  const [loading, setLoading] = useState<boolean>(false);
  const [pushing, setPushing] = useState<boolean>(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<Record<string, PanelThreshold>>(DEFAULT_THRESHOLDS);
  const [showCustomIngest, setShowCustomIngest] = useState(false);
  const [customExposition, setCustomExposition] = useState(
    `# HELP analytiq_api_latency_p95_ms Simulated p95 API latency\nanalytiq_api_latency_p95_ms{service="api-gateway",region="us-east"} 168.4\nanalytiq_error_rate_percent{service="api-gateway",env="production"} 0.42\nanalytiq_throughput_rps{service="ingestion",cluster="render-web"} 612.8`
  );

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const [telRes, recentRes] = await Promise.all([
        api.getTelemetry({ metric: selectedMetric, windowHours, limit: 800 }),
        api.getRecentIngestions(12),
      ]);
      setTelemetry(telRes);
      setRecentSamples(recentRes.samples);
    } catch (err) {
      console.error('Failed to load telemetry:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMetric, windowHours]);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  useEffect(() => {
    if (refreshSec === 0) return;
    const id = setInterval(() => {
      loadTelemetry();
    }, refreshSec * 1000);
    return () => clearInterval(id);
  }, [refreshSec, loadTelemetry]);

  const handleSimulatePush = async () => {
    setPushing(true);
    setPushMessage(null);
    try {
      const spike = Math.random() > 0.72;
      const lat = Number(((spike ? 228 : 115) + Math.random() * 48).toFixed(2));
      const errRate = Number(((spike ? 1.85 : 0.22) + Math.random() * 0.45).toFixed(3));
      const rps = Number((540 + Math.random() * 195).toFixed(1));
      const pool = Number(((spike ? 78 : 42) + Math.random() * 18).toFixed(2));
      const queue = Math.round((spike ? 24 : 7) + Math.random() * 10);

      const exposition = [
        `analytiq_api_latency_p95_ms{service="api-gateway",region="us-east"} ${lat}`,
        `analytiq_error_rate_percent{service="api-gateway",env="production"} ${errRate}`,
        `analytiq_throughput_rps{service="ingestion",cluster="render-web"} ${rps}`,
        `analytiq_db_pool_utilization_percent{database="analytiq-db",role="primary"} ${pool}`,
        `analytiq_checkout_queue_depth{worker="billing-sync"} ${queue}`,
      ].join('\n');

      const res = await api.ingestMetricsExposition(exposition, 'simulator');
      setPushMessage(`Pushed ${res.ingested} Prometheus samples at ${formatTimeShort(res.timestamp)}`);
      await loadTelemetry();
    } catch (err) {
      setPushMessage(`Error: ${(err as Error).message}`);
    } finally {
      setPushing(false);
    }
  };

  const handleCustomIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customExposition.trim()) return;
    setPushing(true);
    setPushMessage(null);
    try {
      const res = await api.ingestMetricsExposition(customExposition, 'prometheus');
      setPushMessage(`Ingested ${res.ingested} custom Prometheus sample(s)`);
      await loadTelemetry();
    } catch (err) {
      setPushMessage(`Ingest failed: ${(err as Error).message}`);
    } finally {
      setPushing(false);
    }
  };

  const groupedPanels = useMemo(() => {
    if (!telemetry) return [];
    const byMetric = new Map<string, TelemetrySample[]>();
    for (const s of telemetry.samples) {
      const arr = byMetric.get(s.metricName) ?? [];
      arr.push(s);
      byMetric.set(s.metricName, arr);
    }
    if (selectedMetric !== 'all' && !byMetric.has(selectedMetric)) {
      byMetric.set(selectedMetric, []);
    }
    return Array.from(byMetric.entries()).map(([metricName, points]) => {
      const meta = thresholds[metricName] ?? {
        warning: 75,
        critical: 95,
        unit: '',
        label: metricName,
        color: '#8b5cf6',
      };
      const latest = points[points.length - 1]?.value ?? telemetry.latestByMetric[metricName]?.value ?? 0;
      const status: 'normal' | 'warning' | 'critical' =
        latest >= meta.critical ? 'critical' : latest >= meta.warning ? 'warning' : 'normal';
      return {
        metricName,
        meta,
        points: points.map((p) => ({
          ...p,
          timeLabel:
            windowHours > 48
              ? p.recordedAt.slice(0, 10)
              : new Date(p.recordedAt).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
        })),
        latest,
        status,
      };
    });
  }, [telemetry, selectedMetric, thresholds, windowHours]);

  const updateThreshold = (metricName: string, key: 'warning' | 'critical', value: number) => {
    setThresholds((prev) => {
      const existing = prev[metricName] ?? {
        warning: 75,
        critical: 95,
        unit: '',
        label: metricName,
        color: '#8b5cf6',
      };
      return {
        ...prev,
        [metricName]: { ...existing, [key]: value },
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar (Grafana-style) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-indigo-500" />
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                Telemetry & Grafana-Style Panels
              </h1>
              {refreshSec > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live {refreshSec}s
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Prometheus metric ingestion (<code className="font-mono">POST /api/metrics/ingest</code>) with configurable refresh & alert thresholds
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Query Selector */}
            <select
              aria-label="Select metric query"
              value={selectedMetric}
              onChange={(e) => setSelectedMetric(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-200"
            >
              <option value="all">Query: All Telemetry Panels</option>
              {(telemetry?.metricNames ?? []).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            {/* Window selector */}
            <select
              aria-label="Select telemetry time window"
              value={windowHours}
              onChange={(e) => setWindowHours(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value={6}>Last 6h</option>
              <option value={24}>Last 24h</option>
              <option value={168}>Last 7d</option>
              <option value={2160}>Last 90d</option>
            </select>

            {/* Refresh Interval */}
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <span className="px-2 text-[11px] font-medium text-slate-500">Auto:</span>
              {([0, 5, 15, 30] as RefreshIntervalOption[]).map((sec) => (
                <button
                  key={sec}
                  onClick={() => setRefreshSec(sec)}
                  className={`rounded-md px-2 py-1 text-xs font-semibold ${
                    refreshSec === sec
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>

            <button
              onClick={loadTelemetry}
              disabled={loading}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Refresh panels now"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => setShowCustomIngest((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Custom Push
            </button>

            <button
              onClick={handleSimulatePush}
              disabled={pushing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {pushing ? 'Pushing...' : 'Simulate Metric Push'}
            </button>
          </div>
        </div>

        {pushMessage && (
          <div className="mt-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            {pushMessage}
          </div>
        )}

        {showCustomIngest && (
          <form onSubmit={handleCustomIngest} className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Prometheus Exposition Payload (<code className="font-mono">POST /api/metrics/ingest</code>)
            </label>
            <textarea
              rows={4}
              value={customExposition}
              onChange={(e) => setCustomExposition(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pushing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold"
              >
                <Send className="h-3.5 w-3.5" />
                Ingest Prometheus Samples
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Telemetry Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {groupedPanels.map((panel) => (
          <div
            key={panel.metricName}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {panel.meta.label}
                  </h3>
                  {panel.status === 'critical' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                      <AlertTriangle className="h-3 w-3" /> Critical
                    </span>
                  ) : panel.status === 'warning' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3 w-3" /> Warning
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Healthy
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                  {panel.metricName}
                </div>
              </div>

              <div className="text-right">
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {panel.latest}
                  <span className="ml-1 text-xs font-normal text-slate-500">{panel.meta.unit}</span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                  <label className="flex items-center gap-1">
                    <span className="text-amber-500 font-semibold">Warn:</span>
                    <input
                      type="number"
                      step="any"
                      value={panel.meta.warning}
                      onChange={(e) =>
                        updateThreshold(panel.metricName, 'warning', Number(e.target.value))
                      }
                      className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    <span className="text-rose-500 font-semibold">Crit:</span>
                    <input
                      type="number"
                      step="any"
                      value={panel.meta.critical}
                      onChange={(e) =>
                        updateThreshold(panel.metricName, 'critical', Number(e.target.value))
                      }
                      className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={panel.points} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id={`tel-${panel.metricName}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={panel.meta.color} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={panel.meta.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={44} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as TelemetrySample & { timeLabel: string };
                      return (
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 shadow-lg text-xs">
                          <div className="font-mono text-[11px] text-slate-400">
                            {new Date(pt.recordedAt).toLocaleString()}
                          </div>
                          <div className="mt-1 font-bold text-slate-900 dark:text-white tabular-nums">
                            {pt.value} {panel.meta.unit}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Source: {pt.source}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    y={panel.meta.warning}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{
                      value: `Warn (${panel.meta.warning})`,
                      position: 'insideTopRight',
                      fill: '#f59e0b',
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={panel.meta.critical}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label={{
                      value: `Crit (${panel.meta.critical})`,
                      position: 'insideTopRight',
                      fill: '#ef4444',
                      fontSize: 10,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={panel.meta.color}
                    strokeWidth={2}
                    fill={`url(#tel-${panel.metricName})`}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Ingestions Feed */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Recent Metric Ingestions
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 pr-4">Metric</th>
                <th className="py-2 pr-4">Labels</th>
                <th className="py-2 pr-4 text-right">Value</th>
                <th className="py-2 pr-4">Source</th>
                <th className="py-2 text-right">Recorded At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentSamples.map((s, idx) => (
                <tr key={s.id ?? `${s.metricName}-${idx}`}>
                  <td className="py-2 pr-4 font-mono font-medium text-slate-900 dark:text-white">
                    {s.metricName}
                  </td>
                  <td className="py-2 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {Object.entries(s.labels ?? {})
                      .map(([k, v]) => `${k}="${v}"`)
                      .join(', ') || '—'}
                  </td>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {s.value}
                  </td>
                  <td className="py-2 pr-4">
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600 dark:text-slate-300">
                      {s.source}
                    </span>
                  </td>
                  <td className="py-2 text-right font-mono text-slate-500 dark:text-slate-400">
                    {new Date(s.recordedAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
