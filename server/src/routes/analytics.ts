import { Router } from 'express';
import { db } from '../db';
import { AnalyticsFilter } from '../types';

export const analyticsRouter = Router();

function parseFilter(query: Record<string, unknown>): AnalyticsFilter {
  const rawRange = String(query.range ?? '30d');
  const range: AnalyticsFilter['range'] =
    rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === 'custom'
      ? rawRange
      : '30d';

  return {
    range,
    startDate: query.startDate ? String(query.startDate) : undefined,
    endDate: query.endDate ? String(query.endDate) : undefined,
    region: query.region ? String(query.region) : 'All Regions',
    segment: query.segment ? String(query.segment) : 'All Segments',
  };
}

analyticsRouter.get('/overview', async (req, res) => {
  try {
    const filter = parseFilter(req.query as Record<string, unknown>);
    const overview = await db.getOverview(filter);
    res.json(overview);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

analyticsRouter.get('/export.csv', async (req, res) => {
  try {
    const filter = parseFilter(req.query as Record<string, unknown>);
    const overview = await db.getOverview(filter);

    const headers = [
      'Region',
      'Segment',
      'Channel',
      'Product Tier',
      'Revenue (USD)',
      'Cost (USD)',
      'Active Users',
      'Sessions',
      'Conversions',
      'Conversion Rate (%)',
      'Net Margin (%)',
      'Target Revenue (USD)',
      'Target Attainment (%)',
    ];

    const escapeCsv = (v: unknown) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };

    const lines = [headers.join(',')];
    for (const r of overview.tableRows) {
      lines.push(
        [
          r.region,
          r.segment,
          r.channel,
          r.tier,
          r.revenue.toFixed(2),
          r.cost.toFixed(2),
          r.activeUsers,
          r.sessions,
          r.conversions,
          r.conversionRate.toFixed(2),
          r.netMargin.toFixed(2),
          r.targetRevenue.toFixed(2),
          r.attainmentPercent.toFixed(1),
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="analytiq-kpi-report-${overview.filters.startDate}-to-${overview.filters.endDate}.csv"`
    );
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
