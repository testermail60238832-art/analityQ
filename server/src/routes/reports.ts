import { Router } from 'express';
import { db } from '../db';

export const reportsRouter = Router();

reportsRouter.get('/', async (_req, res) => {
  try {
    const reports = await db.listReportExports();
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

reportsRouter.post('/', async (req, res) => {
  try {
    const { title, filters, summary } = req.body ?? {};
    if (!title || !filters || !summary) {
      res.status(400).json({ error: 'title, filters, and summary are required' });
      return;
    }
    const created = await db.saveReportExport({ title, filters, summary });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
