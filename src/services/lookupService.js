import maxmind from 'maxmind';
import { redisClient } from './redisClient.js';
import { config } from '../config/index.js';
import { getCountryMetadata, getContinentCode } from '../data/countryMetadata.js';
import path from 'node:path';
import { isIPv4 } from 'node:net';

class LookupService {
  constructor() {
    this.cityReader = null;
    this.asnReader = null;
  }

  /**
   * Initialize MaxMind readers (City + ASN)
   */
  async initialize() {
    try {
      // Load City database
      const cityDbPath = path.join(config.database.path, config.maxmind.city.filename);
      console.log(`Loading MaxMind City database from: ${cityDbPath}`);
      this.cityReader = await maxmind.open(cityDbPath);
      console.log('MaxMind City database loaded successfully');

      // Load ASN database (optional - don't fail if missing)
      try {
        const asnDbPath = path.join(config.database.path, config.maxmind.asn.filename);
        this.asnReader = await maxmind.open(asnDbPath);
        console.log('MaxMind ASN database loaded successfully');
      } catch (error) {
        console.warn('ASN database not available:', error.message);
      }
    } catch (error) {
      console.error('Failed to load MaxMind databases:', error.message);
      throw error;
    }
  }

  /**
   * Lookup from MMDB directly (for benchmarking)
   */
  async lookupFromMMDB(ip) {
    if (!this.cityReader) {
      throw new Error('MaxMind City reader not initialized');
    }

    // Lookup in MaxMind City database
    const geoData = this.cityReader.get(ip);

    if (!geoData) {
      return null;
    }

    // Get country code for metadata lookup
    const countryCode = geoData.country?.iso_code || null;
    const countryMeta = countryCode ? getCountryMetadata(countryCode) : null;

    // Get ASN data if available
    let asnData = null;
    if (this.asnReader) {
      try {
        asnData = this.asnReader.get(ip);
      } catch (error) {
        // Ignore ASN errors in benchmark
      }
    }

    // Calculate timezone data
    const timezone = geoData.location?.time_zone || null;
    const timezoneData = timezone ? this.getTimezoneData(timezone) : null;

    // Determine IP version
    const ipVersion = isIPv4(ip) ? 'ipv4' : 'ipv6';

    // Build comprehensive result matching IPStack format
    const result = {
      ip,
      type: ipVersion,
      continent_code: countryMeta?.continent_code || null,
      continent_name: countryMeta?.continent_name || null,
      country_code: countryCode,
      country_name: countryMeta?.country_name || geoData.country?.names?.en || null,
      region_code: geoData.subdivisions?.[0]?.iso_code || null,
      region_name: geoData.subdivisions?.[0]?.names?.en || null,
      city: geoData.city?.names?.en || null,
      zip: geoData.postal?.code || null,
      latitude: geoData.location?.latitude || null,
      longitude: geoData.location?.longitude || null,
      location: {
        geoname_id: countryMeta?.geoname_id || geoData.city?.geoname_id || null,
        capital: countryMeta?.capital || null,
        languages: countryMeta?.languages || null,
        country_flag: countryMeta?.country_flag || null,
        country_flag_emoji: countryMeta?.country_flag_emoji || null,
        country_flag_emoji_unicode: countryMeta?.country_flag_emoji_unicode || null,
        calling_code: countryMeta?.calling_code || null,
        is_eu: countryMeta?.in_eu || false,
      },
      time_zone: timezoneData ? {
        id: timezoneData.id,
        current_time: timezoneData.current_time,
        gmt_offset: timezoneData.gmt_offset,
        code: timezoneData.code,
        is_daylight_saving: timezoneData.is_daylight_saving,
      } : null,
      currency: countryMeta ? {
        code: countryMeta.currency,
        name: countryMeta.currency_name,
        plural: countryMeta.currency_plural || null,
        symbol: countryMeta.currency_symbol || null,
        symbol_native: countryMeta.currency_symbol_native || null,
      } : null,
      connection: {
        asn: asnData?.autonomous_system_number || null,
        isp: asnData?.autonomous_system_organization || null,
      },
    };

    return result;
  }

  /**
   * Lookup IP address and return geolocation data
   */
  async lookup(ip) {
    if (!this.cityReader) {
      throw new Error('MaxMind City reader not initialized');
    }

    try {
      // Check Redis cache first
      const cachedData = await redisClient.getIPData(ip);
      if (cachedData) {
        console.log(`Cache hit for IP: ${ip}`);
        return cachedData;
      }

      // Lookup in MaxMind City database
      const geoData = this.cityReader.get(ip);

      if (!geoData) {
        return null;
      }

      // Get country code for metadata lookup
      const countryCode = geoData.country?.iso_code || null;
      const countryMeta = countryCode ? getCountryMetadata(countryCode) : null;

      // Get ASN data if available
      let asnData = null;
      if (this.asnReader) {
        try {
          asnData = this.asnReader.get(ip);
        } catch (error) {
          console.warn(`ASN lookup failed for ${ip}:`, error.message);
        }
      }

      // Calculate timezone data
      const timezone = geoData.location?.time_zone || null;
      const timezoneData = timezone ? this.getTimezoneData(timezone) : null;

      // Determine IP version
      const ipVersion = isIPv4(ip) ? 'ipv4' : 'ipv6';

      // Build comprehensive result matching IPStack format
      const result = {
        ip,
        type: ipVersion,
        continent_code: countryMeta?.continent_code || null,
        continent_name: countryMeta?.continent_name || null,
        country_code: countryCode,
        country_name: countryMeta?.country_name || geoData.country?.names?.en || null,
        region_code: geoData.subdivisions?.[0]?.iso_code || null,
        region_name: geoData.subdivisions?.[0]?.names?.en || null,
        city: geoData.city?.names?.en || null,
        zip: geoData.postal?.code || null,
        latitude: geoData.location?.latitude || null,
        longitude: geoData.location?.longitude || null,

        // Location nested object
        location: {
          geoname_id: countryMeta?.geoname_id || geoData.city?.geoname_id || null,
          capital: countryMeta?.capital || null,
          languages: countryMeta?.languages || null,
          country_flag: countryMeta?.country_flag || null,
          country_flag_emoji: countryMeta?.country_flag_emoji || null,
          country_flag_emoji_unicode: countryMeta?.country_flag_emoji_unicode || null,
          calling_code: countryMeta?.calling_code || null,
          is_eu: countryMeta?.in_eu || false,
        },

        // Time zone nested object
        time_zone: timezoneData ? {
          id: timezoneData.id,
          current_time: timezoneData.current_time,
          gmt_offset: timezoneData.gmt_offset,
          code: timezoneData.code,
          is_daylight_saving: timezoneData.is_daylight_saving,
        } : null,

        // Currency nested object
        currency: countryMeta ? {
          code: countryMeta.currency,
          name: countryMeta.currency_name,
          plural: countryMeta.currency_plural || null,
          symbol: countryMeta.currency_symbol || null,
          symbol_native: countryMeta.currency_symbol_native || null,
        } : null,

        // Connection nested object
        connection: {
          asn: asnData?.autonomous_system_number || null,
          isp: asnData?.autonomous_system_organization || null,
        },
      };

      // Store in Redis cache
      await redisClient.storeIPData(ip, result);
      console.log(`Cached data for IP: ${ip}`);

      return result;
    } catch (error) {
      console.error(`Lookup error for IP ${ip}:`, error.message);
      throw error;
    }
  }

  /**
   * Get comprehensive timezone data
   */
  getTimezoneData(timezone) {
    try {
      const now = new Date();

      // Get current time in the timezone
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });

      const parts = formatter.formatToParts(now);
      const year = parts.find(p => p.type === 'year')?.value;
      const month = parts.find(p => p.type === 'month')?.value;
      const day = parts.find(p => p.type === 'day')?.value;
      const hour = parts.find(p => p.type === 'hour')?.value;
      const minute = parts.find(p => p.type === 'minute')?.value;
      const second = parts.find(p => p.type === 'second')?.value;

      // Get offset in seconds
      const utcDate = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
      const tzDate = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
      const gmtOffsetSeconds = Math.round((tzDate - utcDate) / 1000);

      // Format offset as +HH:MM
      const offsetHours = Math.floor(Math.abs(gmtOffsetSeconds) / 3600);
      const offsetMinutes = Math.floor((Math.abs(gmtOffsetSeconds) % 3600) / 60);
      const offsetSign = gmtOffsetSeconds >= 0 ? '+' : '-';
      const offsetString = `${offsetSign}${String(offsetHours).padStart(2, '0')}:${String(offsetMinutes).padStart(2, '0')}`;

      // Format current time
      const currentTime = `${year}-${month}-${day}T${hour}:${minute}:${second}${offsetString}`;

      // Get timezone abbreviation (e.g., IST, EST)
      const tzAbbr = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        timeZoneName: 'short'
      }).formatToParts(now).find(p => p.type === 'timeZoneName')?.value || null;

      return {
        id: timezone,
        current_time: currentTime,
        gmt_offset: gmtOffsetSeconds,
        code: tzAbbr,
        is_daylight_saving: false, // MaxMind doesn't provide DST info
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if service is ready
   */
  isReady() {
    return this.cityReader !== null && redisClient.isReady();
  }
}

// Export singleton instance
export const lookupService = new LookupService();
