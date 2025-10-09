import { redisClient } from '../services/redisClient.js';
import { lookupService } from '../services/lookupService.js';
import { metadataService } from '../services/metadataService.js';

/**
 * Health check endpoint
 * GET /health
 */
export async function healthCheck(req, res) {
  const redisReady = redisClient.isReady();
  const serviceReady = lookupService.isReady();
  const downloadInfo = await metadataService.getLastDownloadInfo();

  const status = redisReady && serviceReady ? 'healthy' : 'unhealthy';
  const statusCode = status === 'healthy' ? 200 : 503;

  res.status(statusCode).json({
    status,
    redis: redisReady ? 'connected' : 'disconnected',
    maxmind: serviceReady ? 'loaded' : 'not loaded',
    database: {
      lastDownload: downloadInfo.lastDownload || 'Never',
      ageInDays: downloadInfo.ageInDays || null,
      message: downloadInfo.message,
    },
    timestamp: new Date().toISOString(),
  });
}
