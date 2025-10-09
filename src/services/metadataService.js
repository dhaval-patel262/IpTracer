import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/index.js';

const METADATA_FILE = path.join(config.database.path, 'metadata.json');

/**
 * Metadata service to track database download history
 */
export class MetadataService {
  /**
   * Get metadata from file
   */
  async getMetadata() {
    try {
      const data = await readFile(METADATA_FILE, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      // Return default if file doesn't exist
      return {
        lastDownload: null,
        lastUpdate: null,
        version: null,
      };
    }
  }

  /**
   * Save metadata to file
   */
  async saveMetadata(metadata) {
    try {
      // Ensure directory exists
      await mkdir(config.database.path, { recursive: true });

      await writeFile(METADATA_FILE, JSON.stringify(metadata, null, 2));
      console.log('Metadata saved successfully');
    } catch (error) {
      console.error('Error saving metadata:', error.message);
      throw error;
    }
  }

  /**
   * Update last download timestamp
   */
  async updateLastDownload() {
    const metadata = await this.getMetadata();
    metadata.lastDownload = new Date().toISOString();
    metadata.lastUpdate = new Date().toISOString();
    await this.saveMetadata(metadata);
  }

  /**
   * Check if database needs refresh
   * @param {number} maxAgeDays - Maximum age in days before refresh needed
   */
  async needsRefresh(maxAgeDays = 7) {
    const metadata = await this.getMetadata();

    if (!metadata.lastDownload) {
      return true; // Never downloaded
    }

    const lastDownload = new Date(metadata.lastDownload);
    const now = new Date();
    const ageInDays = (now - lastDownload) / (1000 * 60 * 60 * 24);

    return ageInDays >= maxAgeDays;
  }

  /**
   * Get last download info
   */
  async getLastDownloadInfo() {
    const metadata = await this.getMetadata();

    if (!metadata.lastDownload) {
      return {
        downloaded: false,
        message: 'Database never downloaded',
      };
    }

    const lastDownload = new Date(metadata.lastDownload);
    const now = new Date();
    const ageInDays = Math.floor((now - lastDownload) / (1000 * 60 * 60 * 24));

    return {
      downloaded: true,
      lastDownload: metadata.lastDownload,
      ageInDays,
      message: `Last downloaded ${ageInDays} day(s) ago`,
    };
  }
}

// Export singleton
export const metadataService = new MetadataService();
