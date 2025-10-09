import { config } from '../config/index.js';
import { redisClient } from '../services/redisClient.js';

/**
 * API Key authentication middleware
 * Supports multiple methods: header, query param, or bearer token
 */
export async function apiKeyAuth(req, res, next) {
  try {
    // Extract API key from multiple sources
    const apiKey =
      req.headers['x-api-key'] ||
      req.query.access_key ||
      req.query.api_key ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.substring(7)
        : null);

    // Check if API keys are configured
    if (config.auth.apiKeys.length === 0) {
      // No API keys configured - allow access (development mode)
      console.warn('⚠️  No API keys configured. Running in open access mode.');
      return next();
    }

    // Validate API key
    if (!apiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key is required. Provide via X-API-Key header, access_key query param, or Bearer token',
      });
    }

    if (!config.auth.apiKeys.includes(apiKey)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid API key',
      });
    }

    // Attach API key to request for usage tracking
    req.apiKey = apiKey;

    // Track usage
    await trackUsage(apiKey, req.path);

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
}

/**
 * Track API key usage in Redis
 */
function buildUsageKey(parts) {
  const prefix = config.auth.keyPrefix || config.redis.keyPrefix || '';
  return `${prefix}${parts.join(':')}`;
}

async function trackUsage(apiKey, endpoint) {
  try {
    const client = redisClient.getClient();
    const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    // Track daily usage per key
    const dailyKey = buildUsageKey(['usage', apiKey, date]);
    await client.incr(dailyKey);
    await client.expire(dailyKey, 90 * 24 * 60 * 60); // Keep for 90 days

    // Track total usage per key
    const totalKey = buildUsageKey(['usage', apiKey, 'total']);
    await client.incr(totalKey);

    // Track endpoint-specific usage
    const endpointKey = buildUsageKey(['usage', apiKey, 'endpoint', endpoint]);
    await client.incr(endpointKey);
    await client.expire(endpointKey, 90 * 24 * 60 * 60);

    // Track last request timestamp
    const lastRequestKey = buildUsageKey(['usage', apiKey, 'last_request']);
    await client.set(lastRequestKey, new Date().toISOString());
    await client.expire(lastRequestKey, 90 * 24 * 60 * 60);

  } catch (error) {
    console.error('Error tracking usage:', error);
    // Don't fail the request if usage tracking fails
  }
}

/**
 * Get usage statistics for an API key
 */
export async function getUsageStats(apiKey) {
  try {
    const client = redisClient.getClient();
    const date = new Date().toISOString().split('T')[0];
    const prefix = config.auth.keyPrefix || config.redis.keyPrefix || '';

    const [todayUsage, totalUsage, lastRequest] = await Promise.all([
      client.get(buildUsageKey(['usage', apiKey, date])),
      client.get(buildUsageKey(['usage', apiKey, 'total'])),
      client.get(buildUsageKey(['usage', apiKey, 'last_request'])),
    ]);

    // Get endpoint breakdown
    const endpointPattern = buildUsageKey(['usage', apiKey, 'endpoint', '*']);
    const endpointKeys = await client.keys(endpointPattern);
    const endpointStats = {};

    for (const key of endpointKeys) {
      // Remove prefix and extract endpoint
      const keyWithoutPrefix = key.startsWith(prefix) ? key.slice(prefix.length) : key;
      const endpoint = keyWithoutPrefix.split(':').slice(3).join(':'); // Extract endpoint from key
      const count = await client.get(key);
      endpointStats[endpoint] = parseInt(count) || 0;
    }

    return {
      apiKey,
      todayUsage: parseInt(todayUsage) || 0,
      totalUsage: parseInt(totalUsage) || 0,
      lastRequest: lastRequest || null,
      endpointBreakdown: endpointStats,
    };
  } catch (error) {
    console.error('Error getting usage stats:', error);
    throw error;
  }
}
