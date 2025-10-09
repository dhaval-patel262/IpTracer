import cron from 'node-cron';
import { DownloadService } from './downloadService.js';
import { ASNDownloadService } from './asnDownloadService.js';
import { lookupService } from './lookupService.js';

/**
 * Cron service for scheduled database updates
 */
export class CronService {
  constructor() {
    this.tasks = [];
  }

  /**
   * Start database auto-update cron job
   * Runs every day at midnight (00:00)
   */
  startDatabaseUpdateCron() {
    // Run at midnight every day: '0 0 * * *'
    const task = cron.schedule('0 0 * * *', async () => {
      console.log('🕐 Cron: Starting scheduled database update at midnight');

      try {
        await this.updateDatabases();
        console.log('✅ Cron: Database update completed successfully');
      } catch (error) {
        console.error('❌ Cron: Database update failed:', error.message);
      }
    });

    this.tasks.push(task);
    console.log('📅 Cron: Daily database update scheduled for midnight (00:00)');
  }

  /**
   * Update both City and ASN databases
   */
  async updateDatabases() {
    const downloadService = new DownloadService();
    const asnDownloadService = new ASNDownloadService();

    // Download City database
    console.log('Downloading City database...');
    await downloadService.downloadDatabase();

    // Download ASN database
    console.log('Downloading ASN database...');
    try {
      await asnDownloadService.downloadDatabase();
    } catch (error) {
      console.warn('ASN database download failed (continuing without it):', error.message);
    }

    // Reinitialize lookup service with new databases
    console.log('Reinitializing lookup service...');
    await lookupService.initialize();
  }

  /**
   * Manually trigger database update (for testing)
   */
  async triggerUpdate() {
    console.log('🔄 Manual database update triggered');
    await this.updateDatabases();
  }

  /**
   * Stop all cron tasks
   */
  stopAll() {
    this.tasks.forEach(task => task.stop());
    console.log('🛑 All cron tasks stopped');
  }

  /**
   * Start all cron tasks
   */
  startAll() {
    this.tasks.forEach(task => task.start());
    console.log('▶️  All cron tasks started');
  }
}

// Export singleton
export const cronService = new CronService();
