import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { env } from './config/env';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFound } from './middleware/error';
import authRoutes from './modules/auth/auth.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import doctorRoutes from './modules/doctors/doctor.routes';
import patientRoutes from './modules/patients/patient.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // behind Render / Vercel proxies → correct client IP for rate limiting
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.clientOrigins.includes(origin)),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

  /* ── Public ── */
  app.get('/', (_req, res) => {
    res.json({ name: 'Doctor Tracker API', version: '1.0.0', health: '/api/health' });
  });
  app.get('/api/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    res.status(db === 'connected' ? 200 : 503).json({ status: 'ok', db, uptime: Math.round(process.uptime()) });
  });
  app.use('/api/auth', authRoutes);

  /* ── Protected: everything below requires a valid session ── */
  app.use('/api/doctors', requireAuth, doctorRoutes);
  app.use('/api/patients', requireAuth, patientRoutes);
  app.use('/api/dashboard', requireAuth, dashboardRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
