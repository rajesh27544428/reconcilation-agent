import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';

const server = http.createServer(app);
let shuttingDown = false;

// Tune HTTP timeouts for reverse-proxy deployments and slow-loris protection
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 30000;

const gracefulShutdown = async (signal, exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[SERVER] Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[SERVER] Forced shutdown after 10s timeout.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async () => {
    try {
      await disconnectDatabase();
      console.log('[SERVER] Shutdown complete.');
      clearTimeout(forceExitTimer);
      process.exit(exitCode);
    } catch (err) {
      console.error('[SERVER] Error during shutdown:', err.message);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled Promise Rejection:', reason);
  gracefulShutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  console.error('[FATAL] Uncaught Exception:', err);
  gracefulShutdown('uncaughtException', 1);
});

const start = async () => {
  // Start HTTP server immediately so /api/health reports readiness while DB connects/retries
  server.listen(env.port, () => {
    console.log(`[SERVER] ReconFlow API listening on http://localhost:${env.port} (${env.nodeEnv})`);
    console.log(`[SERVER] Allowed CORS origins: ${env.clientOrigins.join(', ')}`);
  });

  await connectDatabase();
};

start();
