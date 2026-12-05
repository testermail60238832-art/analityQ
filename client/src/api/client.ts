import {
  FilterState,
  HealthResponse,
  OverviewResponse,
  ReportExportRecord,
  TelemetryResponse,
  TelemetrySample,
} from '../types';

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      search.set(k, String(v));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview(filters: FilterState): Promise<OverviewResponse> {
    const q = buildQuery({
      range: filters.range,
      startDate: filters.range === 'custom' ? filters.startDate : undefined,
      endDate: filters.range === 'custom' ? filters.endDate : undefined,
      region: filters.region,
      segment: filters.segment,
    });
    return fetchJson<OverviewResponse>(`/api/analytics/overview${q}`);
  },

  getTelemetry(options: {
    metric?: string;
    windowHours?: number;
    limit?: number;
  }): Promise<TelemetryResponse> {
    const q = buildQuery({
      metric: options.metric,
      windowHours: options.windowHours,
      limit: options.limit,
    });
    return fetchJson<TelemetryResponse>(`/api/metrics/telemetry${q}`);
  },

  getRecentIngestions(limit = 15): Promise<{ samples: TelemetrySample[] }> {
    return fetchJson<{ samples: TelemetrySample[] }>(`/api/metrics/recent?limit=${limit}`);
  },

  ingestMetricsExposition(
    exposition: string,
    source: 'prometheus' | 'simulator' = 'prometheus'
  ): Promise<{ ingested: number; samples: TelemetrySample[]; timestamp: string }> {
    return fetchJson('/api/metrics/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exposition, source }),
    });
  },

  ingestMetricsJson(
    samples: Array<{
      metricName: string;
      value: number;
      labels?: Record<string, string>;
      source?: string;
    }>
  ): Promise<{ ingested: number; samples: TelemetrySample[]; timestamp: string }> {
    return fetchJson('/api/metrics/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ samples }),
    });
  },

  async getPrometheusMetricsText(): Promise<string> {
    const res = await fetch('/metrics');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  },

  getHealth(): Promise<HealthResponse> {
    return fetchJson<HealthResponse>('/api/health');
  },

  getReports(): Promise<{ reports: ReportExportRecord[] }> {
    return fetchJson<{ reports: ReportExportRecord[] }>('/api/reports');
  },

  saveReport(payload: {
    title: string;
    filters: OverviewResponse['filters'];
    summary: ReportExportRecord['summary'];
  }): Promise<ReportExportRecord> {
    return fetchJson<ReportExportRecord>('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
};
