import { Router } from 'express';
import { db } from '../db';
import { appMetrics } from '../utils/appMetrics';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    const dbHealth = await db.getHealth();
    appMetrics.lastDbQueryMs = dbHealth.latencyMs;
    const mem = process.memoryUsage();

    res.json({
      status: 'ok',
      service: 'analytiq',
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.round(process.uptime()),
      memory: {
        rssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
        heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
        heapTotalMb: Number((mem.heapTotal / 1024 / 1024).toFixed(1)),
      },
      database: dbHealth,
      httpRequestsTotal: appMetrics.httpRequestsTotal,
      ingestedSamplesTotal: appMetrics.ingestedSamplesTotal,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      service: 'analytiq',
      error: (err as Error).message,
      timestamp: new Date().toISOString(),
    });
  }
});
