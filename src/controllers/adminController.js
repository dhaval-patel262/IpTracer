import { redisClient } from '../services/redisClient.js';
import { DownloadService } from '../services/downloadService.js';
import { lookupService } from '../services/lookupService.js';

/**
 * Refresh database (download and reload)
 * POST /refresh
 */
export async function refreshDatabase(req, res) {
  try {
    console.log('Database refresh triggered');

    const downloadService = new DownloadService();
    await downloadService.downloadDatabase();

    // Reinitialize lookup service
    await lookupService.initialize();

    // Clear Redis cache
    await redisClient.flushAll();

    res.json({
      success: true,
      message: 'Database refreshed successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(500).json({
      error: 'Failed to refresh database',
      message: error.message,
    });
  }
}

/**
 * Get Redis statistics
 * GET /stats
 */
export async function getStats(req, res) {
  try {
    const stats = await redisClient.getStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get statistics',
      message: error.message,
    });
  }
}
