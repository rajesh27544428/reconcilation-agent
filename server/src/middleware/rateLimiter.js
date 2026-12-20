import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests from this IP. Please wait and try again.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  skip: (req) => req.path === '/health',
});

export const heavyOperationLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.heavyRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many reconciliation/upload/email requests. Please slow down and try again shortly.',
    code: 'HEAVY_RATE_LIMIT_EXCEEDED',
  },
});
