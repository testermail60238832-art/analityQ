import { KpiTableRow } from '../types';

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadKpiCsv(rows: KpiTableRow[], filename: string): void {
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

  const csvRows = [
    headers.join(','),
    ...rows.map((r) =>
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
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
