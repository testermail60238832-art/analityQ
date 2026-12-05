import React from 'react';
import { DollarSign, Percent, TrendingUp, Users } from 'lucide-react';
import { BreakdownCharts } from '../components/BreakdownCharts';
import { KpiCard } from '../components/KpiCard';
import { TrendChart } from '../components/TrendChart';
import { OverviewResponse } from '../types';
import { formatCurrency, formatNumber, formatPercent } from '../utils/format';

interface OverviewViewProps {
  data: OverviewResponse;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ data }) => {
  const { kpis, trends, channelBreakdown, tierBreakdown } = data;

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Revenue"
          formattedValue={formatCurrency(kpis.revenue.value)}
          formattedTarget={formatCurrency(kpis.revenue.target)}
          kpi={kpis.revenue}
          deltaSuffix="%"
          accentColor="#4f46e5"
          gradientId="kpi-rev"
          icon={<DollarSign className="h-4 w-4" />}
        />
        <KpiCard
          title="Active Users (Daily Avg)"
          formattedValue={formatNumber(kpis.activeUsers.value)}
          formattedTarget={formatNumber(kpis.activeUsers.target)}
          kpi={kpis.activeUsers}
          deltaSuffix="%"
          accentColor="#06b6d4"
          gradientId="kpi-users"
          icon={<Users className="h-4 w-4" />}
        />
        <KpiCard
          title="Conversion Rate"
          formattedValue={formatPercent(kpis.conversionRate.value, 2)}
          formattedTarget={formatPercent(kpis.conversionRate.target, 1)}
          kpi={kpis.conversionRate}
          deltaSuffix=" pts"
          accentColor="#10b981"
          gradientId="kpi-conv"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          title="Net Margin"
          formattedValue={formatPercent(kpis.netMargin.value, 1)}
          formattedTarget={formatPercent(kpis.netMargin.target, 1)}
          kpi={kpis.netMargin}
          deltaSuffix=" pts"
          accentColor="#f59e0b"
          gradientId="kpi-margin"
          icon={<Percent className="h-4 w-4" />}
        />
      </div>

      {/* Time-Series Trend Chart */}
      <TrendChart data={trends} />

      {/* Breakdown Charts */}
      <BreakdownCharts channels={channelBreakdown} tiers={tierBreakdown} />
    </div>
  );
};
