import {
  BusinessMetricRow,
  Channel,
  ProductTier,
  Region,
  ReportExportRecord,
  Segment,
  TelemetrySample,
} from '../types';

// Deterministic PRNG (Mulberry32) so seeded data is consistent and realistic
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface DimensionCombo {
  region: Region;
  segment: Segment;
  channel: Channel;
  tier: ProductTier;
  baseRevenue: number;
  baseUsers: number;
  baseConvRate: number;
  baseMargin: number;
}

const DIMENSION_COMBOS: DimensionCombo[] = [
  {
    region: 'North America',
    segment: 'Enterprise',
    channel: 'Outbound Sales',
    tier: 'Enterprise',
    baseRevenue: 18500,
    baseUsers: 1420,
    baseConvRate: 0.048,
    baseMargin: 0.42,
  },
  {
    region: 'North America',
    segment: 'Mid-Market',
    channel: 'Organic Search',
    tier: 'Growth',
    baseRevenue: 11200,
    baseUsers: 2680,
    baseConvRate: 0.041,
    baseMargin: 0.37,
  },
  {
    region: 'North America',
    segment: 'Self-Serve',
    channel: 'Paid Acquisition',
    tier: 'Starter',
    baseRevenue: 6400,
    baseUsers: 4120,
    baseConvRate: 0.032,
    baseMargin: 0.29,
  },
  {
    region: 'Europe',
    segment: 'Enterprise',
    channel: 'Partner Referral',
    tier: 'Enterprise',
    baseRevenue: 13800,
    baseUsers: 1090,
    baseConvRate: 0.044,
    baseMargin: 0.39,
  },
  {
    region: 'Europe',
    segment: 'Mid-Market',
    channel: 'Direct',
    tier: 'Growth',
    baseRevenue: 8900,
    baseUsers: 2150,
    baseConvRate: 0.038,
    baseMargin: 0.35,
  },
  {
    region: 'Europe',
    segment: 'Self-Serve',
    channel: 'Organic Search',
    tier: 'Add-ons',
    baseRevenue: 4700,
    baseUsers: 2890,
    baseConvRate: 0.035,
    baseMargin: 0.44,
  },
  {
    region: 'APAC',
    segment: 'Enterprise',
    channel: 'Outbound Sales',
    tier: 'Enterprise',
    baseRevenue: 10900,
    baseUsers: 960,
    baseConvRate: 0.043,
    baseMargin: 0.38,
  },
  {
    region: 'APAC',
    segment: 'Mid-Market',
    channel: 'Paid Acquisition',
    tier: 'Growth',
    baseRevenue: 7600,
    baseUsers: 2340,
    baseConvRate: 0.034,
    baseMargin: 0.31,
  },
  {
    region: 'APAC',
    segment: 'Self-Serve',
    channel: 'Direct',
    tier: 'Starter',
    baseRevenue: 4950,
    baseUsers: 3560,
    baseConvRate: 0.031,
    baseMargin: 0.32,
  },
  {
    region: 'LATAM',
    segment: 'Mid-Market',
    channel: 'Partner Referral',
    tier: 'Growth',
    baseRevenue: 5200,
    baseUsers: 1580,
    baseConvRate: 0.033,
    baseMargin: 0.33,
  },
  {
    region: 'LATAM',
    segment: 'Self-Serve',
    channel: 'Paid Acquisition',
    tier: 'Starter',
    baseRevenue: 3100,
    baseUsers: 2210,
    baseConvRate: 0.028,
    baseMargin: 0.27,
  },
  {
    region: 'North America',
    segment: 'Enterprise',
    channel: 'Direct',
    tier: 'Add-ons',
    baseRevenue: 7400,
    baseUsers: 840,
    baseConvRate: 0.052,
    baseMargin: 0.49,
  },
];

function formatDateYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateSeedBusinessMetrics(days = 90): BusinessMetricRow[] {
  const rng = createRng(20261205);
  const rows: BusinessMetricRow[] = [];
  const today = new Date();
  const endUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  for (let i = days - 1; i >= 0; i--) {
    const dayDate = new Date(endUtc.getTime() - i * 86_400_000);
    const dateStr = formatDateYmd(dayDate);
    const dayOfWeek = dayDate.getUTCDay(); // 0=Sun, 6=Sat
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    // Progress factor from 0 -> 1 over the 90-day window (+18% secular growth)
    const progress = (days - 1 - i) / Math.max(1, days - 1);
    const growthFactor = 0.92 + progress * 0.22;
    const weekdayFactor = isWeekend ? 0.78 : 1.06;

    for (const combo of DIMENSION_COMBOS) {
      const noise = 0.91 + rng() * 0.18;
      const userNoise = 0.93 + rng() * 0.15;
      const marginNoise = (rng() - 0.5) * 0.04;
      const convNoise = (rng() - 0.5) * 0.006;

      // Enterprise dips slightly more on weekends; Self-Serve stays steady
      const segWeekendFactor =
        isWeekend && combo.segment === 'Enterprise'
          ? 0.72
          : isWeekend && combo.segment === 'Self-Serve'
            ? 0.94
            : weekdayFactor;

      const revenue = Math.round(
        combo.baseRevenue * growthFactor * segWeekendFactor * noise * 100
      ) / 100;

      const margin = Math.min(
        0.65,
        Math.max(0.18, combo.baseMargin + progress * 0.025 + marginNoise)
      );
      const cost = Math.round(revenue * (1 - margin) * 100) / 100;

      const activeUsers = Math.max(
        50,
        Math.round(combo.baseUsers * (0.94 + progress * 0.19) * segWeekendFactor * userNoise)
      );

      const sessions = Math.max(
        activeUsers,
        Math.round(activeUsers * (1.25 + rng() * 0.35))
      );

      const convRate = Math.min(
        0.12,
        Math.max(0.015, combo.baseConvRate + progress * 0.004 + convNoise)
      );
      const conversions = Math.max(1, Math.round(sessions * convRate));

      // Target tracks slightly smooth curve around ~97-104% attainment
      const targetRevenue = Math.round(
        combo.baseRevenue * (0.95 + progress * 0.19) * segWeekendFactor * 100
      ) / 100;

      rows.push({
        date: dateStr,
        region: combo.region,
        segment: combo.segment,
        channel: combo.channel,
        tier: combo.tier,
        revenue,
        cost,
        activeUsers,
        sessions,
        conversions,
        targetRevenue,
      });
    }
  }

  return rows;
}

export function generateSeedTelemetrySamples(days = 90): TelemetrySample[] {
  const rng = createRng(90421);
  const samples: TelemetrySample[] = [];
  const now = new Date();
  const baseMs = now.getTime();

  // 1) Daily baseline points across the 90-day window
  for (let i = days - 1; i >= 1; i--) {
    const ts = new Date(baseMs - i * 86_400_000).toISOString();
    const spike = i % 19 === 0 ? 1.45 : 1;

    samples.push(
      {
        metricName: 'analytiq_api_latency_p95_ms',
        value: Number(((118 + rng() * 44) * spike).toFixed(2)),
        labels: { service: 'api-gateway', region: 'us-east' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_error_rate_percent',
        value: Number(((0.28 + rng() * 0.42) * (spike > 1 ? 2.4 : 1)).toFixed(3)),
        labels: { service: 'api-gateway', env: 'production' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_throughput_rps',
        value: Number((410 + rng() * 190 + (days - i) * 1.4).toFixed(1)),
        labels: { service: 'ingestion', cluster: 'render-web' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_db_pool_utilization_percent',
        value: Number(((38 + rng() * 28) * (spike > 1 ? 1.25 : 1)).toFixed(2)),
        labels: { database: 'analytiq-db', role: 'primary' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_checkout_queue_depth',
        value: Math.round((6 + rng() * 14) * (spike > 1 ? 1.9 : 1)),
        labels: { worker: 'billing-sync' },
        source: 'seed',
        recordedAt: ts,
      }
    );
  }

  // 2) Fine-grained last 24 hours (every 30 minutes = 48 points) for crisp live Grafana-style charts
  for (let i = 48; i >= 0; i--) {
    const ts = new Date(baseMs - i * 30 * 60_000).toISOString();
    const wave = Math.sin((48 - i) / 5) * 18;
    const isIncidentWindow = i >= 12 && i <= 15;

    samples.push(
      {
        metricName: 'analytiq_api_latency_p95_ms',
        value: Number(
          Math.max(75, 132 + wave + rng() * 26 + (isIncidentWindow ? 115 : 0)).toFixed(2)
        ),
        labels: { service: 'api-gateway', region: 'us-east' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_error_rate_percent',
        value: Number(
          Math.max(0.05, 0.34 + rng() * 0.31 + (isIncidentWindow ? 1.85 : 0)).toFixed(3)
        ),
        labels: { service: 'api-gateway', env: 'production' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_throughput_rps',
        value: Number((520 + wave * 3.2 + rng() * 55).toFixed(1)),
        labels: { service: 'ingestion', cluster: 'render-web' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_db_pool_utilization_percent',
        value: Number(
          Math.min(96, 44 + wave * 0.45 + rng() * 14 + (isIncidentWindow ? 24 : 0)).toFixed(2)
        ),
        labels: { database: 'analytiq-db', role: 'primary' },
        source: 'seed',
        recordedAt: ts,
      },
      {
        metricName: 'analytiq_checkout_queue_depth',
        value: Math.max(1, Math.round(9 + rng() * 8 + (isIncidentWindow ? 22 : 0))),
        labels: { worker: 'billing-sync' },
        source: 'seed',
        recordedAt: ts,
      }
    );
  }

  return samples;
}

export function generateSeedReportExports(): Omit<ReportExportRecord, 'id'>[] {
  const now = Date.now();
  return [
    {
      title: 'Q4 Executive Performance Snapshot',
      filters: {
        range: '30d',
        startDate: formatDateYmd(new Date(now - 29 * 86_400_000)),
        endDate: formatDateYmd(new Date(now)),
        region: 'All Regions',
        segment: 'All Segments',
      },
      summary: {
        revenue: 3145820,
        activeUsers: 845120,
        conversionRate: 3.84,
        netMargin: 36.4,
        rowCount: 12,
      },
      createdAt: new Date(now - 3 * 86_400_000).toISOString(),
    },
    {
      title: 'Enterprise North America Weekly Review',
      filters: {
        range: '7d',
        startDate: formatDateYmd(new Date(now - 6 * 86_400_000)),
        endDate: formatDateYmd(new Date(now)),
        region: 'North America',
        segment: 'Enterprise',
      },
      summary: {
        revenue: 198420,
        activeUsers: 16840,
        conversionRate: 4.92,
        netMargin: 44.1,
        rowCount: 2,
      },
      createdAt: new Date(now - 86_400_000).toISOString(),
    },
  ];
}
