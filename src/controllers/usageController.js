import { getUsageStats } from '../middleware/auth.js';

/**
 * Get usage statistics for current API key
 * GET /usage
 */
export async function getUsage(req, res) {
  try {
    const stats = await getUsageStats(req.apiKey);
    res.json(stats);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get usage statistics',
      message: error.message,
    });
  }
}
