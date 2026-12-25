const app = require('./app');
const { PORT, NODE_ENV } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { closeRedis } = require('./config/redis');

let server;

const startServer = async () => {
  try {
    // Connect to database
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(` E-Commerce API running in [${NODE_ENV}] mode`);
      console.log(` Server listening on http://localhost:${PORT}`);
      console.log(` Health check: http://localhost:${PORT}/api/health`);
      console.log(`===============================================`);
    });
  } catch (error) {
    console.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

// Graceful Shutdown
const shutdown = async (signal) => {
  console.log(`\n[Server] Received ${signal}. Initiating graceful shutdown...`);

  if (server) {
    server.close(async () => {
      console.log('[Server] HTTP server closed');
      try {
        await disconnectDB();
        await closeRedis();
        console.log('[Server] All connections closed. Exiting process.');
        process.exit(0);
      } catch (err) {
        console.error(`[Server] Error during teardown: ${err.message}`);
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Unhandled Rejection]', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Uncaught Exception]', error);
  process.exit(1);
});

startServer();

module.exports = server;

