import os from 'node:os';
import { getDatabaseStatus } from '../config/db.js';
import { env, isEmailConfigured, isGroqConfigured } from '../config/env.js';

export const getHealthStatus = (_req, res) => {
  const db = getDatabaseStatus();
  const mem = process.memoryUsage();
  const healthy = db.connected;

  const payload = {
    status: healthy ? 'ok' : 'degraded',
    service: 'ReconFlow B2B Sales Reconciliation API',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: db,
    runtime: {
      nodeVersion: process.version,
      platform: os.platform(),
      memoryRssMB: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMB: Math.round(mem.heapUsed / (1024 * 1024)),
      heapTotalMB: Math.round(mem.heapTotal / (1024 * 1024)),
    },
    integrations: {
      groqAi: isGroqConfigured() ? 'configured' : 'fallback_mode',
      emailSmtp: isEmailConfigured() ? 'configured' : 'disabled',
    },
    resilience: {
      rateLimiting: {
        windowMinutes: Math.round(env.rateLimitWindowMs / 60000),
        globalMaxPerWindow: env.rateLimitMax,
        heavyMaxPerWindow: env.heavyRateLimitMax,
      },
      securityHeaders: ['Helmet CSP', 'CORS Allowlist', 'NoSQL Key Sanitizer', 'Zod Validation', 'CSV Formula Guard'],
      crashRecovery: ['Graceful SIGTERM/SIGINT Shutdown', 'Exponential MongoDB Reconnect', 'Uncaught Error Handlers', 'Idempotency Keys'],
      maxConcurrentPool: db.poolConfig.maxPoolSize,
    },
  };

  return res.status(healthy ? 200 : 503).json(payload);
};
