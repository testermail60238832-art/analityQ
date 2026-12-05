export type NavSection =
  | 'overview'
  | 'kpi-reports'
  | 'telemetry'
  | 'pdf-exports'
  | 'system-health';

export type DateRangePreset = '7d' | '30d' | '90d' | 'custom';

export interface FilterState {
  range: DateRangePreset;
  startDate?: string;
  endDate?: string;
  region: string;
  segment: string;
}

export interface KpiSummary {
  value: number;
  previousValue: number;
  deltaPercent: number;
  target: number;
  attainmentPercent: number;
  sparkline: Array<{ date: string; value: number }>;
}

export interface TrendPoint {
  date: string;
  revenue: number;
  activeUsers: number;
  conversionRate: number;
  netMargin: number;
  targetRevenue: number;
}

export interface ChannelBreakdownItem {
  channel: string;
  revenue: number;
  activeUsers: number;
  conversionRate: number;
  netMargin: number;
  sharePercent: number;
}

export interface TierBreakdownItem {
  tier: string;
  revenue: number;
  activeUsers: number;
  conversionRate: number;
  netMargin: number;
  sharePercent: number;
}

export interface KpiTableRow {
  id: string;
  region: string;
  segment: string;
  channel: string;
  tier: string;
  revenue: number;
  cost: number;
  activeUsers: number;
  sessions: number;
  conversions: number;
  conversionRate: number;
  netMargin: number;
  targetRevenue: number;
  attainmentPercent: number;
}

export interface OverviewResponse {
  filters: {
    range: string;
    startDate: string;
    endDate: string;
    region: string;
    segment: string;
  };
  kpis: {
    revenue: KpiSummary;
    activeUsers: KpiSummary;
    conversionRate: KpiSummary;
    netMargin: KpiSummary;
  };
  trends: TrendPoint[];
  channelBreakdown: ChannelBreakdownItem[];
  tierBreakdown: TierBreakdownItem[];
  tableRows: KpiTableRow[];
}

export interface TelemetrySample {
  id?: number;
  metricName: string;
  value: number;
  labels: Record<string, string>;
  source: 'seed' | 'prometheus' | 'json' | 'simulator';
  recordedAt: string;
}

export interface TelemetryResponse {
  metricNames: string[];
  samples: TelemetrySample[];
  latestByMetric: Record<string, TelemetrySample>;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  };
  database: {
    backend: 'postgresql' | 'local-fallback';
    connected: boolean;
    latencyMs: number;
    businessRowCount: number;
    telemetrySampleCount: number;
    reportExportCount: number;
  };
  httpRequestsTotal: number;
  ingestedSamplesTotal: number;
  timestamp: string;
}

export interface ReportExportRecord {
  id: number;
  title: string;
  filters: {
    range: string;
    startDate: string;
    endDate: string;
    region: string;
    segment: string;
  };
  summary: {
    revenue: number;
    activeUsers: number;
    conversionRate: number;
    netMargin: number;
    rowCount: number;
  };
  createdAt: string;
}
