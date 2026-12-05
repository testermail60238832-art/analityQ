import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { OverviewResponse } from '../types';
import { formatCurrency, formatNumber, formatPercent } from './format';

export interface PdfExportOptions {
  title?: string;
  includeChannels?: boolean;
  includeTiers?: boolean;
  includeTableSnapshot?: boolean;
  maxTableRows?: number;
}

export function generateExecutivePdfReport(
  overview: OverviewResponse,
  options: PdfExportOptions = {}
): { filename: string } {
  const {
    title = 'AnalytiQ Executive Analytics Report',
    includeChannels = true,
    includeTiers = true,
    includeTableSnapshot = true,
    maxTableRows = 15,
  } = options;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(title, margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text(
    `Generated: ${new Date().toLocaleString('en-US')}  |  Range: ${overview.filters.startDate} to ${overview.filters.endDate} (${overview.filters.range})`,
    margin,
    58
  );
  doc.text(
    `Scope: Region = ${overview.filters.region}  |  Segment = ${overview.filters.segment}`,
    margin,
    73
  );

  let y = 110;

  // Section 1: Executive KPIs
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Executive KPI Summary', margin, y);
  y += 10;

  const { revenue, activeUsers, conversionRate, netMargin } = overview.kpis;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Metric', 'Current Value', 'Period Delta', 'Target', 'Attainment']],
    body: [
      [
        'Total Revenue',
        formatCurrency(revenue.value),
        `${revenue.deltaPercent >= 0 ? '+' : ''}${revenue.deltaPercent.toFixed(1)}%`,
        formatCurrency(revenue.target),
        formatPercent(revenue.attainmentPercent),
      ],
      [
        'Avg Daily Active Users',
        formatNumber(activeUsers.value),
        `${activeUsers.deltaPercent >= 0 ? '+' : ''}${activeUsers.deltaPercent.toFixed(1)}%`,
        formatNumber(activeUsers.target),
        formatPercent(activeUsers.attainmentPercent),
      ],
      [
        'Conversion Rate',
        formatPercent(conversionRate.value, 2),
        `${conversionRate.deltaPercent >= 0 ? '+' : ''}${conversionRate.deltaPercent.toFixed(2)} pts`,
        formatPercent(conversionRate.target, 1),
        formatPercent(conversionRate.attainmentPercent),
      ],
      [
        'Net Margin',
        formatPercent(netMargin.value, 1),
        `${netMargin.deltaPercent >= 0 ? '+' : ''}${netMargin.deltaPercent.toFixed(2)} pts`,
        formatPercent(netMargin.target, 1),
        formatPercent(netMargin.attainmentPercent),
      ],
    ],
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Section 2: Trend Summary
  if (overview.trends.length > 0) {
    const peakDay = overview.trends.reduce(
      (best, cur) => (cur.revenue > best.revenue ? cur : best),
      overview.trends[0]
    );
    const avgDailyRev =
      overview.trends.reduce((acc, cur) => acc + cur.revenue, 0) / overview.trends.length;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('2. Time-Series Trend Summary', margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Observed ${overview.trends.length} days (${overview.filters.startDate} – ${overview.filters.endDate}). Average daily revenue: ${formatCurrency(avgDailyRev)}. Peak day: ${peakDay.date} at ${formatCurrency(peakDay.revenue)} (${formatNumber(peakDay.activeUsers)} active users, ${formatPercent(peakDay.netMargin)} net margin).`,
      margin,
      y,
      { maxWidth: pageWidth - margin * 2 }
    );
    y += 32;
  }

  // Section 3: Channel & Tier Breakdown
  if (includeChannels && overview.channelBreakdown.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('3. Performance by Acquisition Channel', margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Channel', 'Revenue', 'Share', 'Active Users', 'Conv. Rate', 'Net Margin']],
      body: overview.channelBreakdown.map((c) => [
        c.channel,
        formatCurrency(c.revenue),
        formatPercent(c.sharePercent),
        formatNumber(c.activeUsers),
        formatPercent(c.conversionRate, 2),
        formatPercent(c.netMargin, 1),
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  }

  if (includeTiers && overview.tierBreakdown.length > 0) {
    if (y > 680) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('4. Performance by Product Tier', margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Product Tier', 'Revenue', 'Share', 'Active Users', 'Conv. Rate', 'Net Margin']],
      body: overview.tierBreakdown.map((t) => [
        t.tier,
        formatCurrency(t.revenue),
        formatPercent(t.sharePercent),
        formatNumber(t.activeUsers),
        formatPercent(t.conversionRate, 2),
        formatPercent(t.netMargin, 1),
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  }

  // Section 5: KPI Table Snapshot
  if (includeTableSnapshot && overview.tableRows.length > 0) {
    if (y > 640) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('5. KPI Breakdown Table Snapshot', margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Region', 'Segment', 'Channel', 'Tier', 'Revenue', 'Conv.', 'Margin', 'Target %']],
      body: overview.tableRows.slice(0, maxTableRows).map((r) => [
        r.region,
        r.segment,
        r.channel,
        r.tier,
        formatCurrency(r.revenue),
        formatPercent(r.conversionRate, 2),
        formatPercent(r.netMargin, 1),
        formatPercent(r.attainmentPercent, 1),
      ]),
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [79, 70, 229], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  }

  // Page footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `AnalytiQ Business Analytics Platform  •  Page ${i} of ${pageCount}`,
      margin,
      doc.internal.pageSize.getHeight() - 22
    );
  }

  const filename = `analytiq-report-${overview.filters.startDate}-to-${overview.filters.endDate}.pdf`;
  doc.save(filename);
  return { filename };
}
