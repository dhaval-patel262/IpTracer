import { mkdir, exists, unlink } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import path from 'node:path';
import { config } from '../config/index.js';
import { metadataService } from './metadataService.js';

export class DownloadService {
  constructor() {
    this.baseUrl = config.maxmind.city.downloadUrl;
    this.licenseKey = config.maxmind.licenseKey;
    this.editionId = config.maxmind.city.editionId;
    this.dataPath = config.database.path;
  }

  /**
   * Download MaxMind GeoLite2 database
   */
  async downloadDatabase() {
    try {
      console.log('Starting MaxMind database download...');

      // Create data directory if it doesn't exist
      await this.ensureDataDirectory();

      // Build download URL
      const url = this.buildDownloadUrl();
      console.log('Downloading from MaxMind...');

      // Create basic auth header (account_id:license_key)
      const authString = `${config.maxmind.accountId}:${this.licenseKey}`;
      const authHeader = `Basic ${Buffer.from(authString).toString('base64')}`;

      // Download the file with authentication and follow redirects
      const response = await fetch(url, {
        headers: {
          'Authorization': authHeader,
        },
        redirect: 'follow', // Follow redirects (important for MaxMind)
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Download failed: ${response.status} ${response.statusText}\n${errorBody}`);
      }

      // Save the tar.gz file
      const tarGzPath = path.join(this.dataPath, `${this.editionId}.tar.gz`);
      const fileStream = createWriteStream(tarGzPath);

      await pipeline(response.body, fileStream);

      console.log('Download completed. Extracting...');

      // Extract the .mmdb file from tar.gz
      await this.extractDatabase(tarGzPath);

      console.log('Database extraction completed successfully!');

      // Clean up tar.gz file after extraction
      await this.cleanupArchive(tarGzPath);

      // Update metadata with download timestamp
      await metadataService.updateLastDownload();

      return path.join(this.dataPath, config.database.filename);
    } catch (error) {
      console.error('Error downloading database:', error.message);
      throw error;
    }
  }

  /**
   * Build the MaxMind download URL
   */
  buildDownloadUrl() {
    const params = new URLSearchParams({
      suffix: 'tar.gz',
    });

    return `${this.baseUrl}?${params.toString()}`;
  }

  /**
   * Ensure data directory exists
   */
  async ensureDataDirectory() {
    const dirExists = await exists(this.dataPath);
    if (!dirExists) {
      await mkdir(this.dataPath, { recursive: true });
      console.log(`Created data directory: ${this.dataPath}`);
    }
  }

  /**
   * Extract .mmdb file from tar.gz archive
   */
  async extractDatabase(tarGzPath) {
    const tar = await import('tar');

    // Extract tar.gz
    await tar.extract({
      file: tarGzPath,
      cwd: this.dataPath,
      filter: (path) => path.endsWith('.mmdb'),
      strip: 1, // Remove the directory wrapper
    });

    console.log('Extracted .mmdb file');
  }

  /**
   * Check if database file exists
   */
  async databaseExists() {
    const dbPath = path.join(this.dataPath, config.database.filename);
    return await exists(dbPath);
  }

  /**
   * Get database file path
   */
  getDatabasePath() {
    return path.join(this.dataPath, config.database.filename);
  }

  /**
   * Clean up downloaded archive file
   */
  async cleanupArchive(tarGzPath) {
    try {
      await unlink(tarGzPath);
      console.log(`Cleaned up archive: ${tarGzPath}`);
    } catch (error) {
      console.error('Error cleaning up archive:', error.message);
      // Don't throw - cleanup failure shouldn't break the flow
    }
  }

  /**
   * Check if download is needed based on age
   */
  async shouldDownload(maxAgeDays = 7) {
    const dbExists = await this.databaseExists();

    if (!dbExists) {
      return { download: true, reason: 'Database file not found' };
    }

    const needsRefresh = await metadataService.needsRefresh(maxAgeDays);

    if (needsRefresh) {
      const info = await metadataService.getLastDownloadInfo();
      return {
        download: true,
        reason: `Database is ${info.ageInDays} day(s) old (max: ${maxAgeDays} days)`
      };
    }

    const info = await metadataService.getLastDownloadInfo();
    return {
      download: false,
      reason: `Database is fresh (${info.ageInDays} day(s) old)`
    };
  }
}
