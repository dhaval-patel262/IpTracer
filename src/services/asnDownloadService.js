import { mkdir, exists, unlink } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { config } from '../config/index.js';

export class ASNDownloadService {
  constructor() {
    this.baseUrl = config.maxmind.asn.downloadUrl;
    this.licenseKey = config.maxmind.licenseKey;
    this.editionId = config.maxmind.asn.editionId;
    this.filename = config.maxmind.asn.filename;
    this.dataPath = config.database.path;
  }

  /**
   * Download MaxMind GeoLite2-ASN database
   */
  async downloadDatabase() {
    try {
      console.log('Starting MaxMind ASN database download...');

      // Create data directory if it doesn't exist
      await this.ensureDataDirectory();

      // Build download URL
      const url = this.buildDownloadUrl();
      console.log('Downloading ASN database from MaxMind...');

      // Create basic auth header (account_id:license_key)
      const authString = `${config.maxmind.accountId}:${this.licenseKey}`;
      const authHeader = `Basic ${Buffer.from(authString).toString('base64')}`;

      // Download the file with authentication and follow redirects
      const response = await fetch(url, {
        headers: {
          'Authorization': authHeader,
        },
        redirect: 'follow',
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`ASN Download failed: ${response.status} ${response.statusText}\n${errorBody}`);
      }

      // Save the tar.gz file
      const tarGzPath = path.join(this.dataPath, `${this.editionId}.tar.gz`);
      const fileStream = createWriteStream(tarGzPath);

      await pipeline(response.body, fileStream);

      console.log('ASN download completed. Extracting...');

      // Extract the .mmdb file from tar.gz
      await this.extractDatabase(tarGzPath);

      console.log('ASN database extraction completed successfully!');

      // Clean up tar.gz file after extraction
      await this.cleanupArchive(tarGzPath);

      return path.join(this.dataPath, this.filename);
    } catch (error) {
      console.error('Error downloading ASN database:', error.message);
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

    console.log('Extracted ASN .mmdb file');
  }

  /**
   * Check if database file exists
   */
  async databaseExists() {
    const dbPath = path.join(this.dataPath, this.filename);
    return await exists(dbPath);
  }

  /**
   * Get database file path
   */
  getDatabasePath() {
    return path.join(this.dataPath, this.filename);
  }

  /**
   * Clean up downloaded archive file
   */
  async cleanupArchive(tarGzPath) {
    try {
      await unlink(tarGzPath);
      console.log(`Cleaned up ASN archive: ${tarGzPath}`);
    } catch (error) {
      console.error('Error cleaning up ASN archive:', error.message);
    }
  }
}
