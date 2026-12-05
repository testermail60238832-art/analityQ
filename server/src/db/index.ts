import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import {
  AnalyticsFilter,
  BusinessMetricRow,
  OverviewResponse,
  ReportExportRecord,
  TelemetrySample,
} from '../types';
import {
  generateSeedBusinessMetrics,
  generateSeedReportExports,
  generateSeedTelemetrySamples,
} from './seed';

export type StorageBackend = 'postgresql' | 'local-fallback';

interface LocalStoreData {
  businessMetrics: BusinessMetricRow[];
  telemetrySamples: TelemetrySample[];
  reportExports: ReportExportRecord[];
  nextReportId: number;
  nextTelemetryId: number;
}

export interface HealthStats {
  backend: StorageBackend;
  connected: boolean;
  latencyMs: number;
  businessRowCount: number;
  telemetrySampleCount: number;
  reportExportCount: number;
}

class DatabaseManager {
  private pool: Pool | null = null;
  private backend: StorageBackend = 'local-fallback';
  private localData: LocalStoreData | null = null;
  private localFilePath: string;
  private initialized = false;

  constructor() {
    this.localFilePath = path.resolve(__dirname, '../../.local-data/analytiq.json');
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (databaseUrl) {
      try {
        const useSsl =
          process.env.NODE_ENV === 'production' ||
          databaseUrl.includes('render.com') ||
          databaseUrl.includes('sslmode=require');

        this.pool = new Pool({
          connectionString: databaseUrl,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
          max: 10,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 10_000,
        });

        await this.pool.query('SELECT 1');
        this.backend = 'postgresql';
        await this.ensurePostgresSchemaAndSeed();
        this.initialized = true;
        console.log('[AnalytiQ DB] Connected to PostgreSQL (SSL:', useSsl, ')');
        return;
      } catch (err) {
        console.warn(
          '[AnalytiQ DB] PostgreSQL connection failed, falling back to local store:',
          (err as Error).message
        );
        if (this.pool) {
          await this.pool.end().catch(() => {});
          this.pool = null;
        }
      }
    }

    this.backend = 'local-fallback';
    this.initLocalFallback();
    this.initialized = true;
    console.log('[AnalytiQ DB] Using local persistent fallback store:', this.localFilePath);
  }

  getBackend(): StorageBackend {
    return this.backend;
  }

  private async ensurePostgresSchemaAndSeed(): Promise<void> {
    if (!this.pool) return;

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS business_metrics (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        region TEXT NOT NULL,
        segment TEXT NOT NULL,
        channel TEXT NOT NULL,
        tier TEXT NOT NULL,
        revenue DOUBLE PRECISION NOT NULL,
        cost DOUBLE PRECISION NOT NULL,
        active_users INTEGER NOT NULL,
        sessions INTEGER NOT NULL,
        conversions INTEGER NOT NULL,
        target_revenue DOUBLE PRECISION NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_business_metrics_date ON business_metrics(date);
      CREATE INDEX IF NOT EXISTS idx_business_metrics_region_segment ON business_metrics(region, segment);

      CREATE TABLE IF NOT EXISTS telemetry_samples (
        id SERIAL PRIMARY KEY,
        metric_name TEXT NOT NULL,
        value DOUBLE PRECISION NOT NULL,
        labels JSONB NOT NULL DEFAULT '{}'::jsonb,
        source TEXT NOT NULL DEFAULT 'prometheus',
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_telemetry_metric_time ON telemetry_samples(metric_name, recorded_at DESC);

      CREATE TABLE IF NOT EXISTS report_exports (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        filters JSONB NOT NULL,
        summary JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const bizCountRes = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM business_metrics'
    );
    if (Number(bizCountRes.rows[0]?.count ?? 0) === 0) {
      const rows = generateSeedBusinessMetrics(90);
      await this.insertBusinessRowsPg(rows);
      console.log(`[AnalytiQ DB] Seeded ${rows.length} business metric rows into PostgreSQL`);
    }

    const telCountRes = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM telemetry_samples'
    );
    if (Number(telCountRes.rows[0]?.count ?? 0) === 0) {
      const samples = generateSeedTelemetrySamples(90);
      await this.insertTelemetrySamplesPg(samples);
      console.log(`[AnalytiQ DB] Seeded ${samples.length} telemetry samples into PostgreSQL`);
    }

    const repCountRes = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM report_exports'
    );
    if (Number(repCountRes.rows[0]?.count ?? 0) === 0) {
      const reports = generateSeedReportExports();
      for (const rep of reports) {
        await this.pool.query(
          'INSERT INTO report_exports (title, filters, summary, created_at) VALUES ($1, $2, $3, $4)',
          [rep.title, JSON.stringify(rep.filters), JSON.stringify(rep.summary), rep.createdAt]
        );
      }
    }
  }

  private async insertBusinessRowsPg(rows: BusinessMetricRow[]): Promise<void> {
    if (!this.pool || rows.length === 0) return;
    const chunkSize = 200;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const values: unknown[] = [];
        const placeholders = chunk
          .map((r, idx) => {
            const base = idx * 11;
            values.push(
              r.date,
              r.region,
              r.segment,
              r.channel,
              r.tier,
              r.revenue,
              r.cost,
              r.activeUsers,
              r.sessions,
              r.conversions,
              r.targetRevenue
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11})`;
          })
          .join(', ');

        await client.query(
          `INSERT INTO business_metrics
            (date, region, segment, channel, tier, revenue, cost, active_users, sessions, conversions, target_revenue)
           VALUES ${placeholders}`,
          values
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private async insertTelemetrySamplesPg(samples: TelemetrySample[]): Promise<TelemetrySample[]> {
    if (!this.pool || samples.length === 0) return [];
    const inserted: TelemetrySample[] = [];
    const chunkSize = 200;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < samples.length; i += chunkSize) {
        const chunk = samples.slice(i, i + chunkSize);
        const values: unknown[] = [];
        const placeholders = chunk
          .map((s, idx) => {
            const base = idx * 5;
            values.push(
              s.metricName,
              s.value,
              JSON.stringify(s.labels ?? {}),
              s.source ?? 'prometheus',
              s.recordedAt ?? new Date().toISOString()
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}::jsonb, $${base + 4}, $${base + 5}::timestamptz)`;
          })
          .join(', ');

        const res = await client.query<{
          id: number;
          metric_name: string;
          value: number;
          labels: Record<string, string>;
          source: TelemetrySample['source'];
          recorded_at: Date;
        }>(
          `INSERT INTO telemetry_samples (metric_name, value, labels, source, recorded_at)
           VALUES ${placeholders}
           RETURNING id, metric_name, value, labels, source, recorded_at`,
          values
        );
        for (const row of res.rows) {
          inserted.push({
            id: row.id,
            metricName: row.metric_name,
            value: Number(row.value),
            labels: row.labels ?? {},
            source: row.source,
            recordedAt: new Date(row.recorded_at).toISOString(),
          });
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return inserted;
  }

  private initLocalFallback(): void {
    const dir = path.dirname(this.localFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (fs.existsSync(this.localFilePath)) {
      try {
        const raw = fs.readFileSync(this.localFilePath, 'utf-8');
        const parsed = JSON.parse(raw) as LocalStoreData;
        if (
          Array.isArray(parsed.businessMetrics) &&
          parsed.businessMetrics.length > 0 &&
          Array.isArray(parsed.telemetrySamples)
        ) {
          this.localData = parsed;
          return;
        }
      } catch {
        // Re-seed if corrupted
      }
    }

    const businessMetrics = generateSeedBusinessMetrics(90).map((row, idx) => ({
      ...row,
      id: idx + 1,
    }));
    const telemetrySamples = generateSeedTelemetrySamples(90).map((sample, idx) => ({
      ...sample,
      id: idx + 1,
    }));
    const reportExports = generateSeedReportExports().map((rep, idx) => ({
      ...rep,
      id: idx + 1,
    }));

    this.localData = {
      businessMetrics,
      telemetrySamples,
      reportExports,
      nextReportId: reportExports.length + 1,
      nextTelemetryId: telemetrySamples.length + 1,
    };
    this.persistLocalFallback();
  }

  private persistLocalFallback(): void {
    if (!this.localData) return;
    fs.writeFileSync(this.localFilePath, JSON.stringify(this.localData), 'utf-8');
  }

  async getHealth(): Promise<HealthStats> {
    const start = performance.now();
    if (this.backend === 'postgresql' && this.pool) {
      const [bizRes, telRes, repRes] = await Promise.all([
        this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM business_metrics'),
        this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM telemetry_samples'),
        this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM report_exports'),
      ]);
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return {
        backend: 'postgresql',
        connected: true,
        latencyMs,
        businessRowCount: Number(bizRes.rows[0]?.count ?? 0),
        telemetrySampleCount: Number(telRes.rows[0]?.count ?? 0),
        reportExportCount: Number(repRes.rows[0]?.count ?? 0),
      };
    }

    const latencyMs = Number((performance.now() - start).toFixed(2));
    return {
      backend: 'local-fallback',
      connected: true,
      latencyMs,
      businessRowCount: this.localData?.businessMetrics.length ?? 0,
      telemetrySampleCount: this.localData?.telemetrySamples.length ?? 0,
      reportExportCount: this.localData?.reportExports.length ?? 0,
    };
  }

  async queryBusinessMetrics(
    startDate: string,
    endDate: string,
    region?: string,
    segment?: string
  ): Promise<BusinessMetricRow[]> {
    const hasRegion = region && region !== 'All Regions' && region !== 'All';
    const hasSegment = segment && segment !== 'All Segments' && segment !== 'All';

    if (this.backend === 'postgresql' && this.pool) {
      const params: unknown[] = [startDate, endDate];
      let sql = `
        SELECT id, to_char(date, 'YYYY-MM-DD') AS date, region, segment, channel, tier,
               revenue, cost, active_users, sessions, conversions, target_revenue
        FROM business_metrics
        WHERE date >= $1::date AND date <= $2::date
      `;
      if (hasRegion) {
        params.push(region);
        sql += ` AND region = $${params.length}`;
      }
      if (hasSegment) {
        params.push(segment);
        sql += ` AND segment = $${params.length}`;
      }
      sql += ' ORDER BY date ASC';

      const res = await this.pool.query<{
        id: number;
        date: string;
        region: BusinessMetricRow['region'];
        segment: BusinessMetricRow['segment'];
        channel: BusinessMetricRow['channel'];
        tier: BusinessMetricRow['tier'];
        revenue: number;
        cost: number;
        active_users: number;
        sessions: number;
        conversions: number;
        target_revenue: number;
      }>(sql, params);

      return res.rows.map((r) => ({
        id: r.id,
        date: r.date,
        region: r.region,
        segment: r.segment,
        channel: r.channel,
        tier: r.tier,
        revenue: Number(r.revenue),
        cost: Number(r.cost),
        activeUsers: Number(r.active_users),
        sessions: Number(r.sessions),
        conversions: Number(r.conversions),
        targetRevenue: Number(r.target_revenue),
      }));
    }

    const rows = this.localData?.businessMetrics ?? [];
    return rows.filter((r) => {
      if (r.date < startDate || r.date > endDate) return false;
      if (hasRegion && r.region !== region) return false;
      if (hasSegment && r.segment !== segment) return false;
      return true;
    });
  }

  async getDateBounds(): Promise<{ minDate: string; maxDate: string }> {
    if (this.backend === 'postgresql' && this.pool) {
      const res = await this.pool.query<{ min_date: string; max_date: string }>(
        `SELECT to_char(MIN(date), 'YYYY-MM-DD') AS min_date, to_char(MAX(date), 'YYYY-MM-DD') AS max_date FROM business_metrics`
      );
      const today = new Date().toISOString().slice(0, 10);
      return {
        minDate: res.rows[0]?.min_date ?? today,
        maxDate: res.rows[0]?.max_date ?? today,
      };
    }

    const rows = this.localData?.businessMetrics ?? [];
    if (rows.length === 0) {
      const today = new Date().toISOString().slice(0, 10);
      return { minDate: today, maxDate: today };
    }
    let minDate = rows[0].date;
    let maxDate = rows[0].date;
    for (const r of rows) {
      if (r.date < minDate) minDate = r.date;
      if (r.date > maxDate) maxDate = r.date;
    }
    return { minDate, maxDate };
  }

  async resolveDateRange(filter: AnalyticsFilter): Promise<{
    range: string;
    startDate: string;
    endDate: string;
    prevStartDate: string;
    prevEndDate: string;
  }> {
    const { maxDate } = await this.getDateBounds();
    const maxMs = Date.parse(`${maxDate}T00:00:00Z`);

    let startDate: string;
    let endDate: string;
    const range = filter.range ?? '30d';

    if (range === 'custom' && filter.startDate && filter.endDate) {
      startDate = filter.startDate;
      endDate = filter.endDate;
    } else {
      const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
      endDate = maxDate;
      startDate = new Date(maxMs - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    }

    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
    const prevEndDate = new Date(startMs - 86_400_000).toISOString().slice(0, 10);
    const prevStartDate = new Date(startMs - spanDays * 86_400_000).toISOString().slice(0, 10);

    return { range, startDate, endDate, prevStartDate, prevEndDate };
  }

  async getOverview(filter: AnalyticsFilter): Promise<OverviewResponse> {
    const region = filter.region && filter.region !== 'All' ? filter.region : 'All Regions';
    const segment = filter.segment && filter.segment !== 'All' ? filter.segment : 'All Segments';
    const { range, startDate, endDate, prevStartDate, prevEndDate } =
      await this.resolveDateRange(filter);

    const [currentRows, prevRowsRaw] = await Promise.all([
      this.queryBusinessMetrics(startDate, endDate, region, segment),
      this.queryBusinessMetrics(prevStartDate, prevEndDate, region, segment),
    ]);

    // If the requested range spans the entire 90d seeded history (so prev window is empty),
    // compare second half vs first half of the current window so deltas remain meaningful.
    let comparisonRows = prevRowsRaw;
    let currentForDelta = currentRows;
    if (comparisonRows.length === 0 && currentRows.length > 0) {
      const dates = Array.from(new Set(currentRows.map((r) => r.date))).sort();
      if (dates.length >= 2) {
        const mid = Math.floor(dates.length / 2);
        const midDate = dates[mid];
        comparisonRows = currentRows.filter((r) => r.date < midDate);
        currentForDelta = currentRows.filter((r) => r.date >= midDate);
      }
    }

    const sumMetrics = (rows: BusinessMetricRow[]) => {
      let revenue = 0;
      let cost = 0;
      let activeUsers = 0;
      let sessions = 0;
      let conversions = 0;
      let targetRevenue = 0;
      for (const r of rows) {
        revenue += r.revenue;
        cost += r.cost;
        activeUsers += r.activeUsers;
        sessions += r.sessions;
        conversions += r.conversions;
        targetRevenue += r.targetRevenue;
      }
      const conversionRate = sessions > 0 ? (conversions / sessions) * 100 : 0;
      const netMargin = revenue > 0 ? ((revenue - cost) / revenue) * 100 : 0;
      return { revenue, cost, activeUsers, sessions, conversions, targetRevenue, conversionRate, netMargin };
    };

    const curr = sumMetrics(currentRows);
    const currDeltaBase = sumMetrics(currentForDelta);
    const prev = sumMetrics(comparisonRows);

    const pctDelta = (cur: number, prv: number) => {
      if (prv === 0) return 0;
      return Number((((cur - prv) / Math.abs(prv)) * 100).toFixed(1));
    };

    // Group by date for trends & sparklines
    const byDate = new Map<string, BusinessMetricRow[]>();
    for (const r of currentRows) {
      const arr = byDate.get(r.date) ?? [];
      arr.push(r);
      byDate.set(r.date, arr);
    }

    const sortedDates = Array.from(byDate.keys()).sort();
    const trends = sortedDates.map((date) => {
      const agg = sumMetrics(byDate.get(date)!);
      return {
        date,
        revenue: Number(agg.revenue.toFixed(2)),
        activeUsers: agg.activeUsers,
        conversionRate: Number(agg.conversionRate.toFixed(2)),
        netMargin: Number(agg.netMargin.toFixed(2)),
        targetRevenue: Number(agg.targetRevenue.toFixed(2)),
      };
    });

    // Build Channel Breakdown
    const channelMap = new Map<string, BusinessMetricRow[]>();
    const tierMap = new Map<string, BusinessMetricRow[]>();
    const comboMap = new Map<string, BusinessMetricRow[]>();

    for (const r of currentRows) {
      const ch = channelMap.get(r.channel) ?? [];
      ch.push(r);
      channelMap.set(r.channel, ch);

      const tr = tierMap.get(r.tier) ?? [];
      tr.push(r);
      tierMap.set(r.tier, tr);

      const key = `${r.region}__${r.segment}__${r.channel}__${r.tier}`;
      const cb = comboMap.get(key) ?? [];
      cb.push(r);
      comboMap.set(key, cb);
    }

    const totalRev = curr.revenue || 1;

    const channelBreakdown = Array.from(channelMap.entries())
      .map(([channel, rows]) => {
        const agg = sumMetrics(rows);
        return {
          channel,
          revenue: Number(agg.revenue.toFixed(2)),
          activeUsers: agg.activeUsers,
          conversionRate: Number(agg.conversionRate.toFixed(2)),
          netMargin: Number(agg.netMargin.toFixed(2)),
          sharePercent: Number(((agg.revenue / totalRev) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const tierBreakdown = Array.from(tierMap.entries())
      .map(([tier, rows]) => {
        const agg = sumMetrics(rows);
        return {
          tier,
          revenue: Number(agg.revenue.toFixed(2)),
          activeUsers: agg.activeUsers,
          conversionRate: Number(agg.conversionRate.toFixed(2)),
          netMargin: Number(agg.netMargin.toFixed(2)),
          sharePercent: Number(((agg.revenue / totalRev) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const tableRows = Array.from(comboMap.entries())
      .map(([id, rows]) => {
        const agg = sumMetrics(rows);
        const sample = rows[0];
        const attainmentPercent =
          agg.targetRevenue > 0 ? Number(((agg.revenue / agg.targetRevenue) * 100).toFixed(1)) : 0;
        return {
          id,
          region: sample.region,
          segment: sample.segment,
          channel: sample.channel,
          tier: sample.tier,
          revenue: Number(agg.revenue.toFixed(2)),
          cost: Number(agg.cost.toFixed(2)),
          activeUsers: agg.activeUsers,
          sessions: agg.sessions,
          conversions: agg.conversions,
          conversionRate: Number(agg.conversionRate.toFixed(2)),
          netMargin: Number(agg.netMargin.toFixed(2)),
          targetRevenue: Number(agg.targetRevenue.toFixed(2)),
          attainmentPercent,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    // For Active Users KPI: report daily average active users over the period so 7d/30d/90d stay intuitive
    const dayCount = Math.max(1, sortedDates.length);
    const prevDayCount = Math.max(1, new Set(comparisonRows.map((r) => r.date)).size);

    const avgDailyUsers = Math.round(curr.activeUsers / dayCount);
    const currDeltaUsers = Math.round(
      currDeltaBase.activeUsers / Math.max(1, new Set(currentForDelta.map((r) => r.date)).size)
    );
    const prevAvgDailyUsers = Math.round(prev.activeUsers / prevDayCount);
    const usersTarget = Math.round(avgDailyUsers * 0.96 + 1200);

    const revTarget = Number(curr.targetRevenue.toFixed(2));
    const convTarget = 4.2;
    const marginTarget = 38.0;

    return {
      filters: {
        range,
        startDate,
        endDate,
        region,
        segment,
      },
      kpis: {
        revenue: {
          value: Number(curr.revenue.toFixed(2)),
          previousValue: Number(prev.revenue.toFixed(2)),
          deltaPercent: pctDelta(currDeltaBase.revenue, prev.revenue),
          target: revTarget,
          attainmentPercent: revTarget > 0 ? Number(((curr.revenue / revTarget) * 100).toFixed(1)) : 0,
          sparkline: trends.slice(-14).map((t) => ({ date: t.date, value: t.revenue })),
        },
        activeUsers: {
          value: avgDailyUsers,
          previousValue: prevAvgDailyUsers,
          deltaPercent: pctDelta(currDeltaUsers, prevAvgDailyUsers),
          target: usersTarget,
          attainmentPercent:
            usersTarget > 0 ? Number(((avgDailyUsers / usersTarget) * 100).toFixed(1)) : 0,
          sparkline: trends.slice(-14).map((t) => ({ date: t.date, value: t.activeUsers })),
        },
        conversionRate: {
          value: Number(curr.conversionRate.toFixed(2)),
          previousValue: Number(prev.conversionRate.toFixed(2)),
          deltaPercent: Number((currDeltaBase.conversionRate - prev.conversionRate).toFixed(2)),
          target: convTarget,
          attainmentPercent: Number(((curr.conversionRate / convTarget) * 100).toFixed(1)),
          sparkline: trends.slice(-14).map((t) => ({ date: t.date, value: t.conversionRate })),
        },
        netMargin: {
          value: Number(curr.netMargin.toFixed(2)),
          previousValue: Number(prev.netMargin.toFixed(2)),
          deltaPercent: Number((currDeltaBase.netMargin - prev.netMargin).toFixed(2)),
          target: marginTarget,
          attainmentPercent: Number(((curr.netMargin / marginTarget) * 100).toFixed(1)),
          sparkline: trends.slice(-14).map((t) => ({ date: t.date, value: t.netMargin })),
        },
      },
      trends,
      channelBreakdown,
      tierBreakdown,
      tableRows,
    };
  }

  async ingestTelemetry(samples: TelemetrySample[]): Promise<TelemetrySample[]> {
    if (samples.length === 0) return [];
    if (this.backend === 'postgresql' && this.pool) {
      return this.insertTelemetrySamplesPg(samples);
    }

    const store = this.localData!;
    const inserted: TelemetrySample[] = samples.map((s) => ({
      ...s,
      id: store.nextTelemetryId++,
      recordedAt: s.recordedAt || new Date().toISOString(),
      labels: s.labels || {},
    }));
    store.telemetrySamples.push(...inserted);
    // Keep local file bounded to latest 10,000 samples
    if (store.telemetrySamples.length > 10_000) {
      store.telemetrySamples = store.telemetrySamples.slice(-10_000);
    }
    this.persistLocalFallback();
    return inserted;
  }

  async getTelemetry(options: {
    metricName?: string;
    windowHours?: number;
    limit?: number;
  }): Promise<{
    metricNames: string[];
    samples: TelemetrySample[];
    latestByMetric: Record<string, TelemetrySample>;
  }> {
    const windowHours = options.windowHours ?? 24;
    const limit = Math.min(options.limit ?? 500, 2000);
    const cutoffIso = new Date(Date.now() - windowHours * 3_600_000).toISOString();

    if (this.backend === 'postgresql' && this.pool) {
      const [namesRes, latestRes] = await Promise.all([
        this.pool.query<{ metric_name: string }>(
          'SELECT DISTINCT metric_name FROM telemetry_samples ORDER BY metric_name ASC'
        ),
        this.pool.query<{
          id: number;
          metric_name: string;
          value: number;
          labels: Record<string, string>;
          source: TelemetrySample['source'];
          recorded_at: Date;
        }>(
          `SELECT DISTINCT ON (metric_name) id, metric_name, value, labels, source, recorded_at
           FROM telemetry_samples
           ORDER BY metric_name, recorded_at DESC`
        ),
      ]);

      const params: unknown[] = [cutoffIso];
      let sql = `
        SELECT id, metric_name, value, labels, source, recorded_at
        FROM telemetry_samples
        WHERE recorded_at >= $1::timestamptz
      `;
      if (options.metricName && options.metricName !== 'all') {
        params.push(options.metricName);
        sql += ` AND metric_name = $${params.length}`;
      }
      params.push(limit);
      sql += ` ORDER BY recorded_at ASC LIMIT $${params.length}`;

      const samplesRes = await this.pool.query<{
        id: number;
        metric_name: string;
        value: number;
        labels: Record<string, string>;
        source: TelemetrySample['source'];
        recorded_at: Date;
      }>(sql, params);

      const latestByMetric: Record<string, TelemetrySample> = {};
      for (const r of latestRes.rows) {
        latestByMetric[r.metric_name] = {
          id: r.id,
          metricName: r.metric_name,
          value: Number(r.value),
          labels: r.labels ?? {},
          source: r.source,
          recordedAt: new Date(r.recorded_at).toISOString(),
        };
      }

      return {
        metricNames: namesRes.rows.map((r) => r.metric_name),
        samples: samplesRes.rows.map((r) => ({
          id: r.id,
          metricName: r.metric_name,
          value: Number(r.value),
          labels: r.labels ?? {},
          source: r.source,
          recordedAt: new Date(r.recorded_at).toISOString(),
        })),
        latestByMetric,
      };
    }

    const all = this.localData?.telemetrySamples ?? [];
    const nameSet = new Set<string>();
    const latestByMetric: Record<string, TelemetrySample> = {};
    for (const s of all) {
      nameSet.add(s.metricName);
      const prev = latestByMetric[s.metricName];
      if (!prev || s.recordedAt >= prev.recordedAt) {
        latestByMetric[s.metricName] = s;
      }
    }

    const filtered = all
      .filter((s) => {
        if (s.recordedAt < cutoffIso) return false;
        if (options.metricName && options.metricName !== 'all' && s.metricName !== options.metricName) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .slice(-limit);

    return {
      metricNames: Array.from(nameSet).sort(),
      samples: filtered,
      latestByMetric,
    };
  }

  async getRecentIngestions(limit = 20): Promise<TelemetrySample[]> {
    if (this.backend === 'postgresql' && this.pool) {
      const res = await this.pool.query<{
        id: number;
        metric_name: string;
        value: number;
        labels: Record<string, string>;
        source: TelemetrySample['source'];
        recorded_at: Date;
      }>(
        `SELECT id, metric_name, value, labels, source, recorded_at
         FROM telemetry_samples
         ORDER BY recorded_at DESC, id DESC
         LIMIT $1`,
        [limit]
      );
      return res.rows.map((r) => ({
        id: r.id,
        metricName: r.metric_name,
        value: Number(r.value),
        labels: r.labels ?? {},
        source: r.source,
        recordedAt: new Date(r.recorded_at).toISOString(),
      }));
    }

    return [...(this.localData?.telemetrySamples ?? [])]
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .slice(0, limit);
  }

  async listReportExports(): Promise<ReportExportRecord[]> {
    if (this.backend === 'postgresql' && this.pool) {
      const res = await this.pool.query<{
        id: number;
        title: string;
        filters: ReportExportRecord['filters'];
        summary: ReportExportRecord['summary'];
        created_at: Date;
      }>('SELECT id, title, filters, summary, created_at FROM report_exports ORDER BY created_at DESC LIMIT 50');

      return res.rows.map((r) => ({
        id: r.id,
        title: r.title,
        filters: r.filters,
        summary: r.summary,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    }

    return [...(this.localData?.reportExports ?? [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  async saveReportExport(
    record: Omit<ReportExportRecord, 'id' | 'createdAt'>
  ): Promise<ReportExportRecord> {
    const createdAt = new Date().toISOString();
    if (this.backend === 'postgresql' && this.pool) {
      const res = await this.pool.query<{ id: number; created_at: Date }>(
        'INSERT INTO report_exports (title, filters, summary, created_at) VALUES ($1, $2, $3, $4) RETURNING id, created_at',
        [record.title, JSON.stringify(record.filters), JSON.stringify(record.summary), createdAt]
      );
      return {
        id: res.rows[0].id,
        ...record,
        createdAt: new Date(res.rows[0].created_at).toISOString(),
      };
    }

    const store = this.localData!;
    const created: ReportExportRecord = {
      id: store.nextReportId++,
      ...record,
      createdAt,
    };
    store.reportExports.unshift(created);
    this.persistLocalFallback();
    return created;
  }
}

export const db = new DatabaseManager();
