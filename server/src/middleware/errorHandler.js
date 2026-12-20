import mongoose from 'mongoose';
import { env } from '../config/env.js';

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const requireDatabase = (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error: 'Database is temporarily unavailable. Server is automatically reconnecting.',
      code: 'DB_UNAVAILABLE',
    });
  }
  return next();
};

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
    code: 'NOT_FOUND',
  });
};

export const globalErrorHandler = (err, _req, res, _next) => {
  // Zod validation error
  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed.',
      code: 'VALIDATION_ERROR',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }

  // Multer file size / upload errors
  if (err?.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 2 MB upload limit.' : err.message;
    return res.status(400).json({ error: message, code: 'UPLOAD_ERROR' });
  }

  // Mongoose invalid ObjectId
  if (err?.name === 'CastError' && err?.kind === 'ObjectId') {
    return res.status(400).json({ error: 'Invalid record ID format.', code: 'INVALID_ID' });
  }

  // MongoDB duplicate key (e.g., idempotencyKey)
  if (err?.code === 11000) {
    return res.status(409).json({
      error: 'Duplicate request detected (idempotency conflict).',
      code: 'DUPLICATE_RECORD',
    });
  }

  // Malformed JSON body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
  }

  const statusCode = err?.statusCode || err?.status || 500;
  if (statusCode >= 500) {
    console.error('[ERROR]', err?.stack || err?.message || err);
  }

  return res.status(statusCode).json({
    error: statusCode >= 500 && env.isProd ? 'Internal server error.' : err?.message || 'Unexpected error.',
    code: err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    ...(env.isProd ? {} : statusCode >= 500 ? { stack: err?.stack } : {}),
  });
};
