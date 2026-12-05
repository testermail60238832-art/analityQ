export type Region = 'North America' | 'Europe' | 'APAC' | 'LATAM';
export type Segment = 'Enterprise' | 'Mid-Market' | 'Self-Serve';
export type Channel =
  | 'Organic Search'
  | 'Paid Acquisition'
  | 'Direct'
  | 'Partner Referral'
  | 'Outbound Sales';
export type ProductTier = 'Starter' | 'Growth' | 'Enterprise' | 'Add-ons';

export interface BusinessMetricRow {
  id?: number;
  date: string; // YYYY-MM-DD
  region: Region;
  segment: Segment;
  channel: Channel;
  tier: ProductTier;
  revenue: number;
  cost: number;
  activeUsers: number;
  sessions: number;
  conversions: number;
  targetRevenue: number;
}

export interface TelemetrySample {
  id?: number;
  metricName: string;
  value: number;
  labels: Record<string, string>;
  source: 'seed' | 'prometheus' | 'json' | 'simulator';
  recordedAt: string; // ISO 8601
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

export interface AnalyticsFilter {
  range?: '7d' | '30d' | '90d' | 'custom';
  startDate?: string;
  endDate?: string;
  region?: string;
  segment?: string;
}

export interface KpiSummary {
  value: number;
  previousValue: number;
  deltaPercent: number;
  target: number;
  attainmentPercent: number;
  sparkline: Array<{ date: string; value: number }>;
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
  trends: Array<{
    date: string;
    revenue: number;
    activeUsers: number;
    conversionRate: number;
    netMargin: number;
    targetRevenue: number;
  }>;
  channelBreakdown: Array<{
    channel: string;
    revenue: number;
    activeUsers: number;
    conversionRate: number;
    netMargin: number;
    sharePercent: number;
  }>;
  tierBreakdown: Array<{
    tier: string;
    revenue: number;
    activeUsers: number;
    conversionRate: number;
    netMargin: number;
    sharePercent: number;
  }>;
  tableRows: Array<{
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
  }>;
}
