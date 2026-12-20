import express from 'express';
import compression from 'compression';
import morgan from 'morgan';
import { env } from './config/env.js';
import { corsMiddleware, helmetMiddleware, mongoSanitizeMiddleware } from './middleware/security.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/healthRoutes.js';
import reconciliationRoutes from './routes/reconciliationRoutes.js';

const app = express();

// Trust proxy headers when deployed behind Render / Railway / Nginx / Cloudflare
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Core security & performance middleware
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compression());
app.use(morgan(env.isProd ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(mongoSanitizeMiddleware);
app.use('/api', apiRateLimiter);

// Root info endpoint
app.get('/', (_req, res) => {
  res.json({
    name: 'ReconFlow B2B Sales Reconciliation API',
    version: '1.0.0',
    health: '/api/health',
    docs: '/api/reconciliations/runs',
  });
});

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/reconciliations', reconciliationRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
