import { createClient } from 'redis';
import { config } from '../config/index.js';

class RedisClient {
  constructor() {
    this.client = null;
    this.isConnected = false;
  }

  /**
   * Initialize and connect to Redis
   */
  async connect() {
    try {
      // Build Redis connection options for local Redis
      const options = {
        socket: {
          host: config.redis.host,
          port: config.redis.port,
        },
      };

      // Only add password if it's explicitly set and not empty
      if (config.redis.password && config.redis.password.length > 0) {
        options.password = config.redis.password;
      }

      // Add database number if specified
      if (config.redis.db !== undefined && config.redis.db !== null) {
        options.database = config.redis.db;
      }

      this.client = createClient(options);

      // Error handler
      this.client.on('error', (err) => {
        console.error('Redis Client Error:', err);
        this.isConnected = false;
      });

      // Connect handler
      this.client.on('connect', () => {
        console.log('Redis client connected');
        this.isConnected = true;
      });

      // Reconnect handler
      this.client.on('reconnecting', () => {
        console.log('Redis client reconnecting...');
      });

      await this.client.connect();
      console.log('Connected to Redis successfully');

      return this.client;
    } catch (error) {
      console.error('Failed to connect to Redis:', error.message);
      throw error;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect() {
    if (this.client) {
      await this.client.quit();
      this.isConnected = false;
      console.log('Disconnected from Redis');
    }
  }

  /**
   * Get Redis client instance
   */
  getClient() {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }
    return this.client;
  }

  /**
   * Check if Redis is connected
   */
  isReady() {
    return this.isConnected && this.client !== null;
  }

  /**
   * Build Redis key with prefix
   */
  buildKey(ip) {
    const prefix = config.redis.keyPrefix || '';
    return `${prefix}ip:${ip}`;
  }

  /**
   * Store IP geolocation data
   */
  async storeIPData(ip, geoData) {
    const client = this.getClient();
    const key = this.buildKey(ip);

    // Convert all values to strings for Redis hash
    const hashData = {};
    for (const [key, value] of Object.entries(geoData)) {
      if (value !== null && value !== undefined) {
        hashData[key] = typeof value === 'object' ? JSON.stringify(value) : String(value);
      }
    }

    await client.hSet(key, hashData);

    // Set expiry (30 days)
    await client.expire(key, 30 * 24 * 60 * 60);
  }

  /**
   * Get IP geolocation data
   */
  async getIPData(ip) {
    const client = this.getClient();
    const key = this.buildKey(ip);

    const data = await client.hGetAll(key);

    if (Object.keys(data).length === 0) {
      return null;
    }

    // Convert string values back to proper types
    const result = {};
    for (const [key, value] of Object.entries(data)) {
      // Try to parse numbers
      if (!isNaN(value) && value !== '') {
        result[key] = parseFloat(value);
      }
      // Try to parse booleans
      else if (value === 'true') {
        result[key] = true;
      }
      else if (value === 'false') {
        result[key] = false;
      }
      // Try to parse JSON objects
      else if (value.startsWith('{') || value.startsWith('[')) {
        try {
          result[key] = JSON.parse(value);
        } catch {
          result[key] = value;
        }
      }
      // Keep as string
      else {
        result[key] = value;
      }
    }

    return result;
  }

  /**
   * Flush all IP data (use with caution)
   */
  async flushAll() {
    const client = this.getClient();
    await client.flushDb();
    console.log('Redis database flushed');
  }

  /**
   * Get database statistics
   */
  async getStats() {
    const client = this.getClient();
    const info = await client.info('keyspace');
    const dbSize = await client.dbSize();

    return {
      dbSize,
      info,
    };
  }
}

// Export singleton instance
export const redisClient = new RedisClient();
