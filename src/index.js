import express from 'express';
import { config, validateConfig } from './config/index.js';
import { redisClient } from './services/redisClient.js';
import { lookupService } from './services/lookupService.js';
import { DownloadService } from './services/downloadService.js';
import { ASNDownloadService } from './services/asnDownloadService.js';
import { cronService } from './services/cronService.js';
import { extractClientIP } from './utils/ipExtractor.js';
import { apiKeyAuth } from './middleware/auth.js';

// Controllers
import { autoDetectIP, lookupIP } from './controllers/lookupController.js';
import { healthCheck } from './controllers/healthController.js';
import { refreshDatabase, getStats } from './controllers/adminController.js';
import { getUsage } from './controllers/usageController.js';

const app = express();

// Middleware
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path} - ${extractClientIP(req)}`);
  next();
});

// Routes
app.get('/', apiKeyAuth, autoDetectIP);
app.get('/lookup', apiKeyAuth, lookupIP);
app.get('/health', healthCheck);
app.post('/refresh', refreshDatabase);
app.get('/stats', getStats);
app.get('/usage', apiKeyAuth, getUsage);

/**
 * Initialize and start server
 */
async function startServer() {
  try {
    // Validate configuration
    validateConfig();

    // Connect to Redis
    await redisClient.connect();

    // Check if databases exist, download if missing (first-time setup only)
    const downloadService = new DownloadService();
    const asnDownloadService = new ASNDownloadService();

    const cityDbExists = await downloadService.databaseExists();
    const asnDbExists = await asnDownloadService.databaseExists();

    if (!cityDbExists) {
      console.log('City database not found. Downloading for first-time setup...');
      await downloadService.downloadDatabase();
    } else {
      console.log('City database found');
    }

    if (!asnDbExists) {
      console.log('ASN database not found. Downloading for first-time setup...');
      try {
        await asnDownloadService.downloadDatabase();
      } catch (error) {
        console.warn('Failed to download ASN database (will continue without ASN data):', error.message);
      }
    } else {
      console.log('ASN database found');
    }

    // Initialize lookup service
    await lookupService.initialize();

    // Start cron job for daily database updates at midnight
    cronService.startDatabaseUpdateCron();

    // Start server
    app.listen(config.server.port, () => {
      console.log(`\n🚀 Server running on port ${config.server.port}`);
      console.log(`   - Auto IP lookup: http://localhost:${config.server.port}/`);
      console.log(`   - Manual lookup:  http://localhost:${config.server.port}/lookup?ip=8.8.8.8`);
      console.log(`   - Health check:   http://localhost:${config.server.port}/health`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down gracefully...');
  cronService.stopAll();
  await redisClient.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\nShutting down gracefully...');
  cronService.stopAll();
  await redisClient.disconnect();
  process.exit(0);
});

// Start the server
startServer();
