import { Router } from 'express';
import { db } from '../db';
import { TelemetrySample } from '../types';
import { appMetrics } from '../utils/appMetrics';
import {
  formatPrometheusExposition,
  parseJsonMetrics,
  parsePrometheusExposition,
  PrometheusMetricSeries,
} from '../utils/prometheus';

export const metricsApiRouter = Router();

metricsApiRouter.post('/ingest', async (req, res) => {
  try {
    let samples: TelemetrySample[] = [];
    const contentType = (req.headers['content-type'] || '').toLowerCase();

    if (typeof req.body === 'string') {
      samples = parsePrometheusExposition(req.body, 'prometheus');
    } else if (req.body && typeof req.body === 'object') {
      const bodyObj = req.body as Record<string, unknown>;
      if (typeof bodyObj.exposition === 'string') {
        const src =
          bodyObj.source === 'simulator' ? 'simulator' : 'prometheus';
        samples = parsePrometheusExposition(bodyObj.exposition, src);
      } else if (typeof bodyObj.payload === 'string') {
        const src =
          bodyObj.source === 'simulator' ? 'simulator' : 'prometheus';
        samples = parsePrometheusExposition(bodyObj.payload, src);
      } else {
        samples = parseJsonMetrics(req.body, 'json');
      }
    } else if (contentType.includes('text/plain')) {
      samples = [];
    }

    if (samples.length === 0) {
      res.status(400).json({
        error:
          'No valid metric samples found. Send Prometheus text exposition (text/plain) or JSON metric sample(s).',
      });
      return;
    }

    const inserted = await db.ingestTelemetry(samples);
    appMetrics.ingestedSamplesTotal += inserted.length;

    res.status(201).json({
      ingested: inserted.length,
      samples: inserted,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

metricsApiRouter.get('/telemetry', async (req, res) => {
  try {
    const metricName = req.query.metric ? String(req.query.metric) : 'all';
    const windowHours = req.query.windowHours ? Number(req.query.windowHours) : 24;
    const limit = req.query.limit ? Number(req.query.limit) : 500;

    const data = await db.getTelemetry({
      metricName,
      windowHours: Number.isFinite(windowHours) && windowHours > 0 ? windowHours : 24,
      limit: Number.isFinite(limit) && limit > 0 ? limit : 500,
    });

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

metricsApiRouter.get('/recent', async (req, res) => {
  try {
    const limit = req.query.limit ? Math.min(Number(req.query.limit) || 20, 100) : 20;
    const samples = await db.getRecentIngestions(limit);
    res.json({ samples });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export async function renderPrometheusMetricsEndpoint(): Promise<string> {
  const [health, overview, telemetry] = await Promise.all([
    db.getHealth(),
    db.getOverview({ range: '30d' }),
    db.getTelemetry({ windowHours: 24, limit: 200 }),
  ]);

  const mem = process.memoryUsage();
  const statusSamples = Array.from(appMetrics.httpRequestsByStatus.entries()).map(
    ([status, count]) => ({
      labels: { status: String(status) },
      value: count,
    })
  );

  const series: PrometheusMetricSeries[] = [
    {
      name: 'analytiq_process_uptime_seconds',
      help: 'AnalytiQ server uptime in seconds',
      type: 'gauge',
      samples: [{ labels: { service: 'analytiq' }, value: Number(process.uptime().toFixed(2)) }],
    },
    {
      name: 'analytiq_process_memory_bytes',
      help: 'AnalytiQ Node.js memory usage in bytes',
      type: 'gauge',
      samples: [
        { labels: { type: 'rss' }, value: mem.rss },
        { labels: { type: 'heap_used' }, value: mem.heapUsed },
        { labels: { type: 'heap_total' }, value: mem.heapTotal },
      ],
    },
    {
      name: 'analytiq_http_requests_total',
      help: 'Total HTTP requests served by AnalytiQ',
      type: 'counter',
      samples:
        statusSamples.length > 0
          ? statusSamples
          : [{ labels: { status: '200' }, value: appMetrics.httpRequestsTotal }],
    },
    {
      name: 'analytiq_db_query_duration_ms',
      help: 'Database health query round-trip latency in milliseconds',
      type: 'gauge',
      samples: [{ labels: { backend: health.backend }, value: health.latencyMs }],
    },
    {
      name: 'analytiq_db_rows_total',
      help: 'Persisted rows across AnalytiQ tables',
      type: 'gauge',
      samples: [
        { labels: { table: 'business_metrics' }, value: health.businessRowCount },
        { labels: { table: 'telemetry_samples' }, value: health.telemetrySampleCount },
        { labels: { table: 'report_exports' }, value: health.reportExportCount },
      ],
    },
    {
      name: 'analytiq_business_revenue_30d_usd',
      help: 'Trailing 30-day total revenue across all regions and segments in USD',
      type: 'gauge',
      samples: [{ labels: { window: '30d' }, value: overview.kpis.revenue.value }],
    },
    {
      name: 'analytiq_business_active_users_daily_avg',
      help: 'Trailing 30-day average daily active users',
      type: 'gauge',
      samples: [{ labels: { window: '30d' }, value: overview.kpis.activeUsers.value }],
    },
    {
      name: 'analytiq_business_conversion_rate_percent',
      help: 'Trailing 30-day conversion rate percentage',
      type: 'gauge',
      samples: [{ labels: { window: '30d' }, value: overview.kpis.conversionRate.value }],
    },
    {
      name: 'analytiq_business_net_margin_percent',
      help: 'Trailing 30-day net profit margin percentage',
      type: 'gauge',
      samples: [{ labels: { window: '30d' }, value: overview.kpis.netMargin.value }],
    },
  ];

  // Append latest ingested telemetry gauges (avoid duplicating built-in names)
  const existingNames = new Set(series.map((s) => s.name));
  for (const [metricName, sample] of Object.entries(telemetry.latestByMetric)) {
    const safeName = metricName.replace(/[^a-zA-Z0-9_:]/g, '_');
    if (existingNames.has(safeName)) continue;
    existingNames.add(safeName);
    series.push({
      name: safeName,
      help: `Latest ingested telemetry sample for ${safeName}`,
      type: 'gauge',
      samples: [{ labels: { ...sample.labels, source: sample.source }, value: sample.value }],
    });
  }

  return formatPrometheusExposition(series);
}
