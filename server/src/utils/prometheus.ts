import { TelemetrySample } from '../types';

const LINE_REGEX =
  /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?:\s+(\d+))?$/;

function parseLabels(rawLabels?: string): Record<string, string> {
  if (!rawLabels || !rawLabels.trim()) return {};
  const labels: Record<string, string> = {};
  const pairRegex = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"((?:[^"\\]|\\.)*)"/g;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(rawLabels)) !== null) {
    labels[match[1]] = match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return labels;
}

export function parsePrometheusExposition(
  text: string,
  source: TelemetrySample['source'] = 'prometheus'
): TelemetrySample[] {
  const samples: TelemetrySample[] = [];
  const lines = text.split(/\r?\n/);
  const nowIso = new Date().toISOString();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = LINE_REGEX.exec(line);
    if (!match) continue;

    const [, metricName, rawLabels, rawValue, rawTs] = match;
    const value = Number(rawValue);
    if (!Number.isFinite(value)) continue;

    let recordedAt = nowIso;
    if (rawTs) {
      const tsNum = Number(rawTs);
      if (Number.isFinite(tsNum) && tsNum > 0) {
        // Prometheus timestamps can be in milliseconds (> 1e12) or seconds
        const ms = tsNum > 1e12 ? tsNum : tsNum * 1000;
        recordedAt = new Date(ms).toISOString();
      }
    }

    samples.push({
      metricName,
      value,
      labels: parseLabels(rawLabels),
      source,
      recordedAt,
    });
  }

  return samples;
}

export function parseJsonMetrics(
  payload: unknown,
  defaultSource: TelemetrySample['source'] = 'json'
): TelemetrySample[] {
  const items: unknown[] = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { samples?: unknown[] }).samples)
      ? (payload as { samples: unknown[] }).samples
      : payload && typeof payload === 'object'
        ? [payload]
        : [];

  const samples: TelemetrySample[] = [];
  const nowIso = new Date().toISOString();

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const metricName = String(record.metricName ?? record.name ?? record.metric ?? '').trim();
    const value = Number(record.value);
    if (!metricName || !Number.isFinite(value)) continue;

    const rawLabels = record.labels;
    const labels: Record<string, string> = {};
    if (rawLabels && typeof rawLabels === 'object' && !Array.isArray(rawLabels)) {
      for (const [k, v] of Object.entries(rawLabels as Record<string, unknown>)) {
        if (v !== undefined && v !== null) {
          labels[String(k)] = String(v);
        }
      }
    }

    const rawSource = String(record.source ?? defaultSource);
    const source: TelemetrySample['source'] =
      rawSource === 'prometheus' || rawSource === 'simulator' || rawSource === 'seed'
        ? rawSource
        : defaultSource;

    const ts = record.recordedAt ?? record.timestamp;
    let recordedAt = nowIso;
    if (typeof ts === 'string' && !Number.isNaN(Date.parse(ts))) {
      recordedAt = new Date(ts).toISOString();
    } else if (typeof ts === 'number' && Number.isFinite(ts)) {
      recordedAt = new Date(ts > 1e12 ? ts : ts * 1000).toISOString();
    }

    samples.push({
      metricName,
      value,
      labels,
      source,
      recordedAt,
    });
  }

  return samples;
}

function escapeLabelValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export function formatLabels(labels: Record<string, string>): string {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  const body = entries.map(([k, v]) => `${k}="${escapeLabelValue(v)}"`).join(',');
  return `{${body}}`;
}

export interface PrometheusMetricSeries {
  name: string;
  help: string;
  type: 'gauge' | 'counter';
  samples: Array<{
    labels: Record<string, string>;
    value: number;
  }>;
}

export function formatPrometheusExposition(seriesList: PrometheusMetricSeries[]): string {
  const blocks: string[] = [];
  for (const series of seriesList) {
    if (series.samples.length === 0) continue;
    const lines = [
      `# HELP ${series.name} ${series.help}`,
      `# TYPE ${series.name} ${series.type}`,
    ];
    for (const sample of series.samples) {
      lines.push(`${series.name}${formatLabels(sample.labels)} ${sample.value}`);
    }
    blocks.push(lines.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
