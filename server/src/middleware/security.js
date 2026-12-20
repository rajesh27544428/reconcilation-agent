import helmet from 'helmet';
import cors from 'cors';
import { env } from '../config/env.js';

/**
 * Recursively strips MongoDB operator keys (starting with '$' or containing '.')
 * to prevent NoSQL injection attacks.
 */
const stripDangerousKeys = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      stripDangerousKeys(obj[i]);
    }
    return obj;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else {
      stripDangerousKeys(obj[key]);
    }
  }
  return obj;
};

export const mongoSanitizeMiddleware = (req, _res, next) => {
  if (req.body) stripDangerousKeys(req.body);
  if (req.query) stripDangerousKeys(req.query);
  if (req.params) stripDangerousKeys(req.params);
  next();
};

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, server-to-server health checks)
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (env.clientOrigins.includes('*') || env.clientOrigins.includes(normalized)) {
      return callback(null, true);
    }
    const err = new Error(`Origin '${origin}' is not allowed by CORS policy.`);
    err.statusCode = 403;
    return callback(err);
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  maxAge: 86400,
});
