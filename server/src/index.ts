import compression from 'compression';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { db } from './db';
import { analyticsRouter } from './routes/analytics';
import { healthRouter } from './routes/health';
import { metricsApiRouter, renderPrometheusMetricsEndpoint } from './routes/metrics';
import { reportsRouter } from './routes/reports';
import { appMetrics } from './utils/appMetrics';

const PORT = Number(process.env.PORT) || 3001;

async function bootstrap() {
  await db.init();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());
  app.use(cors());

  // Parse JSON and Prometheus text/plain payloads
  app.use(express.json({ limit: '2mb' }));
  app.use(
    express.text({
      type: ['text/*', 'application/openmetrics-text'],
      limit: '2mb',
    })
  );

  // Track HTTP requests
  app.use((req, res, next) => {
    res.on('finish', () => {
      appMetrics.recordRequest(res.statusCode);
    });
    next();
  });

  // API & Prometheus Routes
  app.use('/api/health', healthRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/metrics', metricsApiRouter);
  app.use('/api/reports', reportsRouter);

  app.get('/metrics', async (_req, res) => {
    try {
      const body = await renderPrometheusMetricsEndpoint();
      res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
      res.send(body);
    } catch (err) {
      res.status(500).send(`# Error generating metrics: ${(err as Error).message}\n`);
    }
  });

  // Serve compiled Vite frontend in production (or whenever client/dist exists)
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  const clientIndexHtml = path.join(clientDistDir, 'index.html');

  if (fs.existsSync(clientIndexHtml)) {
    app.use(
      express.static(clientDistDir, {
        maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
        index: false,
      })
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/metrics') {
        next();
        return;
      }
      res.sendFile(clientIndexHtml);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'AnalytiQ API',
        status: 'running',
        hint: 'Run "npm run build" to serve client/dist or start the Vite dev server on port 5173.',
      });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[AnalytiQ] Server listening on http://0.0.0.0:${PORT} (${process.env.NODE_ENV || 'development'}, db=${db.getBackend()})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[AnalytiQ] Fatal startup error:', err);
  process.exit(1);
});
