import dotenv from 'dotenv';
dotenv.config();

export const config = {
  maxmind: {
    licenseKey: process.env.MAXMIND_LICENSE_KEY,
    accountId: process.env.MAXMIND_ACCOUNT_ID,
    city: {
      downloadUrl: 'https://download.maxmind.com/geoip/databases/GeoLite2-City/download',
      editionId: 'GeoLite2-City',
      filename: 'GeoLite2-City.mmdb',
    },
    asn: {
      downloadUrl: 'https://download.maxmind.com/geoip/databases/GeoLite2-ASN/download',
      editionId: 'GeoLite2-ASN',
      filename: 'GeoLite2-ASN.mmdb',
    },
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD && process.env.REDIS_PASSWORD.trim() !== ''
      ? process.env.REDIS_PASSWORD
      : undefined,
    db: parseInt(process.env.REDIS_DB) || 0,
    keyPrefix: process.env.CACHE_KEY_PREFIX || 'iptracer:',
  },
  server: {
    port: parseInt(process.env.PORT) || 3000,
    env: process.env.NODE_ENV || 'development',
  },
  auth: {
    apiKeys: process.env.API_KEYS ? process.env.API_KEYS.split(',').map(k => k.trim()).filter(Boolean) : [],
  },
  database: {
    path: process.env.DB_PATH || './data',
    filename: process.env.MMDB_FILENAME || 'GeoLite2-City.mmdb',
  },
};

// Validate required configuration
export function validateConfig() {
  const required = [
    { key: 'MAXMIND_LICENSE_KEY', value: config.maxmind.licenseKey },
    { key: 'MAXMIND_ACCOUNT_ID', value: config.maxmind.accountId },
  ];

  const missing = required.filter(({ value }) => !value);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.map(m => m.key).join(', ')}`
    );
  }

  // Without keys the API is open to everyone, which is only acceptable in development
  if (config.server.env === 'production' && config.auth.apiKeys.length === 0) {
    throw new Error('API_KEYS must be set when NODE_ENV is production');
  }
}
