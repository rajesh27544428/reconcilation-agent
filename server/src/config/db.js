import mongoose from 'mongoose';
import { env } from './env.js';

let reconnectTimer = null;
let isShuttingDown = false;
let connectionAttempts = 0;
let lastConnectionError = null;
let lastConnectedAt = null;

const MAX_BACKOFF_MS = 30000;

const getBackoffDelay = (attempt) => {
  const base = Math.min(1000 * 2 ** Math.min(attempt, 5), MAX_BACKOFF_MS);
  return base;
};

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

const scheduleReconnect = () => {
  if (isShuttingDown || reconnectTimer || mongoose.connection.readyState === 1) {
    return;
  }
  const delay = getBackoffDelay(connectionAttempts);
  console.warn(`[DB] Reconnecting to MongoDB in ${delay / 1000}s (attempt ${connectionAttempts + 1})...`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectDatabase().catch(() => {});
  }, delay);
  reconnectTimer.unref();
};

mongoose.connection.on('connected', () => {
  connectionAttempts = 0;
  lastConnectionError = null;
  lastConnectedAt = new Date().toISOString();
  console.log('[DB] MongoDB connected successfully.');
});

mongoose.connection.on('error', (err) => {
  lastConnectionError = err?.message || 'Unknown MongoDB error';
  console.error('[DB] MongoDB connection error:', lastConnectionError);
});

mongoose.connection.on('disconnected', () => {
  if (!isShuttingDown) {
    console.warn('[DB] MongoDB disconnected.');
    scheduleReconnect();
  }
});

export const connectDatabase = async () => {
  if (mongoose.connection.readyState === 1) return true;
  if (mongoose.connection.readyState === 2) return false;

  connectionAttempts += 1;
  try {
    await mongoose.connect(env.mongodbUri, {
      maxPoolSize: 50,
      minPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4,
    });
    clearReconnectTimer();
    return true;
  } catch (err) {
    lastConnectionError = err?.message || 'Connection failed';
    console.error(`[DB] Initial/retry connect failed (attempt ${connectionAttempts}): ${lastConnectionError}`);
    scheduleReconnect();
    return false;
  }
};

export const disconnectDatabase = async () => {
  isShuttingDown = true;
  clearReconnectTimer();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    console.log('[DB] MongoDB connection closed gracefully.');
  }
};

export const getDatabaseStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    state: states[readyState] || 'unknown',
    readyState,
    connected: readyState === 1,
    databaseName: readyState === 1 ? mongoose.connection.name : null,
    poolConfig: { minPoolSize: 5, maxPoolSize: 50 },
    lastConnectedAt,
    connectionAttempts,
    lastError: readyState === 1 ? null : lastConnectionError,
  };
};
