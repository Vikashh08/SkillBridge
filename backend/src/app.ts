import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { adminRouter } from './routes/admin.js';
import { analyticsRouter } from './routes/analytics.js';
import { authRouter } from './routes/auth.js';
import { coursesRouter } from './routes/courses.js';
import { integrationsRouter } from './routes/integrations.js';
import { jobsRouter } from './routes/jobs.js';
import { matchesRouter } from './routes/matches.js';
import { notificationsRouter } from './routes/notifications.js';
import { onetRouter } from './routes/onet.js';
import { portfoliosRouter } from './routes/portfolios.js';
import { studentsRouter } from './routes/students.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', service: 'skillbridge-backend', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', service: 'skillbridge-backend', database: 'disconnected' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/onet', onetRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/portfolios', portfoliosRouter);
  app.use('/api/jobs', jobsRouter);
  app.use('/api', matchesRouter);
  app.use('/api/courses', coursesRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/integrations', integrationsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin', adminRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
